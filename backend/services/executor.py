"""Playwright test execution agent (merged from legacy playwrig.py + executio.py)."""

from __future__ import annotations

import os
import time
from datetime import datetime, timezone
from typing import Any, Literal

from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError, sync_playwright

from ..config import EVIDENCE_DIR, PLAYWRIGHT_HEADLESS, PLAYWRIGHT_TIMEOUT_MS
from ..schemas import ExecutionReport, StepEvidence


TAG_ELEMENTS_JS = """() => {
    const selectors = 'a, button, input, select, textarea, form, [role="button"]';
    const items = Array.from(document.querySelectorAll(selectors));
    items
        .filter(el => el.offsetParent !== null || el.tagName.toLowerCase() === 'form')
        .forEach((el, index) => {
            if (!el.hasAttribute('data-agent-id')) {
                el.setAttribute('data-agent-id', String(index));
            }
        });
}"""


VIEWPORTS: dict[str, dict[str, int]] = {
    "Desktop": {"width": 1440, "height": 900},
    "Tablet": {"width": 768, "height": 1024},
    "Mobile": {"width": 390, "height": 844},
}


class PlaywrightExecutionAgent:
    def __init__(
        self,
        output_dir: str | None = None,
        headless: bool = PLAYWRIGHT_HEADLESS,
        browser_type: str = "Chromium",
        viewport: str = "Desktop",
    ):
        self.output_dir = output_dir or str(EVIDENCE_DIR)
        self.headless = headless
        self.browser_type = browser_type.lower()
        self.viewport = VIEWPORTS.get(viewport, VIEWPORTS["Desktop"])
        os.makedirs(self.output_dir, exist_ok=True)

    def _launch_browser(self, playwright_instance: Any) -> Any:
        if self.browser_type == "firefox":
            return playwright_instance.firefox.launch(headless=self.headless)
        if self.browser_type == "webkit":
            return playwright_instance.webkit.launch(headless=self.headless)
        return playwright_instance.chromium.launch(headless=self.headless)

    def _execute_single_action(self, page: Page, step: dict[str, Any]) -> None:
        action = step["action"]
        target_id = step.get("target_id") or step.get("target_element_id")
        value = step.get("value", step.get("input_value", ""))

        if action == "navigate":
            page.goto(str(value), wait_until="domcontentloaded", timeout=PLAYWRIGHT_TIMEOUT_MS)
            page.evaluate(TAG_ELEMENTS_JS)
            return

        if action == "wait":
            ms = int(value) if str(value).isdigit() else 1000
            page.wait_for_timeout(ms)
            return

        if not target_id or target_id == "N/A":
            raise ValueError(f"Action '{action}' requires a valid 'target_id'.")

        locator = page.locator(f'[data-agent-id="{target_id}"]')
        locator.first.wait_for(state="visible", timeout=5000)

        if action == "click":
            locator.first.click(timeout=5000)
        elif action == "fill":
            locator.first.fill(str(value), timeout=5000)
        elif action == "press_key":
            locator.first.press(str(value) or "Enter", timeout=5000)
        elif action == "select":
            locator.first.select_option(str(value), timeout=5000)
        elif action == "submit":
            locator.first.press("Enter", timeout=5000)
        elif action == "assert_text":
            actual_text = locator.first.inner_text(timeout=5000)
            if str(value) not in actual_text:
                raise AssertionError(f"Expected '{value}' in '{actual_text}'")
        else:
            raise ValueError(f"Unsupported action: {action}")

    def run_test_case(
        self, test_id: str, start_url: str, steps: list[dict[str, Any]]
    ) -> ExecutionReport:
        started_at = datetime.now(timezone.utc).isoformat()
        test_dir = os.path.join(self.output_dir, test_id)
        os.makedirs(test_dir, exist_ok=True)
        trace_path = os.path.join(test_dir, "trace.zip")

        step_results: list[StepEvidence] = []
        overall_status: Literal["passed", "failed"] = "passed"

        with sync_playwright() as p:
            browser = self._launch_browser(p)
            context = browser.new_context(viewport=self.viewport)
            context.tracing.start(screenshots=True, snapshots=True, sources=True)
            page = context.new_page()

            step_console_errors: list[str] = []
            step_network_errors: list[str] = []

            page.on(
                "console",
                lambda msg: step_console_errors.append(msg.text)
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda err: step_console_errors.append(str(err)))
            page.on(
                "response",
                lambda res: step_network_errors.append(f"{res.status} {res.url}")
                if res.status >= 400
                else None,
            )

            page.goto(start_url, wait_until="domcontentloaded", timeout=PLAYWRIGHT_TIMEOUT_MS)
            page.evaluate(TAG_ELEMENTS_JS)

            for idx, step in enumerate(steps, start=1):
                step_console_errors.clear()
                step_network_errors.clear()
                start_time = time.perf_counter()
                screenshot_path = os.path.join(test_dir, f"step_{idx:02d}.png")

                try:
                    self._execute_single_action(page, step)
                    page.wait_for_timeout(400)
                    status: Literal["passed", "failed"] = "passed"
                    error_msg = None
                except (PlaywrightTimeoutError, AssertionError, Exception) as exc:
                    status = "failed"
                    error_msg = str(exc)
                    overall_status = "failed"

                page.screenshot(path=screenshot_path, full_page=False)
                duration_ms = int((time.perf_counter() - start_time) * 1000)

                step_results.append(
                    StepEvidence(
                        step_number=idx,
                        action=step["action"],
                        target_id=step.get("target_id") or step.get("target_element_id"),
                        value=str(step.get("value", step.get("input_value", ""))),
                        status=status,
                        error_message=error_msg,
                        screenshot_path=screenshot_path,
                        url_after=page.url,
                        console_errors=list(step_console_errors),
                        network_errors=list(step_network_errors),
                        duration_ms=duration_ms,
                    )
                )

                if status == "failed":
                    break

            context.tracing.stop(path=trace_path)
            browser.close()

        return ExecutionReport(
            test_id=test_id,
            status=overall_status,
            started_at=started_at,
            finished_at=datetime.now(timezone.utc).isoformat(),
            trace_path=trace_path,
            steps=step_results,
        )
