"""Playwright + BeautifulSoup page scanner (fixed from legacy scanner.py)."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

from ..config import EVIDENCE_DIR, PLAYWRIGHT_HEADLESS, PLAYWRIGHT_TIMEOUT_MS


def scan_application(
    target_url: str,
    session_id: str = "scan_output",
    headless: bool = PLAYWRIGHT_HEADLESS,
) -> dict[str, Any]:
    """Scan a live URL, save screenshot + DOM snapshot + structured metadata."""
    out_dir = EVIDENCE_DIR / session_id
    out_dir.mkdir(parents=True, exist_ok=True)

    screenshot_path = out_dir / "scan.png"
    html_path = out_dir / "scan.html"
    json_path = out_dir / "scan_data.json"

    start = time.perf_counter()
    status_code = 200
    title = ""

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        response = page.goto(
            target_url,
            wait_until="networkidle",
            timeout=PLAYWRIGHT_TIMEOUT_MS,
        )
        if response is not None:
            status_code = response.status
        title = page.title()

        page.screenshot(path=str(screenshot_path), full_page=True)
        raw_dom = page.content()
        html_path.write_text(raw_dom, encoding="utf-8")
        browser.close()

    load_time_ms = int((time.perf_counter() - start) * 1000)
    soup = BeautifulSoup(raw_dom, "html.parser")

    links: list[dict[str, str]] = []
    for a in soup.find_all("a", href=True):
        links.append(
            {
                "text": a.get_text(strip=True)[:80],
                "href": urljoin(target_url, a["href"]),
            }
        )

    buttons: list[dict[str, Any]] = []
    for btn in soup.find_all(["button", "input"]):
        if btn.name == "input" and btn.get("type") not in ["button", "submit", "reset"]:
            continue
        buttons.append(
            {
                "tag": btn.name,
                "type": btn.get("type", "button"),
                "id": btn.get("id"),
                "name": btn.get("name"),
                "text": (btn.get_text(strip=True) or btn.get("value", ""))[:80],
            }
        )

    # Bug fix: pass tag list and append parsed forms to results["forms"]
    forms: list[dict[str, Any]] = []
    for form in soup.find_all("form"):
        inputs = []
        for inp in form.find_all(["input", "textarea", "select"]):
            inputs.append(
                {
                    "tag": inp.name,
                    "type": inp.get("type", "text"),
                    "name": inp.get("name"),
                    "id": inp.get("id"),
                    "placeholder": inp.get("placeholder"),
                    "required": inp.has_attr("required"),
                }
            )
        forms.append(
            {
                "action": urljoin(target_url, form.get("action", "")),
                "method": (form.get("method") or "get").upper(),
                "inputs": inputs,
            }
        )

    results: dict[str, Any] = {
        "url": target_url,
        "title": title,
        "status_code": status_code,
        "load_time_ms": load_time_ms,
        "links": links,
        "buttons": buttons,
        "forms": forms,
        "screenshot_path": str(screenshot_path),
        "html_path": str(html_path),
        "json_path": str(json_path),
    }

    Path(json_path).write_text(json.dumps(results, indent=2), encoding="utf-8")
    return results
