# AutoQA Agent — Autonomous AI Software Testing Platform

A unified, full-stack autonomous software testing platform combining a **FastAPI + SQLite + Playwright + Groq LLM** backend with a **React 19 + TypeScript + Vite + Tailwind CSS** dashboard.

## Project Structure

```text
autonomo/
├── backend/
│   ├── main.py              # FastAPI REST API server (/api/* + /evidence)
│   ├── config.py            # Environment & runtime configuration
│   ├── database.py          # SQLite persistence layer
│   ├── schemas.py           # Unified Pydantic data models
│   ├── pipeline.py          # Merged 8-stage autonomous QA orchestrator
│   ├── services/
│   │   ├── target_guard.py  # Authorized domain validation
│   │   ├── scanner.py       # Playwright + BeautifulSoup page scanner
│   │   ├── ai_analyzer.py   # DOM extraction & Groq QAPageAnalysis
│   │   ├── scenario_gen.py  # Groq persona & test scenario generator
│   │   ├── executor.py      # Playwright test execution + tracing
│   │   └── bug_detector.py  # Groq bug classifier with rule-based fallback
│   └── data/                # Local SQLite database (autoqa.db)
├── frontend/                # React 19 + TypeScript + Vite dashboard
├── evidence/                # Captured screenshots & Playwright traces
├── artifacts/               # Archived scan output files
├── legacy/                  # Original standalone Python scripts (archived)
├── run.py                   # Single unified entrypoint (server or CLI mode)
├── requirements.txt         # Python dependencies
└── .env.example             # Environment variable template
```

## Quick Start

### 1. Backend Setup

```powershell
# Activate virtual environment
.\.venv\Scripts\Activate.ps1

# Install backend dependencies (includes uvicorn)
pip install -r requirements.txt

# Install Playwright browsers (if not already installed)
playwright install chromium

# Start the unified FastAPI backend
python run.py --mode server
```

Or run the merged 8-stage QA pipeline directly from the command line:

```powershell
python run.py --mode cli --url https://www.python.org/
```

### 2. Frontend Setup

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:5173`. Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`. When the backend is offline, the dashboard cleanly switches to **Demo Mode**.

## Key Bugs Fixed While Merging

- **`target_guard.py` (was `applicat.py`)**: Fixed hostname comparison (was comparing `host` against `"https://example.com"` instead of the hostname).
- **`scanner.py`**: Fixed `form.find_all(["input", "textarea", "select"])` and actually appended parsed forms into `results["forms"]`.
- **`executor.py` (merged `playwrig.py` + `executio.py`)**: Deduplicated `StepEvidence`/`ExecutionReport` schemas, added automatic `data-agent-id` tagging before step execution, and added Chromium/Firefox/WebKit + viewport support.
- **`bug_detector.py` (was `bugdetec.py`)**: Completed the LLM-powered `BugDetectionReport` analyzer with a deterministic fallback when `GROQ_API_KEY` is unavailable.
