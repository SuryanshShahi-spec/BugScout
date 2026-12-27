"""Unified 8-stage autonomous QA pipeline orchestrator.

Connects all refactored services into a single repeatable workflow:
1. Application Scanning (scanner.py)
2. DOM and Accessibility Analysis (ai_analyzer.py)
3. UI Understanding (ai_analyzer.py / Groq)
4. Persona Generation (scenario_gen.py / Groq)
5. Test Scenario Generation (scenario_gen.py / Groq)
6. Test Execution (executor.py / Playwright)
7. Bug Detection (bug_detector.py / Groq + fallback)
8. Report Generation (SQLite persistence)
"""

from __future__ import annotations

import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from .config import EVIDENCE_DIR
from .database import get_conn, utc_now
from .services.ai_analyzer import extract_page_state, understand_page
from .services.bug_detector import analyze_execution_for_bugs
from .services.executor import PlaywrightExecutionAgent
from .services.scanner import scan_application
from .services.scenario_gen import generate_test_scenarios


STAGE_DEFINITIONS = [
    ("scanning", "Application Scanning", "Crawls routes and captures DOM + screenshot."),
    ("dom_analysis", "DOM and Accessibility Analysis", "Extracts interactive elements with data-agent-id."),
    ("ui_understanding", "UI Understanding", "LLM identifies flows, inputs, and edge cases."),
    ("persona_generation", "Persona Generation", "Synthesizes realistic user personas."),
    ("scenario_generation", "Test Scenario Generation", "Generates executable test scenarios."),
    ("execution", "Test Execution", "Playwright runs generated steps with tracing."),
    ("bug_detection", "Bug Detection", "Classifies failures, console, and network errors."),
    ("report_generation", "Report Generation", "Saves structured reports to SQLite."),
]


def _default_stages() -> list[dict[str, Any]]:
    return [
        {
            "id": idx + 1,
            "key": key,
            "name": name,
            "description": desc,
            "status": "pending",
            "progress": 0,
        }
        for idx, (key, name, desc) in enumerate(STAGE_DEFINITIONS)
    ]


def _now_hhmmss() -> str:
    return datetime.now().strftime("%H:%M:%S")


def _update_session(
    session_id: str,
    *,
    status: str | None = None,
    current_stage_index: int | None = None,
    progress: int | None = None,
    stages: list[dict[str, Any]] | None = None,
    logs: list[dict[str, Any]] | None = None,
    discovered_pages: list[dict[str, Any]] | None = None,
    interactive_elements: list[dict[str, Any]] | None = None,
    personas: list[dict[str, Any]] | None = None,
    completed_at: str | None = None,
) -> None:
    fields: list[str] = []
    values: list[Any] = []
    if status is not None:
        fields.append("status = ?")
        values.append(status)
    if current_stage_index is not None:
        fields.append("current_stage_index = ?")
        values.append(current_stage_index)
    if progress is not None:
        fields.append("progress = ?")
        values.append(progress)
    if stages is not None:
        fields.append("stages_json = ?")
        values.append(json.dumps(stages))
    if logs is not None:
        fields.append("logs_json = ?")
        values.append(json.dumps(logs))
    if discovered_pages is not None:
        fields.append("discovered_pages_json = ?")
        values.append(json.dumps(discovered_pages))
    if interactive_elements is not None:
        fields.append("interactive_elements_json = ?")
        values.append(json.dumps(interactive_elements))
    if personas is not None:
        fields.append("personas_json = ?")
        values.append(json.dumps(personas))
    if completed_at is not None:
        fields.append("completed_at = ?")
        values.append(completed_at)

    if not fields:
        return
    values.append(session_id)
    with get_conn() as conn:
        conn.execute(f"UPDATE agent_sessions SET {', '.join(fields)} WHERE session_id = ?", values)


def run_autonomous_pipeline(
    application_id: str,
    application_name: str,
    target_url: str,
    session_id: str | None = None,
    browser: str = "Chromium",
    viewport: str = "Desktop",
    execute_tests: bool = True,
) -> dict[str, Any]:
    """Execute the full merged AutoQA pipeline synchronously (safe for threadpool/CLI)."""
    sid = session_id or f"SES-{uuid.uuid4().hex[:6].upper()}"
    stages = _default_stages()
    logs: list[dict[str, Any]] = []
    discovered_pages: list[dict[str, Any]] = []
    interactive_elements: list[dict[str, Any]] = []
    personas_ui: list[dict[str, Any]] = []
    generated_case_records: list[dict[str, Any]] = []
    bug_records: list[dict[str, Any]] = []

    def log(level: str, stage_label: str, message: str) -> None:
        logs.append(
            {
                "id": f"log-{uuid.uuid4().hex[:8]}",
                "timestamp": _now_hhmmss(),
                "level": level,
                "stage": stage_label,
                "message": message,
            }
        )

    def mark(idx: int, stage_status: str, pct: int, summary: str | None = None) -> None:
        stages[idx]["status"] = stage_status
        stages[idx]["progress"] = pct
        if summary is not None:
            stages[idx]["summary"] = summary
        overall = int(sum(s["progress"] for s in stages) / len(stages))
        _update_session(
            sid,
            current_stage_index=idx,
            progress=overall,
            stages=stages,
            logs=logs,
            discovered_pages=discovered_pages,
            interactive_elements=interactive_elements,
            personas=personas_ui,
        )

    # Create session row if it doesn't exist yet
    with get_conn() as conn:
        exists = conn.execute(
            "SELECT 1 FROM agent_sessions WHERE session_id = ?", (sid,)
        ).fetchone()
        if not exists:
            conn.execute(
                """
                INSERT INTO agent_sessions (
                    session_id, application_id, target_url, status, current_stage_index,
                    progress, started_at, stages_json, logs_json, discovered_pages_json,
                    interactive_elements_json, personas_json
                ) VALUES (?, ?, ?, 'running', 0, 0, ?, ?, '[]', '[]', '[]', '[]')
                """,
                (sid, application_id, target_url, utc_now(), json.dumps(stages)),
            )

    try:
        # 1. Scanning
        log("info", "Scanning", f"Scanning {target_url} with Playwright...")
        mark(0, "running", 25)
        scan = scan_application(target_url, session_id=sid)
        discovered_pages.append(
            {
                "id": f"pg-{uuid.uuid4().hex[:6]}",
                "path": "/",
                "title": scan.get("title") or target_url,
                "statusCode": scan.get("status_code", 200),
                "loadTimeMs": scan.get("load_time_ms", 0),
                "elementsCount": len(scan.get("links", [])) + len(scan.get("buttons", [])),
                "accessibilityScore": 90,
            }
        )
        log(
            "success",
            "Scanning",
            f"Captured screenshot & DOM ({len(scan['links'])} links, {len(scan['buttons'])} buttons, {len(scan['forms'])} forms).",
        )
        mark(0, "completed", 100, f"Scanned {len(scan['links'])} links and {len(scan['forms'])} forms.")

        # 2. DOM Extraction
        log("info", "DOM", "Extracting visible interactive elements with data-agent-id...")
        mark(1, "running", 30)
        page_context, raw_elements, _ = asyncio.run(extract_page_state(target_url))
        interactive_elements.extend(
            {
                "id": f"el-{el['index']}",
                "tag": el["tag"],
                "selector": el["selector"],
                "label": el["text"] or el["name"] or el["tag"],
                "page": "/",
                "role": el["role"],
                "interactable": True,
            }
            for el in raw_elements[:40]
        )
        log("success", "DOM", f"Mapped {len(raw_elements)} interactive controls.")
        mark(1, "completed", 100, f"{len(raw_elements)} interactive elements mapped.")

        # 3. UI Understanding
        mark(2, "running", 30)
        try:
            analysis = asyncio.run(understand_page(target_url, page_context=page_context))
            log("agent", "UI Analysis", f"Page purpose: {analysis.page_purpose[:120]}")
            mark(2, "completed", 100, f"Identified {len(analysis.possible_user_journeys)} user journeys.")
        except Exception as exc:
            log("warning", "UI Analysis", f"LLM analysis skipped: {exc}")
            mark(2, "completed", 100, "Completed with DOM heuristics (LLM unavailable).")

        # 4 & 5. Personas + Scenarios
        mark(3, "running", 35)
        suite = None
        try:
            suite = generate_test_scenarios(target_url, page_context)
            colors = ["#3B82F6", "#8B5CF6", "#10B981", "#F59E0B"]
            for idx, persona in enumerate(suite.personas):
                personas_ui.append(
                    {
                        "id": f"per-{idx + 1}",
                        "name": persona.name,
                        "role": f"{persona.behavior_type} · {persona.technical_proficiency}",
                        "goal": persona.goal,
                        "behavior": persona.behavior_type.replace("_", " ").title(),
                        "riskFocus": persona.goal[:80],
                        "avatarColor": colors[idx % len(colors)],
                    }
                )
            mark(3, "completed", 100, f"Generated {len(personas_ui)} user personas.")

            mark(4, "running", 40)
            category_map = {
                "functional": "Functional Testing",
                "validation": "Form Validation",
                "negative": "Functional Testing",
                "security": "Functional Testing",
                "ui_state": "Visual Testing",
                "accessibility": "Accessibility Testing",
            }
            now = utc_now()
            with get_conn() as conn:
                for tc in suite.test_cases:
                    scen_id = f"{tc.test_id}-{uuid.uuid4().hex[:4].upper()}"
                    steps_ui = [
                        {
                            "id": f"s{s.step_number}",
                            "order": s.step_number,
                            "action": s.description,
                            "target": s.target_element_id if s.target_element_id != "N/A" else None,
                            "value": s.input_value or None,
                            "_raw": s.model_dump(),
                        }
                        for s in tc.steps
                    ]
                    record = {
                        "id": scen_id,
                        "application_id": application_id,
                        "application_name": application_name,
                        "title": tc.title,
                        "description": suite.page_summary,
                        "category": category_map.get(tc.category, "Functional Testing"),
                        "persona": tc.persona_name,
                        "priority": "High" if tc.category in {"functional", "security"} else "Medium",
                        "status": "Draft",
                        "steps": steps_ui,
                        "expected_result": "; ".join(tc.expected_results),
                        "created_at": now,
                    }
                    generated_case_records.append(record)
                    conn.execute(
                        """
                        INSERT INTO scenarios (
                            id, application_id, application_name, title, description, category,
                            persona, priority, status, steps_json, expected_result,
                            estimated_duration_sec, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            record["id"],
                            record["application_id"],
                            record["application_name"],
                            record["title"],
                            record["description"],
                            record["category"],
                            record["persona"],
                            record["priority"],
                            record["status"],
                            json.dumps(record["steps"]),
                            record["expected_result"],
                            max(5, len(steps_ui) * 4),
                            now,
                        ),
                    )
            log("success", "Scenarios", f"Saved {len(generated_case_records)} generated test scenarios to SQLite.")
            mark(4, "completed", 100, f"Generated {len(generated_case_records)} test scenarios.")
        except Exception as exc:
            log("warning", "Scenarios", f"LLM scenario generation skipped: {exc}")
            mark(3, "completed", 100, "Skipped (configure GROQ_API_KEY).")
            mark(4, "completed", 100, "Skipped (configure GROQ_API_KEY).")

        # 6 & 7. Execution & Bug Detection (first generated scenario if enabled)
        if execute_tests and generated_case_records:
            mark(5, "running", 40)
            target_case = generated_case_records[0]
            raw_steps = [
                {
                    "action": s["_raw"]["action"],
                    "target_id": s["_raw"]["target_element_id"],
                    "value": s["_raw"]["input_value"],
                }
                for s in target_case["steps"]
                if "_raw" in s
            ]
            agent = PlaywrightExecutionAgent(
                output_dir=str(EVIDENCE_DIR),
                browser_type=browser,
                viewport=viewport,
            )
            exec_report = agent.run_test_case(
                test_id=target_case["id"],
                start_url=target_url,
                steps=raw_steps,
            )
            mark(5, "completed", 100, f"Executed {target_case['id']} ({exec_report.status}).")

            mark(6, "running", 50)
            bug_report = analyze_execution_for_bugs(exec_report)
            now = utc_now()
            screenshot_url = (
                f"/evidence/{target_case['id']}/step_{len(exec_report.steps):02d}.png"
                if exec_report.steps
                else f"/evidence/{sid}/scan.png"
            )
            exec_logs = [
                {
                    "timestamp": _now_hhmmss(),
                    "level": "error" if st.status == "failed" else "action",
                    "message": st.error_message or f"{st.action} -> {st.target_id or st.value}",
                    "durationMs": st.duration_ms,
                }
                for st in exec_report.steps
            ]
            total_ms = sum(st.duration_ms for st in exec_report.steps)
            passed_steps = sum(1 for st in exec_report.steps if st.status == "passed")

            with get_conn() as conn:
                conn.execute(
                    """
                    INSERT INTO executions (
                        id, run_id, application_id, application_name, scenario_id, scenario_title,
                        status, duration_sec, executed_at, browser, viewport, environment,
                        screenshot_url, logs_json, error_message, assertions_passed, assertions_total
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        f"EX-{uuid.uuid4().hex[:6].upper()}",
                        sid,
                        application_id,
                        application_name,
                        target_case["id"],
                        target_case["title"],
                        "Passed" if exec_report.status == "passed" else "Failed",
                        round(total_ms / 1000, 2),
                        now,
                        browser,
                        viewport,
                        "Staging",
                        screenshot_url,
                        json.dumps(exec_logs),
                        next((s.error_message for s in exec_report.steps if s.error_message), None),
                        passed_steps,
                        len(exec_report.steps),
                    ),
                )
                for b in bug_report.bugs:
                    bug_id = f"BUG-{uuid.uuid4().hex[:5].upper()}"
                    bug_records.append({"id": bug_id, "title": b.title, "severity": b.severity})
                    conn.execute(
                        """
                        INSERT INTO bugs (
                            id, title, description, application_id, application_name, affected_page,
                            category, severity, reproducibility, reproduction_steps_json,
                            expected_behavior, actual_behavior, screenshot_url, logs_json,
                            first_detected_at, scenario_id, retest_status, browser, viewport
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            bug_id,
                            b.title,
                            b.description,
                            application_id,
                            application_name,
                            "/",
                            "Functional" if b.category == "functional" else "Visual",
                            b.severity.capitalize(),
                            "Always",
                            json.dumps(b.reproduction_steps),
                            b.expected_behavior,
                            b.actual_behavior,
                            screenshot_url,
                            json.dumps([b.evidence]),
                            now,
                            target_case["id"],
                            "Unresolved",
                            browser,
                            viewport,
                        ),
                    )
            mark(6, "completed", 100, f"Detected {len(bug_records)} bug(s).")
        else:
            mark(5, "completed", 100, "No executable steps queued.")
            mark(6, "completed", 100, "0 new defects flagged.")

        # 8. Report Generation & Application stats update
        mark(7, "running", 70)
        with get_conn() as conn:
            total_scen = conn.execute(
                "SELECT COUNT(*) FROM scenarios WHERE application_id = ?", (application_id,)
            ).fetchone()[0]
            open_bugs = conn.execute(
                "SELECT COUNT(*) FROM bugs WHERE application_id = ? AND retest_status != 'Fixed'",
                (application_id,),
            ).fetchone()[0]
            conn.execute(
                """
                UPDATE applications
                SET status = ?, last_scanned = ?, open_bugs = ?, total_scenarios = ?
                WHERE id = ?
                """,
                ("Failing" if open_bugs > 0 else "Healthy", utc_now(), open_bugs, total_scen, application_id),
            )
        log("success", "Report", f"Pipeline {sid} finished successfully.")
        mark(7, "completed", 100, "Report persisted to SQLite.")
        _update_session(sid, status="completed", progress=100, completed_at=utc_now())

        return {
            "session_id": sid,
            "status": "completed",
            "scenarios_created": len(generated_case_records),
            "bugs_detected": len(bug_records),
        }

    except Exception as exc:
        log("error", "Pipeline", str(exc))
        _update_session(sid, status="failed", logs=logs, stages=stages, completed_at=utc_now())
        return {"session_id": sid, "status": "failed", "error": str(exc)}
