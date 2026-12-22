# Development Progress — AgriSense Adaptive Farm

> Updated after each completed task per [AGENTS.md](../AGENTS.md).

## Completed
- **Task 1.1 (Draft):** Created [SRS.md](SRS.md) (`AGRI-SRS-001`, v1.0 draft) covering all 14 required sections, requirement IDs, priorities (`P0`/`P1`/`P2`), dependency tags, assumptions, risks, open questions, and MVP acceptance criteria.
- **Master Task 2.1 / Guide Task 1.2 (Draft):** Created technical architecture suite:
  - [ARCHITECTURE.md](ARCHITECTURE.md) (`AGRI-ARCH-001`): ADRs, modular monolith diagram, 11-module layout, IoT/MQTT/safe irrigation flows, simulated-vs-real separation, security/deployment overview, and two-developer ownership matrix.
  - [DATABASE_DESIGN.md](DATABASE_DESIGN.md) (`AGRI-DB-001`): Full Mermaid ER diagram, roles/permissions, table specs, concurrency/idempotency rules, and incremental Alembic migration plan.
  - [API_DOCUMENTATION.md](API_DOCUMENTATION.md) (`AGRI-API-001`): `/api/v1` conventions, error envelope, request/response lifecycle, auth/ownership flow, endpoint groups for all 11 modules, and JSON examples.
- **Guide Task 2.1 (Repo Setup — Local):**
  - Renamed `AGENTS (1).md` → [AGENTS.md](../AGENTS.md); moved `AGRISENSE_PROJECT_GUIDE (1).md` → [AGRISENSE_PROJECT_GUIDE.md](AGRISENSE_PROJECT_GUIDE.md) and `AGRISENSE_PROJECT_GUIDE.pdf` → [AGRISENSE_PROJECT_GUIDE.pdf](AGRISENSE_PROJECT_GUIDE.pdf) (exact byte sizes preserved, no deletions).
  - Updated only outdated filename references in [SRS.md](SRS.md) and [ARCHITECTURE.md](ARCHITECTURE.md).
  - Created folder skeleton (`frontend/src`, `backend/app`, `backend/tests`, `iot/simulator`, `iot/esp32`, `iot/esp32_cam`, `ai/datasets`, `ai/training`, `ai/inference`, `infrastructure/docker`, `infrastructure/mqtt`, `infrastructure/nginx`, `.github/workflows`) tracked via `.gitkeep`.
  - Created [.gitignore](../.gitignore), [.env.example](../.env.example), and [README.md](../README.md).
  - Initialized local Git repo on `main`, set local `user.name` to `"Sudhansu Sekhar Khuntia"` (email kept unchanged), added remote `origin` (`https://github.com/khuntiasudhansusekhar-netizen/AgriSense-Adaptive-Farm.git`), made initial commit `1002474`, and user pushed `main` to GitHub.
- **Guide Task 2.3 (FastAPI Backend Foundation — Branch `feature/2.3-fastapi-foundation`):**
  - Verified Python `3.13` is **not** installed (`py -0p` mislabels Anaconda's Python `3.14.6` as `3.13`). Verified live PyPI Windows wheel availability for Python `3.14` across both current deps (`fastapi`, `uvicorn`, `pydantic`, `pydantic-settings`, `pytest`, `httpx`) and future deps (`sqlalchemy`, `psycopg`, `psycopg-binary`, `paho-mqtt`, `argon2-cffi`, `opencv-python`, `torch`).
  - Created `backend/.venv` using Python `3.14.6` and installed only Task 2.3 packages pinned in [requirements.txt](../backend/requirements.txt).
  - Implemented modular FastAPI foundation: [config.py](../backend/app/core/config.py), [health.py](../backend/app/api/v1/health.py) (`GET /api/v1/health`), [router.py](../backend/app/api/v1/router.py), [main.py](../backend/app/main.py) (CORS, `X-Request-ID`, standard error envelope, `dependency_overrides` fix for `create_app(settings)`), [pytest.ini](../backend/pytest.ini), and [test_health.py](../backend/tests/test_health.py).
  - Verified live Uvicorn (`GET /api/v1/health` HTTP `200`, `GET /docs` HTTP `200`, `GET /api/v1/openapi.json` HTTP `200`) and `pytest` (`9 passed, 1 non-blocking warning`) after final review fixes (`X-Request-ID` validation, `expose_headers=["X-Request-ID"]`, `jsonable_encoder` for 422 details). Verified `.gitignore` ignores `backend/.venv`, `backend/.pytest_cache`, `backend/app/__pycache__`, and `.env`. **Branch local; not pushed to GitHub.**

## Current
- Task 2.3 committed locally on branch `feature/2.3-fastapi-foundation`. Stopped before Task 2.4.

## Next
- Push `feature/2.3-fastapi-foundation` and merge to `main` via PR when approved.
- **Guide Task 2.4:** SQLAlchemy + Alembic database connection setup (and **Task 2.2** Docker Desktop + PostGIS/Mosquitto when un-postponed).

## Decisions Recorded
- **`OQ-02` (Approved):** Launch MVP marketplace with produce, tools, and IoT items first; keep regulated seeds/fertilizers/pesticides gated (`REGULATED_INPUTS_ENABLED=false`).
- **`OQ-04` (Provisional defaults in `.env.example`):** `MIN_TANK_LEVEL_PCT=20`, `MAX_PUMP_DURATION_SEC=600`, `COMMAND_EXPIRY_SEC=60`, `DEVICE_OFFLINE_TIMEOUT_SEC=180`. **`PHYSICAL_PUMP_AUTOMATION_ENABLED=false`** and **`AUTO_IRRIGATION_ENABLED=false`** until hardware testing and safety validation pass.
- **`OQ-05` (Approved):** Use PostgreSQL + PostGIS from day 1.
- **`OQ-06` (Approved):** COD / test mode only in MVP; no Redis until justified.
- **`OQ-08` (Approved & Completed):** Standardized `AGENTS.md` and `docs/AGRISENSE_PROJECT_GUIDE.*` paths.
- **`OQ-09` (Approved):** Include `shadcn/ui` alongside Tailwind CSS when setting up React in Task 2.5.
- **GitHub Remote:** `https://github.com/khuntiasudhansusekhar-netizen/AgriSense-Adaptive-Farm.git` (`main` pushed; `feature/2.3-fastapi-foundation` is local only, not pushed).

## Known Issues / Prerequisites Before Next Tasks
- **Docker installation postponed:** Required for **Task 2.2** (PostgreSQL + PostGIS & Mosquitto containers).
- **Python note (resolved for Task 2.3):** Actual installed Anaconda Python is `3.14.6` (Windows `py -0p` mislabels it as `3.13`). All checked backend and AI/ML packages publish Windows wheels for `3.14`.
- **Minor path alignment note:** `docs/API_DOCUMENTATION.md` mentions `GET /health` while Task 2.3 implements `GET /api/v1/health` as requested.
- **Test warning (non-blocking):** `starlette.testclient` logs a deprecation warning recommending `httpx2` instead of `httpx`.
- Remaining open items (non-blocking for Task 2.4): `OQ-01` (target crops/region), `OQ-03` (ESP32-CAM in `P2`), `OQ-07` (minimal admin in MVP vs. Stage 8.1), `OQ-10` (Mosquitto credential sync in prod), `OQ-11` (AI worker deployment mode).
