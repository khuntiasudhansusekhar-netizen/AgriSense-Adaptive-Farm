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
  - Initialized local Git repo on `main`, set local `user.name` to `"Sudhansu Sekhar Khuntia"` (email kept unchanged), added remote `origin` (`https://github.com/khuntiasudhansusekhar-netizen/AgriSense-Adaptive-Farm.git`), and made the initial **local** commit. **Nothing pushed to GitHub.**

## Current
- Task 2.1 complete locally. Stopped before Task 2.2 per team rules.

## Next
- **Guide Task 2.2:** Docker Compose for PostgreSQL + PostGIS and Mosquitto (requires Docker Desktop installation first).
- Optionally push the initial local commit to `origin main` once explicitly approved.

## Decisions Recorded
- **`OQ-02` (Approved):** Launch MVP marketplace with produce, tools, and IoT items first; keep regulated seeds/fertilizers/pesticides gated (`REGULATED_INPUTS_ENABLED=false`).
- **`OQ-04` (Provisional defaults in `.env.example`):** `MIN_TANK_LEVEL_PCT=20`, `MAX_PUMP_DURATION_SEC=600`, `COMMAND_EXPIRY_SEC=60`, `DEVICE_OFFLINE_TIMEOUT_SEC=180`. **`PHYSICAL_PUMP_AUTOMATION_ENABLED=false`** and **`AUTO_IRRIGATION_ENABLED=false`** until hardware testing and safety validation pass.
- **`OQ-05` (Approved):** Use PostgreSQL + PostGIS from day 1.
- **`OQ-06` (Approved):** COD / test mode only in MVP; no Redis until justified.
- **`OQ-08` (Approved & Completed):** Standardized `AGENTS.md` and `docs/AGRISENSE_PROJECT_GUIDE.*` paths.
- **`OQ-09` (Approved):** Include `shadcn/ui` alongside Tailwind CSS when setting up React in Task 2.5.
- **GitHub Remote:** `https://github.com/khuntiasudhansusekhar-netizen/AgriSense-Adaptive-Farm.git` (local only; not pushed).

## Known Issues / Prerequisites Before Next Tasks
- **Docker not installed:** Required for **Task 2.2** (PostgreSQL + PostGIS & Mosquitto containers).
- **Python 3.12 not installed:** System has Python `3.14.6` on `PATH`, plus `3.13` (Anaconda) and `3.10` via `py`. Recommend installing Python 3.12 before **Task 2.3** for reliable wheel compatibility (e.g., PyTorch, OpenCV, `psycopg`).
- Remaining open items (non-blocking for Task 2.2): `OQ-01` (target crops/region), `OQ-03` (ESP32-CAM in `P2`), `OQ-07` (minimal admin in MVP vs. Stage 8.1), `OQ-10` (Mosquitto credential sync in prod), `OQ-11` (AI worker deployment mode).
