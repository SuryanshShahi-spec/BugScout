"""Context-aware AI Assistant chat for discussing issues from a Playwright test run."""

from __future__ import annotations

import json
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_groq import ChatGroq

from ..config import GROQ_API_KEY, GROQ_MODEL


def _build_run_context(job: dict[str, Any]) -> str:
    """Summarize the test run's checks, issues, errors, and bug reports for the LLM."""
    context = {
        "job_id": job.get("jobId"),
        "url": job.get("url"),
        "status": job.get("status"),
        "summary": job.get("summary"),
        "page_stats": job.get("pageStats"),
        "checks": job.get("checks", []),
        "issues": job.get("issues", []),
        "bug_reports": job.get("bugReports", []),
        "console_errors": job.get("consoleErrors", [])[:15],
        "network_errors": job.get("networkErrors", [])[:15],
        "retest_comparison": job.get("retestComparison"),
    }
    return json.dumps(context, indent=2)


def _fallback_reply(job: dict[str, Any], message: str) -> str:
    """Helpful deterministic answer when GROQ_API_KEY is missing or unreachable."""
    issues = job.get("issues", [])
    checks = job.get("checks", [])
    summary = job.get("summary", {})
    q = message.lower()

    if not issues:
        return (
            f"No issues were detected on {job.get('url')} "
            f"({summary.get('passed', 0)} passed, {summary.get('warnings', 0)} warnings, "
            f"{summary.get('failed', 0)} failed). You can still ask about specific checks or run a retest."
        )

    if any(k in q for k in ("fix", "how", "solve", "resolve", "recommend")):
        lines = [f"Here are recommended fixes for the {len(issues)} issue(s) on {job.get('url')}:"]
        for issue in issues[:5]:
            lines.append(
                f"\n- **{issue['id']} ({issue['severity']}) — {issue['title']}**: {issue['description']}"
            )
        return "\n".join(lines)

    if any(k in q for k in ("priority", "first", "critical", "severe", "important")):
        order = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
        top = sorted(issues, key=lambda i: order.get(i["severity"], 4))[0]
        return (
            f"Start with **{top['id']} ({top['severity']}) — {top['title']}**.\n"
            f"Category: {top['category']}\nDetails: {top['description']}"
        )

    lines = [
        f"Test run `{job.get('jobId')}` for `{job.get('url')}` found **{len(issues)} issue(s)** "
        f"across {len(checks)} checks:"
    ]
    for issue in issues[:5]:
        lines.append(f"- **{issue['id']} [{issue['severity']}]**: {issue['title']}")
    lines.append("\nAsk me how to fix any specific bug ID or which issue to prioritize first.")
    return "\n".join(lines)


def chat_about_run_issues(
    job: dict[str, Any],
    message: str,
    history: list[dict[str, str]] | None = None,
) -> dict[str, str]:
    """Answer user questions about issues detected in the given test run."""
    if not GROQ_API_KEY:
        return {"reply": _fallback_reply(job, message), "source": "fallback"}

    system_prompt = (
        "You are AutoQA's Senior QA Engineer AI Assistant. "
        "You help developers understand, prioritize, reproduce, and fix issues found in an automated Playwright test run. "
        "Base your answers strictly on the test run data provided below. "
        "Format every response cleanly in structured Markdown using short sections:\n"
        "- Use concise `###` headings (e.g., `### Summary`, `### Priority`, `### Root Cause`, `### Recommended Fix`).\n"
        "- Use bullet points or numbered steps for lists.\n"
        "- Put bug IDs, selectors, URLs, and errors in inline `` `code` ``.\n"
        "- Put code snippets in fenced code blocks with the language tag.\n"
        "- Avoid long unbroken paragraphs.\n\n"
        f"Active Test Run Context:\n{_build_run_context(job)}"
    )

    messages: list[Any] = [SystemMessage(content=system_prompt)]
    for turn in (history or [])[-10:]:
        role = turn.get("role", "user")
        content = (turn.get("content") or "").strip()
        if not content:
            continue
        if role == "assistant":
            messages.append(AIMessage(content=content))
        else:
            messages.append(HumanMessage(content=content))

    messages.append(HumanMessage(content=message))

    try:
        llm = ChatGroq(
            model=GROQ_MODEL,
            temperature=0.2,
            max_tokens=1024,
            api_key=GROQ_API_KEY,
        )
        response = llm.invoke(messages)
        reply = response.content if isinstance(response.content, str) else str(response.content)
        return {"reply": reply.strip(), "source": "llm"}
    except Exception:
        return {"reply": _fallback_reply(job, message), "source": "fallback"}
