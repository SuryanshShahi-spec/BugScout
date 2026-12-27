"""DOM interactive element extractor & Groq page analyzer (from legacy aiunders.py)."""

from __future__ import annotations

from typing import Any
from langchain_groq import ChatGroq
from playwright.async_api import async_playwright

from ..config import GROQ_API_KEY, GROQ_MODEL, PLAYWRIGHT_HEADLESS, PLAYWRIGHT_TIMEOUT_MS
from ..schemas import QAPageAnalysis


DOM_EXTRACTION_JS = """() => {
    const selectors = 'a, button, input, select, textarea, form, [role="button"]';
    const items = Array.from(document.querySelectorAll(selectors));
    return items
        .filter(el => el.offsetParent !== null || el.tagName.toLowerCase() === 'form')
        .map((el, index) => {
            el.setAttribute('data-agent-id', String(index));
            const tag = el.tagName.toLowerCase();
            const type = el.getAttribute('type') || '';
            const name = el.getAttribute('name') || '';
            const id = el.getAttribute('id') || '';
            const required = el.hasAttribute('required');
            const role = el.getAttribute('role') || tag;
            const text = (el.innerText || el.placeholder || el.ariaLabel || el.value || '').trim().slice(0, 60);
            const href = el.getAttribute('href') || '';
            return {
                index,
                tag,
                type,
                name,
                id,
                role,
                required,
                text,
                href,
                selector: id ? `#${id}` : `[data-agent-id="${index}"]`,
                interactable: true
            };
        });
}"""


async def extract_page_state(
    url: str, headless: bool = PLAYWRIGHT_HEADLESS
) -> tuple[str, list[dict[str, Any]], str]:
    """Extract live DOM interactive elements and return (context_text, elements, title)."""
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=headless)
        page = await browser.new_page(viewport={"width": 1280, "height": 800})
        await page.goto(url, wait_until="networkidle", timeout=PLAYWRIGHT_TIMEOUT_MS)
        title = await page.title()
        elements: list[dict[str, Any]] = await page.evaluate(DOM_EXTRACTION_JS)
        await browser.close()

    lines = []
    for el in elements[:80]:
        attrs = [
            el["type"] and f'type="{el["type"]}"',
            el["name"] and f'name="{el["name"]}"',
            el["required"] and "required",
            el["href"] and f'href="{el["href"]}"',
        ]
        attr_str = " ".join(a for a in attrs if a)
        lines.append(f'[data-agent-id="{el["index"]}"] <{el["tag"]}> text="{el["text"]}" {attr_str}')

    context_text = f"Page Title: {title}\nURL: {url}\n\nDOM Elements:\n" + "\n".join(lines)
    return context_text, elements, title


async def understand_page(url: str, page_context: str | None = None) -> QAPageAnalysis:
    """Analyze a page using Groq structured output."""
    if not GROQ_API_KEY:
        raise RuntimeError("GROQ_API_KEY is not configured in .env")

    if page_context is None:
        page_context, _, _ = await extract_page_state(url)

    llm = ChatGroq(
        model=GROQ_MODEL,
        temperature=0,
        max_tokens=4096,
        api_key=GROQ_API_KEY,
    )
    structured_llm = llm.with_structured_output(QAPageAnalysis, method="json_schema")

    prompt = f"""You are an autonomous software testing agent. Analyze the web interface inside <page_context> and populate the schema.

Rules:
- Base every functionality, user journey, input field, and test scenario strictly on the elements in <page_context>.
- Reference exact numeric element IDs in your descriptions and journey steps.
- Include only primary interactive controls—skip repetitive footer links.
- Do not invent forms or features that do not exist in <page_context>.

<page_context>
{page_context}
</page_context>"""

    return await structured_llm.ainvoke(prompt)
