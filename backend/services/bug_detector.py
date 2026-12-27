"""AI bug detection analyzer (completed from legacy bugdetec.py stub)."""

from __future__ import annotations

from langchain_groq import ChatGroq

from ..config import GROQ_API_KEY, GROQ_MODEL
from ..schemas import BugDetectionReport, DetectedBug, ExecutionReport


def _deterministic_fallback(report: ExecutionReport) -> BugDetectionReport:
    """Rule-based bug report fallback when Groq API is unavailable."""
    bugs: list[DetectedBug] = []
    for step in report.steps:
        if step.status == "failed" or step.console_errors or step.network_errors:
            category = (
                "network_error"
                if step.network_errors
                else "console_error"
                if step.console_errors
                else "functional"
            )
            evidence_parts = []
            if step.error_message:
                evidence_parts.append(step.error_message)
            evidence_parts.extend(step.console_errors)
            evidence_parts.extend(step.network_errors)

            bugs.append(
                DetectedBug(
                    title=f"Failure during step {step.step_number} ({step.action})",
                    description=step.error_message or "Runtime error detected during execution.",
                    category=category,
                    severity="high" if step.status == "failed" else "medium",
                    expected_behavior=f"Step '{step.action}' completes without errors.",
                    actual_behavior="; ".join(evidence_parts) or "Assertion failed.",
                    evidence=f"URL: {step.url_after} | Screenshot: {step.screenshot_path}",
                    reproduction_steps=[
                        f"Step {s.step_number}: {s.action} target={s.target_id} value={s.value}"
                        for s in report.steps[: step.step_number]
                    ],
                )
            )

    passed = report.status == "passed" and len(bugs) == 0
    return BugDetectionReport(
        test_case_id=report.test_id,
        passed=passed,
        confidence_score=0.9 if not passed else 0.95,
        bugs=bugs,
        summary="No defects detected." if passed else f"Detected {len(bugs)} issue(s) from execution telemetry.",
    )


def analyze_execution_for_bugs(report: ExecutionReport) -> BugDetectionReport:
    """Use Groq LLM to classify bugs from a Playwright ExecutionReport, with safe fallback."""
    if not GROQ_API_KEY:
        return _deterministic_fallback(report)

    try:
        llm = ChatGroq(
            model=GROQ_MODEL,
            temperature=0,
            max_tokens=2048,
            api_key=GROQ_API_KEY,
        )
        structured_llm = llm.with_structured_output(BugDetectionReport)
        prompt = f"""You are an expert QA Bug Triage Agent.
Analyze the Playwright execution telemetry below and report any real functional, console, network, visual, or accessibility bugs.

Execution Report JSON:
{report.model_dump_json(indent=2)}
"""
        return structured_llm.invoke(prompt)
    except Exception:
        return _deterministic_fallback(report)
