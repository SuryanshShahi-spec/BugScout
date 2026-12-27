"""Real-time Playwright live website testing runner.

Opens the target URL in Chromium, captures live screenshots step-by-step for the
left-side browser window, runs real automated checks, detects issues, and saves
both JSON and Markdown reports. Works with or without GROQ_API_KEY.
"""

from __future__ import annotations

import json
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from playwright.sync_api import sync_playwright

from .config import BASE_DIR, EVIDENCE_DIR, GROQ_API_KEY, PLAYWRIGHT_HEADLESS, PLAYWRIGHT_TIMEOUT_MS
from .database import get_conn
from .services.ai_analyzer import DOM_EXTRACTION_JS
from .services.report_generator import generate_bug_report, save_markdown_report
from .services.scenario_gen import generate_test_scenarios
from .services.target_guard import extract_hostname

REPORTS_DIR = BASE_DIR / "reports"
REPORTS_DIR.mkdir(parents=True, exist_ok=True)
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

# Thread-safe in-memory job store
_JOBS_LOCK = threading.Lock()
_JOBS: dict[str, dict[str, Any]] = {}


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _hhmmss() -> str:
    return datetime.now().strftime("%H:%M:%S")


def _map_bug_category(raw: str) -> str:
    low = raw.lower()
    if "visual" in low or "responsive" in low or "layout" in low:
        return "Visual"
    if "access" in low or "a11y" in low:
        return "Accessibility"
    if "usab" in low or "seo" in low or "perf" in low:
        return "Usability"
    return "Functional"


def _map_severity(raw: str) -> str:
    cap = raw.strip().capitalize()
    return cap if cap in {"Critical", "High", "Medium", "Low"} else "Medium"


def persist_job_to_db(job: dict[str, Any]) -> None:
    """Upsert a live test run and its issues into SQLite so Dashboard, Bugs, History, and Analytics update."""
    job_id = job.get("jobId")
    url = job.get("url")
    if not job_id or not url:
        return

    try:
        host = extract_hostname(url)
    except ValueError:
        host = url

    app_id = f"app-{host.replace('.', '-')}"
    now = job.get("finishedAt") or job.get("startedAt") or _utc_now()
    summary = job.get("summary") or {}
    checks = job.get("checks") or []
    issues = job.get("issues") or []
    bug_reports_by_id = {
        br.get("bug_id"): br for br in (job.get("bugReports") or []) if isinstance(br, dict)
    }

    exec_status = "Failed" if (job.get("status") == "failed" or summary.get("failed", 0) > 0) else "Passed"
    screenshot_url = (job.get("screenshotUrl") or "").split("?")[0] or f"/evidence/{job_id}/latest.png"
    exec_logs = [
        {
            "timestamp": c.get("id", ""),
            "level": "error" if c.get("status") == "failed" else "warning" if c.get("status") == "warning" else "assert",
            "message": f"{c.get('name')}: {c.get('details')}",
            "durationMs": c.get("durationMs", 0),
        }
        for c in checks
    ]
    error_message = next(
        (c.get("details") for c in checks if c.get("status") == "failed"),
        None,
    )
    page_title = (job.get("pageStats") or {}).get("title") or host
    retest_verdict = (job.get("retestComparison") or {}).get("verdict")

    with get_conn() as conn:
        # Upsert execution row
        conn.execute(
            """
            INSERT OR REPLACE INTO executions (
                id, run_id, application_id, application_name, scenario_id, scenario_title,
                status, duration_sec, executed_at, browser, viewport, environment,
                screenshot_url, logs_json, error_message, assertions_passed, assertions_total
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                job_id,
                job_id,
                app_id,
                host,
                job_id,
                f"Live test: {page_title[:80]}",
                exec_status,
                float(job.get("durationSec") or 0.0),
                now,
                "Chromium",
                "Desktop",
                "Live",
                screenshot_url,
                json.dumps(exec_logs),
                error_message,
                int(summary.get("passed", 0)),
                int(summary.get("total", len(checks))),
            ),
        )

        # Upsert bug rows for each detected issue
        for issue in issues:
            local_bug_id = issue.get("id", "BUG-001")
            db_bug_id = f"{job_id}-{local_bug_id}"
            br = bug_reports_by_id.get(db_bug_id) or {}
            repro_steps = br.get("reproduction_steps") or [
                f"Open {url} in Chromium.",
                "Run automated check suite.",
                f"Observe: {issue.get('title', '')}",
            ]
            logs_list = br.get("console_or_network_errors") or (
                [issue["evidence"]] if issue.get("evidence") else []
            )
            retest_status = (
                "Fixed"
                if retest_verdict == "Fixed"
                else "Regression Detected"
                if retest_verdict == "Regression Detected"
                else "Pending"
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO bugs (
                    id, title, description, application_id, application_name, affected_page,
                    category, severity, reproducibility, reproduction_steps_json,
                    expected_behavior, actual_behavior, screenshot_url, after_screenshot_url,
                    logs_json, first_detected_at, last_verified_at, scenario_id,
                    retest_status, browser, viewport
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    db_bug_id,
                    br.get("title") or issue.get("title", "Issue detected"),
                    br.get("summary") or issue.get("description", ""),
                    app_id,
                    host,
                    url,
                    _map_bug_category(issue.get("category", "Functional")),
                    _map_severity(br.get("severity") or issue.get("severity", "Medium")),
                    "Always",
                    json.dumps(repro_steps),
                    br.get("expected_result") or "Check completes without errors.",
                    br.get("actual_result") or issue.get("description", ""),
                    screenshot_url,
                    None,
                    json.dumps(logs_list),
                    now,
                    job.get("finishedAt"),
                    job_id,
                    retest_status,
                    "Chromium",
                    "Desktop",
                ),
            )

        # Upsert application summary so Dashboard & Analytics reflect real host stats
        row_stats = conn.execute(
            """
            SELECT COUNT(*),
                   SUM(CASE WHEN status = 'Passed' THEN 1 ELSE 0 END)
            FROM executions WHERE application_id = ?
            """,
            (app_id,),
        ).fetchone()
        total_runs = row_stats[0] or 0
        passed_runs = row_stats[1] or 0
        pass_rate = round((passed_runs / total_runs) * 100, 1) if total_runs else 0.0
        open_bugs = conn.execute(
            "SELECT COUNT(*) FROM bugs WHERE application_id = ? AND retest_status != 'Fixed'",
            (app_id,),
        ).fetchone()[0]
        app_status = "Failing" if open_bugs > 0 else "Healthy"

        conn.execute(
            """
            INSERT INTO applications (
                id, name, url, environment, browser, viewport, authorized_domains,
                status, last_scanned, pass_rate, open_bugs, total_scenarios, description, created_at
            ) VALUES (?, ?, ?, 'Live', 'Chromium', 'Desktop', ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                status = excluded.status,
                last_scanned = excluded.last_scanned,
                pass_rate = excluded.pass_rate,
                open_bugs = excluded.open_bugs,
                total_scenarios = excluded.total_scenarios
            """,
            (
                app_id,
                host,
                url,
                json.dumps([host]),
                app_status,
                now,
                pass_rate,
                open_bugs,
                total_runs,
                f"Live tested target ({host})",
                job.get("startedAt") or now,
            ),
        )


def load_saved_jobs_from_disk() -> int:
    """Restore past evidence/RUN-*/report.json runs into memory & SQLite on startup."""
    loaded = 0
    for report_file in sorted(EVIDENCE_DIR.glob("RUN-*/report.json")):
        try:
            job = json.loads(report_file.read_text(encoding="utf-8"))
            job_id = job.get("jobId")
            if not job_id:
                continue
            with _JOBS_LOCK:
                if job_id not in _JOBS:
                    _JOBS[job_id] = job
            persist_job_to_db(job)
            loaded += 1
        except Exception:
            continue
    return loaded


def get_job(job_id: str) -> dict[str, Any] | None:
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
        return json.loads(json.dumps(job)) if job else None


def list_jobs() -> list[dict[str, Any]]:
    with _JOBS_LOCK:
        items = sorted(_JOBS.values(), key=lambda j: j["startedAt"], reverse=True)
        return [
            {
                "jobId": j["jobId"],
                "url": j["url"],
                "status": j["status"],
                "startedAt": j["startedAt"],
                "durationSec": j["durationSec"],
                "summary": j["summary"],
            }
            for j in items[:20]
        ]


def _update_job(job_id: str, **updates: Any) -> None:
    with _JOBS_LOCK:
        if job_id in _JOBS:
            _JOBS[job_id].update(updates)


def _add_log(job_id: str, level: str, message: str) -> None:
    with _JOBS_LOCK:
        if job_id in _JOBS:
            _JOBS[job_id]["logs"].append(
                {"time": _hhmmss(), "level": level, "message": message}
            )


def _add_check(
    job_id: str,
    name: str,
    status: str,
    details: str,
    duration_ms: int = 0,
) -> None:
    with _JOBS_LOCK:
        if job_id in _JOBS:
            _JOBS[job_id]["checks"].append(
                {
                    "id": f"chk-{len(_JOBS[job_id]['checks']) + 1}",
                    "name": name,
                    "status": status,  # passed | warning | failed
                    "details": details,
                    "durationMs": duration_ms,
                }
            )
            checks = _JOBS[job_id]["checks"]
            _JOBS[job_id]["summary"] = {
                "total": len(checks),
                "passed": sum(1 for c in checks if c["status"] == "passed"),
                "warnings": sum(1 for c in checks if c["status"] == "warning"),
                "failed": sum(1 for c in checks if c["status"] == "failed"),
                "issues": len(_JOBS[job_id]["issues"]),
            }


def _add_issue(
    job_id: str,
    severity: str,
    category: str,
    title: str,
    description: str,
    evidence: str = "",
) -> None:
    with _JOBS_LOCK:
        if job_id in _JOBS:
            idx = len(_JOBS[job_id]["issues"]) + 1
            _JOBS[job_id]["issues"].append(
                {
                    "id": f"BUG-{idx:03d}",
                    "severity": severity,  # Critical | High | Medium | Low
                    "category": category,
                    "title": title,
                    "description": description,
                    "evidence": evidence,
                }
            )
            _JOBS[job_id]["summary"]["issues"] = len(_JOBS[job_id]["issues"])


def _build_markdown_report(job: dict[str, Any]) -> str:
    s = job["summary"]
    lines = [
        f"# AutoQA Test Report — {job['url']}",
        "",
        f"**Run ID:** `{job['jobId']}`  ",
        f"**Status:** {job['status'].upper()}  ",
        f"**Started:** {job['startedAt']}  ",
        f"**Duration:** {job['durationSec']}s  ",
        f"**Results:** {s['passed']} passed · {s['warnings']} warnings · {s['failed']} failed · {s['issues']} issues found",
        "",
        "## Test Checks",
        "",
        "| Check | Status | Details | Duration |",
        "| --- | --- | --- | --- |",
    ]
    for c in job["checks"]:
        details = c["details"].replace("|", "\\|")
        lines.append(f"| {c['name']} | {c['status'].upper()} | {details} | {c['durationMs']}ms |")

    lines.extend(["", "## Issues Detected", ""])
    if not job["issues"]:
        lines.append("No issues were detected during this run.")
    else:
        for issue in job["issues"]:
            lines.extend(
                [
                    f"### [{issue['severity'].upper()}] {issue['id']}: {issue['title']}",
                    f"- **Category:** {issue['category']}",
                    f"- **Description:** {issue['description']}",
                ]
            )
            if issue.get("evidence"):
                lines.append(f"- **Evidence:** `{issue['evidence']}`")
            lines.append("")

    if job.get("pageStats"):
        st = job["pageStats"]
        lines.extend(
            [
                "## Page Overview",
                "",
                f"- **Title:** {st.get('title') or 'N/A'}",
                f"- **HTTP Status:** {st.get('httpStatus')}",
                f"- **Links:** {st.get('links')}",
                f"- **Buttons:** {st.get('buttons')}",
                f"- **Inputs:** {st.get('inputs')}",
                f"- **Forms:** {st.get('forms')}",
                f"- **Images:** {st.get('images')}",
            ]
        )

    return "\n".join(lines) + "\n"


def _run_job_worker(job_id: str, target_url: str) -> None:
    started_perf = time.perf_counter()
    job_dir = EVIDENCE_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    desktop_shot = job_dir / "latest.png"
    mobile_shot = job_dir / "mobile.png"
    trace_file = job_dir / "trace.zip"

    console_errors: list[str] = []
    network_errors: list[str] = []
    screenshot_paths: list[str] = []

    def capture(page: Any, dest: Path, url_key: str) -> None:
        page.screenshot(path=str(dest), full_page=False)
        dest_str = str(dest)
        if dest_str not in screenshot_paths:
            screenshot_paths.append(dest_str)
        ts = int(time.time() * 1000)
        _update_job(
            job_id,
            **{url_key: f"/evidence/{job_id}/{dest.name}?t={ts}"},
            screenshotPaths=list(screenshot_paths),
        )

    try:
        with sync_playwright() as p:
            _update_job(job_id, progress=8, currentAction="Launching Chromium browser...")
            _add_log(job_id, "info", f"Opening {target_url} in headless Chromium")

            browser = p.chromium.launch(headless=PLAYWRIGHT_HEADLESS)
            context = browser.new_context(viewport={"width": 1280, "height": 800})
            context.tracing.start(screenshots=False, snapshots=True, sources=False)
            page = context.new_page()

            page.on(
                "console",
                lambda msg: console_errors.append(msg.text)
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda err: console_errors.append(str(err)))
            page.on(
                "response",
                lambda res: network_errors.append(f"{res.status} {res.url}")
                if res.status >= 400
                else None,
            )

            # 1. Reachability & Load Performance
            _update_job(job_id, progress=18, currentAction=f"Navigating to {target_url}...")
            t0 = time.perf_counter()
            response = page.goto(
                target_url,
                wait_until="domcontentloaded",
                timeout=PLAYWRIGHT_TIMEOUT_MS,
            )
            try:
                page.wait_for_load_state("networkidle", timeout=2500)
            except Exception:
                pass
            load_ms = int((time.perf_counter() - t0) * 1000)
            http_status = response.status if response else 200
            capture(page, desktop_shot, "screenshotUrl")

            if http_status >= 400:
                _add_check(job_id, "Page Load & HTTP Status", "failed", f"Returned HTTP {http_status} in {load_ms}ms", load_ms)
                _add_issue(job_id, "Critical", "Availability", f"HTTP {http_status} error loading target page", f"The page returned status code {http_status}.", target_url)
            elif load_ms > 5000:
                _add_check(job_id, "Page Load & HTTP Status", "warning", f"Loaded HTTP {http_status} slowly ({load_ms}ms)", load_ms)
                _add_issue(job_id, "Low", "Performance", "Slow initial page load", f"Initial load took {load_ms}ms (threshold: 5000ms).", target_url)
            else:
                _add_check(job_id, "Page Load & HTTP Status", "passed", f"HTTP {http_status} OK · Loaded in {load_ms}ms", load_ms)
            _add_log(job_id, "success", f"Page responded HTTP {http_status} in {load_ms}ms")

            # 2. Metadata & Title
            _update_job(job_id, progress=32, currentAction="Checking page title & viewport metadata...")
            t0 = time.perf_counter()
            title = page.title().strip()
            meta = page.evaluate(
                """() => ({
                    hasViewport: !!document.querySelector('meta[name="viewport"]'),
                    hasDescription: !!document.querySelector('meta[name="description"]'),
                    lang: document.documentElement.getAttribute('lang') || '',
                    h1Count: document.querySelectorAll('h1').length
                })"""
            )
            dt = int((time.perf_counter() - t0) * 1000)
            if not title:
                _add_check(job_id, "Title & Metadata", "failed", "Missing <title> tag", dt)
                _add_issue(job_id, "Medium", "SEO / Usability", "Missing page title", "Document has no <title> element.", target_url)
            elif not meta["hasViewport"]:
                _add_check(job_id, "Title & Metadata", "warning", f'Title: "{title}" · Missing meta viewport', dt)
                _add_issue(job_id, "Medium", "Responsiveness", "Missing viewport meta tag", "Mobile devices may render desktop layout improperly.", target_url)
            else:
                _add_check(job_id, "Title & Metadata", "passed", f'Title: "{title[:50]}" · Viewport OK · {meta["h1Count"]} H1', dt)

            # 3. Interactive Elements Audit
            _update_job(job_id, progress=46, currentAction="Scanning links, buttons, forms, and inputs...")
            t0 = time.perf_counter()
            dom_stats = page.evaluate(
                """() => {
                    const links = Array.from(document.querySelectorAll('a[href]'));
                    const buttons = Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"]'));
                    const inputs = Array.from(document.querySelectorAll('input, textarea, select'));
                    const forms = Array.from(document.querySelectorAll('form'));
                    const imgs = Array.from(document.querySelectorAll('img'));
                    const brokenImgs = imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src || i.getAttribute('data-src') || 'unknown');
                    const missingAlt = imgs.filter(i => !i.hasAttribute('alt') || i.getAttribute('alt').trim() === '').length;
                    const unlabeledButtons = buttons.filter(b => {
                        const txt = (b.innerText || b.value || b.getAttribute('aria-label') || '').trim();
                        return !txt;
                    }).length;
                    const unlabeledInputs = inputs.filter(i => {
                        if (['hidden', 'submit', 'button'].includes(i.type)) return false;
                        const id = i.id;
                        const hasLabel = id && document.querySelector(`label[for="${id}"]`);
                        return !hasLabel && !i.getAttribute('aria-label') && !i.getAttribute('placeholder');
                    }).length;
                    return {
                        links: links.length,
                        buttons: buttons.length,
                        inputs: inputs.length,
                        forms: forms.length,
                        images: imgs.length,
                        brokenImgs: brokenImgs.slice(0, 10),
                        missingAlt,
                        unlabeledButtons,
                        unlabeledInputs
                    };
                }"""
            )
            dt = int((time.perf_counter() - t0) * 1000)
            _update_job(
                job_id,
                pageStats={
                    "title": title,
                    "httpStatus": http_status,
                    "loadMs": load_ms,
                    "links": dom_stats["links"],
                    "buttons": dom_stats["buttons"],
                    "inputs": dom_stats["inputs"],
                    "forms": dom_stats["forms"],
                    "images": dom_stats["images"],
                },
            )
            _add_check(
                job_id,
                "Interactive Elements Audit",
                "passed",
                f"{dom_stats['links']} links · {dom_stats['buttons']} buttons · {dom_stats['inputs']} inputs · {dom_stats['forms']} forms",
                dt,
            )
            _add_log(job_id, "info", f"Mapped {dom_stats['links']} links, {dom_stats['buttons']} buttons, {dom_stats['forms']} forms")

            # 4. Broken Images Check
            _update_job(job_id, progress=60, currentAction="Verifying images and media assets...")
            if dom_stats["brokenImgs"]:
                _add_check(job_id, "Images & Media Check", "failed", f"{len(dom_stats['brokenImgs'])} broken image(s) detected", 12)
                _add_issue(
                    job_id,
                    "Medium",
                    "Visual",
                    f"{len(dom_stats['brokenImgs'])} broken image(s) failed to load",
                    "One or more <img> elements failed to render with naturalWidth > 0.",
                    ", ".join(dom_stats["brokenImgs"][:3]),
                )
            else:
                _add_check(job_id, "Images & Media Check", "passed", f"All {dom_stats['images']} image(s) loaded cleanly", 10)

            # 5. Accessibility Quick Audit
            _update_job(job_id, progress=70, currentAction="Running accessibility checks...")
            a11y_issues = []
            if not meta["lang"]:
                a11y_issues.append("missing <html lang>")
            if dom_stats["missingAlt"] > 0:
                a11y_issues.append(f"{dom_stats['missingAlt']} image(s) missing alt text")
            if dom_stats["unlabeledButtons"] > 0:
                a11y_issues.append(f"{dom_stats['unlabeledButtons']} unlabeled button(s)")
            if dom_stats["unlabeledInputs"] > 0:
                a11y_issues.append(f"{dom_stats['unlabeledInputs']} unlabeled input(s)")

            if a11y_issues:
                _add_check(job_id, "Accessibility Audit", "warning", "; ".join(a11y_issues), 15)
                _add_issue(
                    job_id,
                    "Medium",
                    "Accessibility",
                    "Accessibility attributes missing",
                    "Detected: " + "; ".join(a11y_issues) + ".",
                    target_url,
                )
            else:
                _add_check(job_id, "Accessibility Audit", "passed", "Lang, alt attributes, and control labels look good", 15)

            # 6. Console & Network Errors Check
            _update_job(job_id, progress=80, currentAction="Checking console & network errors...")
            if console_errors:
                _add_check(job_id, "Console Errors Check", "failed", f"{len(console_errors)} JS console error(s) found", 5)
                _add_issue(
                    job_id,
                    "High",
                    "Console Error",
                    f"{len(console_errors)} JavaScript console error(s)",
                    console_errors[0][:240],
                    " | ".join(console_errors[:3]),
                )
            else:
                _add_check(job_id, "Console Errors Check", "passed", "Zero JavaScript console errors", 5)

            if network_errors:
                _add_check(job_id, "Network Requests Check", "warning", f"{len(network_errors)} failed request(s) (HTTP ≥ 400)", 5)
                _add_issue(
                    job_id,
                    "High",
                    "Network Error",
                    f"{len(network_errors)} failed network request(s)",
                    "Some resources returned HTTP error codes.",
                    " | ".join(network_errors[:3]),
                )
            else:
                _add_check(job_id, "Network Requests Check", "passed", "All network requests succeeded", 5)

            # 7. AI App-Specific Scenario Generation & Live Execution
            if GROQ_API_KEY:
                _update_job(job_id, progress=82, currentAction="AI analyzing app controls & generating custom tests...")
                _add_log(job_id, "info", "Analyzing this app's DOM to generate site-specific test scenarios")
                try:
                    raw_elements = page.evaluate(DOM_EXTRACTION_JS)
                    lines = []
                    for el in raw_elements[:30]:
                        attrs = [
                            el["type"] and f'type="{el["type"]}"',
                            el["name"] and f'name="{el["name"]}"',
                            el["required"] and "required",
                            el["href"] and f'href="{el["href"]}"',
                        ]
                        attr_str = " ".join(a for a in attrs if a)
                        lines.append(
                            f'[data-agent-id="{el["index"]}"] <{el["tag"]}> text="{el["text"]}" {attr_str}'
                        )
                    page_context = f"Page Title: {title}\nURL: {target_url}\n\nDOM Elements:\n" + "\n".join(lines)

                    suite = generate_test_scenarios(target_url, page_context)
                    ai_personas = [p.model_dump() for p in suite.personas]
                    ai_scenarios_log: list[dict[str, Any]] = []
                    _update_job(job_id, aiPersonas=ai_personas)
                    _add_log(
                        job_id,
                        "success",
                        f"AI generated {len(suite.personas)} persona(s) and {len(suite.test_cases)} custom scenario(s) for this app",
                    )

                    # Execute up to 2 tailored scenarios directly on the live page
                    for sc_idx, tc in enumerate(suite.test_cases[:2], start=1):
                        sc_start = time.perf_counter()
                        sc_status = "passed"
                        sc_error = ""
                        executed_step_msgs: list[str] = []

                        _update_job(
                            job_id,
                            progress=82 + sc_idx * 3,
                            currentAction=f"AI Test {sc_idx}: {tc.title[:48]}",
                        )
                        _add_log(job_id, "info", f"Running custom AI test {tc.test_id}: {tc.title}")

                        try:
                            # Reset back to target URL only if previous scenario navigated away
                            if sc_idx > 1 and page.url.rstrip("/") != target_url.rstrip("/"):
                                page.goto(target_url, wait_until="domcontentloaded", timeout=15000)
                                page.evaluate(DOM_EXTRACTION_JS)

                            for step in tc.steps[:4]:
                                action = step.action
                                target_id = step.target_element_id
                                val = step.input_value or ""

                                if action == "navigate":
                                    if val.startswith(("http://", "https://")):
                                        page.goto(val, wait_until="domcontentloaded", timeout=10000)
                                    executed_step_msgs.append(f"navigate -> {val}")
                                elif action == "wait":
                                    page.wait_for_timeout(200)
                                    executed_step_msgs.append("wait 200ms")
                                elif target_id and target_id != "N/A":
                                    loc = page.locator(f'[data-agent-id="{target_id}"]').first
                                    loc.wait_for(state="visible", timeout=2500)
                                    if action == "click":
                                        loc.click(timeout=2500)
                                    elif action == "fill":
                                        loc.fill(val, timeout=2500)
                                    elif action == "select":
                                        loc.select_option(val, timeout=2500)
                                    elif action == "press_key":
                                        loc.press(val or "Enter", timeout=2500)
                                    elif action == "submit":
                                        loc.press("Enter", timeout=2500)
                                    elif action == "assert_text":
                                        actual = loc.inner_text(timeout=2500)
                                        if val and val.lower() not in actual.lower():
                                            raise AssertionError(f"Expected '{val}' in '{actual[:100]}'")
                                    executed_step_msgs.append(f"{action} [id={target_id}]")
                                    page.wait_for_timeout(100)
                            capture(page, desktop_shot, "screenshotUrl")
                        except Exception as sc_exc:
                            sc_status = "warning"
                            sc_error = str(sc_exc)[:200]
                            capture(page, desktop_shot, "screenshotUrl")

                        sc_ms = int((time.perf_counter() - sc_start) * 1000)
                        details = (
                            f"[{tc.category} · {tc.persona_name}] "
                            + (f"Stopped: {sc_error}" if sc_error else f"Completed {len(executed_step_msgs)} step(s)")
                        )
                        _add_check(
                            job_id,
                            f"AI Test: {tc.title[:48]}",
                            sc_status,
                            details,
                            sc_ms,
                        )
                        if sc_status == "warning":
                            _add_issue(
                                job_id,
                                "Medium",
                                f"AI Scenario ({tc.category})",
                                f"{tc.test_id}: {tc.title}",
                                sc_error or "Custom AI test step could not complete.",
                                " -> ".join(executed_step_msgs) or target_url,
                            )
                        ai_scenarios_log.append(
                            {
                                "test_id": tc.test_id,
                                "title": tc.title,
                                "category": tc.category,
                                "persona": tc.persona_name,
                                "status": sc_status,
                                "steps": executed_step_msgs,
                                "error": sc_error,
                            }
                        )

                    _update_job(job_id, aiScenarios=ai_scenarios_log)
                    # Return to target URL only if we navigated away
                    if page.url.rstrip("/") != target_url.rstrip("/"):
                        page.goto(target_url, wait_until="domcontentloaded", timeout=15000)
                except Exception as ai_exc:
                    _add_log(job_id, "warning", f"Custom AI scenario step skipped: {ai_exc}")

            # 8. Scroll & Mobile Responsiveness Check
            _update_job(job_id, progress=92, currentAction="Testing mobile layout (390×844)...")
            page.evaluate("window.scrollTo(0, document.body.scrollHeight / 2)")
            page.wait_for_timeout(300)
            capture(page, desktop_shot, "screenshotUrl")

            page.set_viewport_size({"width": 390, "height": 844})
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(350)
            capture(page, mobile_shot, "mobileScreenshotUrl")
            overflow = page.evaluate(
                "() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth })"
            )
            if overflow["scrollWidth"] > overflow["clientWidth"] + 2:
                _add_check(
                    job_id,
                    "Mobile Responsiveness (390×844)",
                    "warning",
                    f"Horizontal overflow detected ({overflow['scrollWidth']}px > {overflow['clientWidth']}px)",
                    350,
                )
                _add_issue(
                    job_id,
                    "Medium",
                    "Responsiveness",
                    "Horizontal overflow on mobile viewport",
                    f"Page width is {overflow['scrollWidth']}px inside a {overflow['clientWidth']}px viewport.",
                    f"scrollWidth={overflow['scrollWidth']}px, clientWidth={overflow['clientWidth']}px",
                )
            else:
                _add_check(
                    job_id,
                    "Mobile Responsiveness (390×844)",
                    "passed",
                    "No horizontal overflow on mobile viewport",
                    350,
                )
            _add_log(job_id, "success", "Captured desktop and mobile screenshots")

            context.tracing.stop(path=str(trace_file))
            browser.close()

        duration_sec = round(time.perf_counter() - started_perf, 2)
        _update_job(
            job_id,
            status="completed",
            progress=100,
            currentAction="All tests completed",
            durationSec=duration_sec,
            finishedAt=_utc_now(),
            tracePath=str(trace_file),
            consoleErrors=list(console_errors),
            networkErrors=list(network_errors),
            screenshotPaths=list(screenshot_paths),
        )
        _add_log(job_id, "success", f"Run finished in {duration_sec}s · trace saved")

        # Compute retest comparison if this run is a retest of a previous run
        current_after = get_job(job_id)
        if current_after and current_after.get("retestOf"):
            prev = get_job(current_after["retestOf"])
            if prev:
                prev_issues = prev["summary"]["issues"]
                curr_issues = current_after["summary"]["issues"]
                prev_failed = prev["summary"]["failed"]
                curr_failed = current_after["summary"]["failed"]
                if prev_issues > 0 and curr_issues == 0 and curr_failed == 0:
                    verdict = "Fixed"
                elif curr_issues > prev_issues or curr_failed > prev_failed:
                    verdict = "Regression Detected"
                elif curr_issues < prev_issues or curr_failed < prev_failed:
                    verdict = "Improved"
                else:
                    verdict = "Unresolved"
                _update_job(
                    job_id,
                    retestComparison={
                        "previousJobId": prev["jobId"],
                        "verdict": verdict,
                        "previousIssues": prev_issues,
                        "currentIssues": curr_issues,
                        "previousFailed": prev_failed,
                        "currentFailed": curr_failed,
                        "previousScreenshotUrl": prev.get("screenshotUrl"),
                        "currentScreenshotUrl": current_after.get("screenshotUrl"),
                    },
                )
                _add_log(job_id, "info", f"Retest verdict vs {prev['jobId']}: {verdict}")

        # Save JSON & Markdown report immediately so results appear right away
        final_job = get_job(job_id)
        if final_job:
            md_content = _build_markdown_report(final_job)
            md_path = REPORTS_DIR / f"{job_id}.md"
            md_path.write_text(md_content, encoding="utf-8")
            (job_dir / "report.json").write_text(json.dumps(final_job, indent=2), encoding="utf-8")
            _update_job(
                job_id,
                reportMarkdown=md_content,
                reportPath=str(md_path),
            )
            persist_job_to_db(get_job(job_id) or final_job)

        # Generate structured LLM bug reports in parallel in the background
        if final_job and final_job.get("issues"):
            def _bg_bug_reports() -> None:
                try:
                    generated = generate_job_bug_reports(job_id)
                    _add_log(
                        job_id,
                        "success",
                        f"AI generated {len(generated)} structured bug report(s)",
                    )
                    updated_job = get_job(job_id)
                    if updated_job:
                        persist_job_to_db(updated_job)
                except Exception as exc:
                    _add_log(job_id, "warning", f"Auto bug report skipped: {exc}")

            threading.Thread(target=_bg_bug_reports, daemon=True).start()

    except Exception as exc:
        duration_sec = round(time.perf_counter() - started_perf, 2)
        _add_check(job_id, "Test Run Execution", "failed", str(exc)[:240], int(duration_sec * 1000))
        _add_issue(job_id, "Critical", "Runtime", "Failed to complete browser test", str(exc)[:300], target_url)
        _add_log(job_id, "error", f"Run error: {exc}")
        _update_job(
            job_id,
            status="failed",
            progress=100,
            currentAction="Run failed",
            durationSec=duration_sec,
            finishedAt=_utc_now(),
        )
        final_job = get_job(job_id)
        if final_job:
            md_content = _build_markdown_report(final_job)
            md_path = REPORTS_DIR / f"{job_id}.md"
            md_path.write_text(md_content, encoding="utf-8")
            _update_job(job_id, reportMarkdown=md_content, reportPath=str(md_path))


def start_live_test_job(url: str, retest_of: str | None = None) -> dict[str, Any]:
    """Validate URL, create a job record, and launch Playwright in a background thread."""
    normalized = url.strip()
    if not normalized.startswith(("http://", "https://")):
        normalized = "https://" + normalized
    host = extract_hostname(normalized)  # raises ValueError if invalid
    if " " in host or ("." not in host and host != "localhost"):
        raise ValueError(f"Please enter a valid website URL (got '{url}').")

    job_id = f"RUN-{uuid.uuid4().hex[:6].upper()}"
    job: dict[str, Any] = {
        "jobId": job_id,
        "url": normalized,
        "status": "running",
        "progress": 2,
        "currentAction": "Initializing test runner...",
        "startedAt": _utc_now(),
        "finishedAt": None,
        "durationSec": 0.0,
        "screenshotUrl": None,
        "mobileScreenshotUrl": None,
        "screenshotPaths": [],
        "tracePath": None,
        "consoleErrors": [],
        "networkErrors": [],
        "pageStats": None,
        "checks": [],
        "issues": [],
        "bugReports": [],
        "aiPersonas": [],
        "aiScenarios": [],
        "retestOf": retest_of,
        "retestComparison": None,
        "logs": [
            {
                "time": _hhmmss(),
                "level": "info",
                "message": (
                    f"Queued retest {job_id} (comparing against {retest_of}) for {normalized}"
                    if retest_of
                    else f"Queued test run {job_id} for {normalized}"
                ),
            }
        ],
        "summary": {"total": 0, "passed": 0, "warnings": 0, "failed": 0, "issues": 0},
        "reportMarkdown": "",
        "reportPath": None,
    }
    with _JOBS_LOCK:
        _JOBS[job_id] = job

    worker = threading.Thread(target=_run_job_worker, args=(job_id, normalized), daemon=True)
    worker.start()
    return {"job_id": job_id, "url": normalized, "status": "running", "retest_of": retest_of}


def start_retest_job(previous_job_id: str) -> dict[str, Any]:
    """Re-run all checks on the same URL as a previous run and compare results."""
    prev = get_job(previous_job_id)
    if not prev:
        raise ValueError(f"Previous run '{previous_job_id}' not found.")
    return start_live_test_job(prev["url"], retest_of=previous_job_id)


def generate_job_bug_reports(job_id: str) -> list[dict[str, Any]]:
    """Generate structured multimodal BugReports from a run's issues, logs, screenshots, and trace."""
    job = get_job(job_id)
    if not job:
        raise ValueError(f"Run '{job_id}' not found.")

    executed_steps = [
        f"{idx}. {c['name']} -> {c['status'].upper()} ({c['details']})"
        for idx, c in enumerate(job.get("checks", []), start=1)
    ]
    all_errors = list(job.get("consoleErrors", [])) + list(job.get("networkErrors", []))
    screenshots = list(job.get("screenshotPaths", []))
    trace_path = job.get("tracePath")

    targets = job.get("issues", [])
    if not targets:
        return []

    def _build_one(issue: dict[str, Any]) -> dict[str, Any]:
        bug_id = f"{job_id}-{issue['id']}"
        execution_data = {
            "bug_id": bug_id,
            "test_name": issue["title"],
            "severity": issue["severity"],
            "expected_behavior": "All automated Playwright checks pass without errors or visual regressions.",
            "executed_steps": executed_steps,
            "failure_reason": f"{issue['description']} ({issue.get('evidence', '')})".strip(),
            "errors": all_errors,
            "screenshots": screenshots,
            "trace_path": trace_path,
        }
        report = generate_bug_report(execution_data)
        md_path = save_markdown_report(report)
        item = report.model_dump()
        item["markdown_path"] = str(md_path)
        return item

    with ThreadPoolExecutor(max_workers=min(3, len(targets))) as pool:
        generated = list(pool.map(_build_one, targets))

    _update_job(job_id, bugReports=generated)
    _add_log(job_id, "success", f"Generated {len(generated)} structured bug report(s)")
    updated = get_job(job_id)
    if updated:
        persist_job_to_db(updated)
    return generated
