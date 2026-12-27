"""AI persona & test scenario generator (from legacy scenario.py)."""

from __future__ import annotations

from langchain_core.prompts import ChatPromptTemplate
from langchain_groq import ChatGroq

from ..config import GROQ_API_KEY, GROQ_MODEL
from ..schemas import TestSuiteOutput


def generate_test_scenarios(page_url: str, page_context: str) -> TestSuiteOutput:
    """Generate realistic personas and structured test cases via Groq."""
    if not GROQ_API_KEY:
        raise RuntimeError("GROQ_API_KEY is not configured in .env")

    llm = ChatGroq(
        model=GROQ_MODEL,
        temperature=0.2,
        max_tokens=4096,
        api_key=GROQ_API_KEY,
    )
    structured_llm = llm.with_structured_output(TestSuiteOutput)

    prompt = ChatPromptTemplate.from_messages(
        [
            (
                "system",
                """You are an expert QA Architect.
Given a URL and its interactive DOM elements:
1. Create 3 to 4 distinct personas (happy_path, edge_case, adversarial, accessibility).
2. Generate test cases mapped to those personas using only the allowed `category` and `action` values.
3. Reference exact `data-agent-id` values from `<page_context>` in every interactive step.
4. Write concrete, verifiable `expected_results`.""",
            ),
            (
                "human",
                "Target URL: {url}\n\n<page_context>\n{context}\n</page_context>",
            ),
        ]
    )

    chain = prompt | structured_llm
    return chain.invoke({"url": page_url, "context": page_context})
