"""Unified entrypoint for the merged AutoQA Agent platform.

Usage:
    python run.py --mode server            # Start FastAPI backend API server (default)
    python run.py --mode cli --url <URL>   # Run the full 8-stage QA pipeline via CLI
"""

from __future__ import annotations

import argparse
import json
import sys

from backend.config import API_HOST, API_PORT
from backend.database import init_db
from backend.pipeline import run_autonomous_pipeline
from backend.services.target_guard import is_url_authorized


def main() -> int:
    parser = argparse.ArgumentParser(description="AutoQA Agent — Autonomous Testing Platform")
    parser.add_argument(
        "--mode",
        choices=["server", "cli"],
        default="server",
        help="Run as FastAPI backend server or one-shot CLI pipeline",
    )
    parser.add_argument(
        "--url",
        default="https://www.python.org/",
        help="Target URL when running in --mode cli",
    )
    parser.add_argument(
        "--no-execute",
        action="store_true",
        help="Skip Playwright execution stage in CLI mode",
    )
    args = parser.parse_args()

    init_db()

    if args.mode == "cli":
        allowed, info = is_url_authorized(args.url)
        if not allowed:
            print(f"[ERROR] Target blocked: {info}", file=sys.stderr)
            return 1
        print(f"Starting merged AutoQA pipeline for: {args.url}")
        result = run_autonomous_pipeline(
            application_id="cli-run",
            application_name=args.url,
            target_url=args.url,
            execute_tests=not args.no_execute,
        )
        print(json.dumps(result, indent=2))
        return 0 if result["status"] == "completed" else 1

    try:
        import uvicorn
    except ImportError:
        print(
            "[ERROR] 'uvicorn' is not installed in this Python environment.\n"
            "Install it with:\n"
            "    pip install uvicorn[standard]\n"
            "Or run the CLI pipeline directly:\n"
            "    python run.py --mode cli --url https://www.python.org/",
            file=sys.stderr,
        )
        return 1

    print(f"Starting AutoQA Agent API at http://{API_HOST}:{API_PORT}")
    uvicorn.run("backend.main:app", host=API_HOST, port=API_PORT, reload=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
