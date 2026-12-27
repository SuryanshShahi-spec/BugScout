"""Multimodal structured bug report generator & Markdown exporter.

Merged from legacy bugrepor.py + generate.py with a clean rule-based fallback
when GROQ_API_KEY is not configured or the LLM call fails.
"""

from __future__ import annotations

import base64
import mimetypes
from pathlib import Path
from typing import Any, Literal

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq

from ..config import BASE_DIR, GROQ_API_KEY, GROQ_MODEL
from ..schemas import BugReport

REPORTS_DIR = BASE_DIR / "reports"

BUG_REPORT_SYSTEM_PROMPT = (
    "You are a Senior QA Engineer generating structured bug reports from automated Playwright test failures. "
    "Inspect the attached screenshots carefully to describe visual errors, error banners, or layout regressions "
    "in 'visual_observations'. Convert technical step logs into clear, human-readable reproduction steps. "
    "Assign severity strictly based on user impact: Critical (crash, security, checkout/auth blocker), "
    "High (main feature fails with no workaround), Medium (feature partially works or has workaround), "
    "Low (cosmetic, alignment, or text issue). "
    "Preserve the exact screenshot_paths and trace_path provided in the input."
)


def encode_image_to_data_url(image_path: str) -> str:
    path = Path(image_path)
    mime_type, _ = mimetypes.guess_type(path)
    mime_type = mime_type or "image/png"
    b64_data = base64.b64encode(path.read_bytes()).decode("utf-8")
    return f"data:{mime_type};base64,{b64_data}"


def _fallback_bug_report(execution_data: dict[str, Any]) -> BugReport:
    """Deterministic structured BugReport when LLM vision is unavailable."""
    severity_raw = str(execution_data.get("severity", "Medium")).capitalize()
    severity: Literal["Critical", "High", "Medium", "Low"] = (
        severity_raw
        if severity_raw in {"Critical", "High", "Medium", "Low"}
        else "Medium"
    )
    bug_id = str(execution_data.get("bug_id") or "BUG-001")
    screenshots: list[str] = [str(p) for p in execution_data.get("screenshots", [])]
    trace_path = execution_data.get("trace_path")
    executed_steps = [str(s) for s in execution_data.get("executed_steps", [])]
    errors = [str(e) for e in execution_data.get("errors", [])]

    visual_note = (
        f"Captured {len(screenshots)} screenshot(s) showing the page state during the failure."
        if screenshots
        else "No screenshots were attached for visual inspection."
    )
    if execution_data.get("failure_reason"):
        visual_note += f" Observed condition: {execution_data['failure_reason']}"

    return BugReport(
        bug_id=bug_id,
        title=str(execution_data.get("test_name") or "Automated test failure"),
        severity=severity,
        summary=str(
            execution_data.get("failure_reason")
            or "An automated Playwright check detected a defect on the target page."
        ),
        visual_observations=visual_note,
        reproduction_steps=executed_steps
        or ["Open the target URL in Chromium.", "Observe the reported failure condition."],
        expected_result=str(
            execution_data.get("expected_behavior")
            or "All automated checks pass with zero console or network errors."
        ),
        actual_result=str(
            execution_data.get("failure_reason")
            or "One or more assertions failed during test execution."
        ),
        console_or_network_errors=errors,
        screenshot_paths=screenshots,
        trace_path=str(trace_path) if trace_path else None,
    )


def generate_bug_report(execution_data: dict[str, Any]) -> BugReport:
    """Generate a structured BugReport from Playwright failure data & screenshots."""
    screenshots: list[str] = [str(p) for p in execution_data.get("screenshots", [])[:3]]
    trace_path = execution_data.get("trace_path")

    if not GROQ_API_KEY:
        return _fallback_bug_report(
            {**execution_data, "screenshots": screenshots, "trace_path": trace_path}
        )

    text_payload = (
        f"Bug ID: {execution_data.get('bug_id', 'BUG-001')}\n"
        f"Test Case: {execution_data['test_name']}\n"
        f"Expected Behavior: {execution_data['expected_behavior']}\n"
        "Executed Steps Log:\n" + "\n".join(execution_data.get("executed_steps", [])) + "\n"
        f"Detected Failure / Visual Diff: {execution_data['failure_reason']}\n"
        "Console & Network Errors:\n" + "\n".join(execution_data.get("errors", [])) + "\n"
        f"Captured Screenshot Paths: {screenshots}\n"
        f"Trace File: {trace_path}"
    )

    human_content: list[dict[str, Any]] = [{"type": "text", "text": text_payload}]
    for img_path in screenshots:
        if Path(img_path).exists():
            human_content.append(
                {
                    "type": "image_url",
                    "image_url": {"url": encode_image_to_data_url(img_path)},
                }
            )

    try:
        llm = ChatGroq(
            model=GROQ_MODEL,
            temperature=0.1,
            max_tokens=2048,
            api_key=GROQ_API_KEY,
        )
        structured_reporter = llm.with_structured_output(BugReport)
        report: BugReport = structured_reporter.invoke(
            [
                SystemMessage(content=BUG_REPORT_SYSTEM_PROMPT),
                HumanMessage(content=human_content),
            ]
        )
        # Strictly preserve exact screenshot_paths and trace_path from input
        report.screenshot_paths = screenshots
        report.trace_path = str(trace_path) if trace_path else None
        return report
    except Exception:
        return _fallback_bug_report(
            {**execution_data, "screenshots": screenshots, "trace_path": trace_path}
        )


def save_markdown_report(report: BugReport, output_dir: Path | str = REPORTS_DIR) -> Path:
    """Persist a BugReport as a clean Markdown document in reports/."""
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    md_path = out_dir / f"{report.bug_id}.md"

    steps_md = "\n".join(
        f"{i}. {step}" for i, step in enumerate(report.reproduction_steps, start=1)
    )
    errors_md = (
        "\n".join(f"- `{err}`" for err in report.console_or_network_errors)
        if report.console_or_network_errors
        else "None"
    )
    screenshots_md = "\n".join(
        f"### Screenshot {i}\n![Screenshot {i}]({path})"
        for i, path in enumerate(report.screenshot_paths, start=1)
    )

    content = f"""# [{report.severity.upper()}] {report.bug_id}: {report.title}

**Severity:** {report.severity}  
**Trace Archive:** `{report.trace_path or "N/A"}`

## Summary
{report.summary}

## Visual Observations (Screenshot Analysis)
{report.visual_observations}

## Steps to Reproduce
{steps_md}

## Expected Result
{report.expected_result}

## Actual Result
{report.actual_result}

## Console & Network Errors
{errors_md}

## Attached Screenshots
{screenshots_md if screenshots_md else "No screenshots captured."}
"""
    md_path.write_text(content, encoding="utf-8")
    return md_path
