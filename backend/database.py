"""SQLite persistence layer for AutoQA Agent."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from .config import DB_PATH


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    """Create database tables if they do not already exist and seed initial records."""
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS applications (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                url TEXT NOT NULL,
                environment TEXT NOT NULL,
                browser TEXT NOT NULL,
                viewport TEXT NOT NULL,
                authorized_domains TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Idle',
                last_scanned TEXT NOT NULL,
                pass_rate REAL NOT NULL DEFAULT 0.0,
                open_bugs INTEGER NOT NULL DEFAULT 0,
                total_scenarios INTEGER NOT NULL DEFAULT 0,
                description TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS agent_sessions (
                session_id TEXT PRIMARY KEY,
                application_id TEXT NOT NULL,
                target_url TEXT NOT NULL,
                status TEXT NOT NULL,
                current_stage_index INTEGER NOT NULL DEFAULT 0,
                progress INTEGER NOT NULL DEFAULT 0,
                started_at TEXT,
                completed_at TEXT,
                stages_json TEXT NOT NULL,
                logs_json TEXT NOT NULL,
                discovered_pages_json TEXT NOT NULL,
                interactive_elements_json TEXT NOT NULL,
                personas_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS scenarios (
                id TEXT PRIMARY KEY,
                application_id TEXT NOT NULL,
                application_name TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                persona TEXT NOT NULL,
                priority TEXT NOT NULL,
                status TEXT NOT NULL,
                steps_json TEXT NOT NULL,
                expected_result TEXT NOT NULL,
                estimated_duration_sec INTEGER NOT NULL DEFAULT 10,
                created_at TEXT NOT NULL,
                last_run_status TEXT
            );

            CREATE TABLE IF NOT EXISTS executions (
                id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                application_id TEXT NOT NULL,
                application_name TEXT NOT NULL,
                scenario_id TEXT NOT NULL,
                scenario_title TEXT NOT NULL,
                status TEXT NOT NULL,
                duration_sec REAL NOT NULL DEFAULT 0.0,
                executed_at TEXT NOT NULL,
                browser TEXT NOT NULL,
                viewport TEXT NOT NULL,
                environment TEXT NOT NULL,
                screenshot_url TEXT NOT NULL,
                logs_json TEXT NOT NULL,
                error_message TEXT,
                assertions_passed INTEGER NOT NULL DEFAULT 0,
                assertions_total INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS bugs (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                application_id TEXT NOT NULL,
                application_name TEXT NOT NULL,
                affected_page TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL,
                reproducibility TEXT NOT NULL,
                reproduction_steps_json TEXT NOT NULL,
                expected_behavior TEXT NOT NULL,
                actual_behavior TEXT NOT NULL,
                screenshot_url TEXT NOT NULL,
                after_screenshot_url TEXT,
                logs_json TEXT NOT NULL,
                first_detected_at TEXT NOT NULL,
                last_verified_at TEXT,
                scenario_id TEXT NOT NULL,
                retest_status TEXT NOT NULL,
                browser TEXT NOT NULL,
                viewport TEXT NOT NULL
            );
            """
        )

        # Seed a default application if DB is brand new so the UI works immediately
        count = conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0]
        if count == 0:
            now = utc_now()
            conn.execute(
                """
                INSERT INTO applications (
                    id, name, url, environment, browser, viewport, authorized_domains,
                    status, last_scanned, pass_rate, open_bugs, total_scenarios, description, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "app-python-org",
                    "Python.org Demo Target",
                    "https://www.python.org/",
                    "Staging",
                    "Chromium",
                    "Desktop",
                    json.dumps(["www.python.org", "python.org"]),
                    "Idle",
                    now,
                    0.0,
                    0,
                    0,
                    "Default sample target from the original scanner.py and aiunders.py scripts.",
                    now,
                ),
            )


def row_to_app(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "url": row["url"],
        "environment": row["environment"],
        "browser": row["browser"],
        "viewport": row["viewport"],
        "authorizedDomains": json.loads(row["authorized_domains"]),
        "status": row["status"],
        "lastScanned": row["last_scanned"],
        "passRate": row["pass_rate"],
        "openBugs": row["open_bugs"],
        "totalScenarios": row["total_scenarios"],
        "description": row["description"],
        "createdAt": row["created_at"],
    }


def row_to_scenario(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "applicationId": row["application_id"],
        "applicationName": row["application_name"],
        "title": row["title"],
        "description": row["description"],
        "category": row["category"],
        "persona": row["persona"],
        "priority": row["priority"],
        "status": row["status"],
        "steps": json.loads(row["steps_json"]),
        "expectedResult": row["expected_result"],
        "estimatedDurationSec": row["estimated_duration_sec"],
        "createdAt": row["created_at"],
        "lastRunStatus": row["last_run_status"],
    }


def row_to_execution(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "runId": row["run_id"],
        "applicationId": row["application_id"],
        "applicationName": row["application_name"],
        "scenarioId": row["scenario_id"],
        "scenarioTitle": row["scenario_title"],
        "status": row["status"],
        "durationSec": row["duration_sec"],
        "executedAt": row["executed_at"],
        "browser": row["browser"],
        "viewport": row["viewport"],
        "environment": row["environment"],
        "screenshotUrl": row["screenshot_url"],
        "logs": json.loads(row["logs_json"]),
        "errorMessage": row["error_message"],
        "assertionsPassed": row["assertions_passed"],
        "assertionsTotal": row["assertions_total"],
    }


def row_to_bug(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "applicationId": row["application_id"],
        "applicationName": row["application_name"],
        "affectedPage": row["affected_page"],
        "category": row["category"],
        "severity": row["severity"],
        "reproducibility": row["reproducibility"],
        "reproductionSteps": json.loads(row["reproduction_steps_json"]),
        "expectedBehavior": row["expected_behavior"],
        "actualBehavior": row["actual_behavior"],
        "screenshotUrl": row["screenshot_url"],
        "afterScreenshotUrl": row["after_screenshot_url"],
        "logs": json.loads(row["logs_json"]),
        "firstDetectedAt": row["first_detected_at"],
        "lastVerifiedAt": row["last_verified_at"],
        "scenarioId": row["scenario_id"],
        "retestStatus": row["retest_status"],
        "browser": row["browser"],
        "viewport": row["viewport"],
    }


def row_to_agent_session(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "sessionId": row["session_id"],
        "applicationId": row["application_id"],
        "targetUrl": row["target_url"],
        "status": row["status"],
        "currentStageIndex": row["current_stage_index"],
        "progress": row["progress"],
        "startedAt": row["started_at"],
        "completedAt": row["completed_at"],
        "stages": json.loads(row["stages_json"]),
        "logs": json.loads(row["logs_json"]),
        "discoveredPages": json.loads(row["discovered_pages_json"]),
        "interactiveElements": json.loads(row["interactive_elements_json"]),
        "personas": json.loads(row["personas_json"]),
    }
