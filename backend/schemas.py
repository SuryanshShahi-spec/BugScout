"""Unified Pydantic schemas for AutoQA Agent.

Merges and standardizes models previously scattered across:
- schemas.py
- aiunders.py
- scenario.py
- playwrig.py
- executio.py
- bugdetec.py
"""

from __future__ import annotations

import json
from typing import Any, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------------------
# AI Page Understanding (from aiunders.py)
# ---------------------------------------------------------------------------

class InteractiveElementInfo(BaseModel):
    element_id: int = Field(description="Numeric data-agent-id assigned to the element")
    tag: str = Field(description="HTML tag, e.g., input, button, a, select")
    action_type: str = Field(description="'click', 'fill_input', 'select', or 'navigate'")
    description: str = Field(description="Role and behavior of this element")


class InputFieldSpec(BaseModel):
    element_id: int = Field(description="Numeric ID of the input field")
    name_or_label: str = Field(description="Field name, placeholder, or aria-label")
    input_type: str = Field(description="e.g., text, email, password, search, select")
    is_required: bool = Field(description="Whether the field is required for submission")


class UserJourney(BaseModel):
    journey_name: str = Field(description="Name of the end-to-end flow, e.g., 'Site Search'")
    steps: List[str] = Field(description="Ordered steps referencing exact element IDs")


class QAPageAnalysis(BaseModel):
    page_purpose: str = Field(description="Overall purpose of the page")
    available_functionalities: List[str] = Field(description="Core features present on the page")
    interactive_elements: List[InteractiveElementInfo] = Field(description="Key interactive controls")
    possible_user_journeys: List[UserJourney] = Field(description="End-to-end test flows")
    required_input_fields: List[InputFieldSpec] = Field(description="Form inputs and constraints")
    potential_validation_scenarios: List[str] = Field(
        description="Boundary, format, and empty-input test cases"
    )
    potential_failure_conditions: List[str] = Field(
        description="Broken links, timeouts, unhandled errors, or UI edge cases"
    )


# ---------------------------------------------------------------------------
# Personas & Scenario Generation (from schemas.py + scenario.py)
# ---------------------------------------------------------------------------

class Persona(BaseModel):
    name: str = Field(description="Realistic name and role, e.g., 'Alex - First-Time Buyer'")
    goal: str = Field(description="What this user is trying to accomplish on the page")
    behavior_type: Literal["happy_path", "edge_case", "adversarial", "accessibility"]
    technical_proficiency: Literal["novice", "average", "power_user"]


class TestStep(BaseModel):
    step_number: int
    action: Literal[
        "navigate", "click", "fill", "select", "submit", "press_key", "wait", "assert_text"
    ]
    target_element_id: str = Field(description="Exact data-agent-id from context, or N/A")
    input_value: str = Field(default="", description="Text to enter, key name, or empty string")
    description: str = Field(description="Plain-English description of this step")


class TestCase(BaseModel):
    test_id: str = Field(description="Unique ID like TC-001")
    title: str
    persona_name: str = Field(description="Must match a generated Persona name")
    category: Literal[
        "functional", "validation", "negative", "security", "ui_state", "accessibility"
    ]
    preconditions: List[str] = Field(default_factory=list)
    steps: List[TestStep] = Field(default_factory=list)
    expected_results: List[str] = Field(
        default_factory=list, description="Observable UI or URL assertions"
    )

    @field_validator("steps", mode="before")
    @classmethod
    def decode_stringified_steps(cls, v: Any) -> Any:
        if isinstance(v, list):
            return [json.loads(item) if isinstance(item, str) else item for item in v]
        return v


class TestSuiteOutput(BaseModel):
    page_summary: str
    personas: List[Persona] = Field(default_factory=list)
    test_cases: List[TestCase] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Playwright Execution Evidence (from playwrig.py + executio.py)
# ---------------------------------------------------------------------------

class StepEvidence(BaseModel):
    step_number: int
    action: str
    target_id: Optional[str] = None
    value: Optional[str] = None
    status: Literal["passed", "failed"]
    error_message: Optional[str] = None
    screenshot_path: str
    url_after: str
    console_errors: List[str] = Field(default_factory=list)
    network_errors: List[str] = Field(default_factory=list)
    duration_ms: int


class ExecutionReport(BaseModel):
    test_id: str
    status: Literal["passed", "failed"]
    started_at: str
    finished_at: str
    trace_path: str
    steps: List[StepEvidence] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Bug Detection (from bugdetec.py + schemas.py)
# ---------------------------------------------------------------------------

class DetectedBug(BaseModel):
    title: str = Field(description="Short summary of the bug")
    description: str
    category: Literal["functional", "visual", "console_error", "network_error", "accessibility"]
    severity: Literal["low", "medium", "high", "critical"]
    expected_behavior: str
    actual_behavior: str
    evidence: str = Field(description="Specific DOM state, log message, or visual diff")
    reproduction_steps: List[str] = Field(default_factory=list)


class BugDetectionReport(BaseModel):
    test_case_id: str
    passed: bool
    confidence_score: float = Field(ge=0.0, le=1.0)
    bugs: List[DetectedBug] = Field(default_factory=list)
    summary: str


class BugReport(BaseModel):
    """Detailed multimodal bug report (merged from legacy schemas.py + bugrepor.py)."""

    bug_id: str = Field(description="Unique identifier like BUG-001")
    title: str = Field(description="Concise summary of the failure")
    severity: Literal["Critical", "High", "Medium", "Low"] = Field(
        description="Critical: crash/data loss/blocker; High: core flow broken; Medium: partial issue; Low: minor UI/cosmetic"
    )
    summary: str = Field(description="Brief overview of what went wrong")
    visual_observations: str = Field(
        description="What is visually broken, missing, or displayed in the attached screenshots"
    )
    reproduction_steps: List[str] = Field(
        description="Numbered, clear human-readable steps to reproduce the bug"
    )
    expected_result: str
    actual_result: str
    console_or_network_errors: List[str] = Field(default_factory=list)
    screenshot_paths: List[str] = Field(
        default_factory=list,
        description="Exact file paths to the screenshots provided in the prompt",
    )
    trace_path: Optional[str] = Field(
        default=None, description="Path to Playwright trace.zip if available"
    )


# ---------------------------------------------------------------------------
# REST API Request Models (aligned with React frontend)
# ---------------------------------------------------------------------------

class ApplicationCreate(BaseModel):
    name: str
    url: str
    environment: Literal["Development", "Staging", "Production"] = "Staging"
    browser: Literal["Chromium", "Firefox", "WebKit"] = "Chromium"
    viewport: Literal["Desktop", "Tablet", "Mobile"] = "Desktop"
    authorizedDomains: List[str] = Field(default_factory=list)
    description: Optional[str] = ""


class TargetCheckRequest(BaseModel):
    target_url: str


class AgentScanRequest(BaseModel):
    applicationId: str
    targetUrl: str


class GenerateScenariosRequest(BaseModel):
    applicationId: str
    count: int = 2


class ScenarioUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[Literal["Critical", "High", "Medium", "Low"]] = None
    status: Optional[Literal["Draft", "Approved", "Rejected", "Executed"]] = None
    expectedResult: Optional[str] = None


class StartExecutionRequest(BaseModel):
    applicationId: Optional[str] = None
    scenarioIds: Optional[List[str]] = None


class StopExecutionRequest(BaseModel):
    execution_id: Optional[str] = None
