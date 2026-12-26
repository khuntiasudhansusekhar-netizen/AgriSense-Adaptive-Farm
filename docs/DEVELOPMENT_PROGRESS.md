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
  - Verified live Uvicorn (`GET /api/v1/health` HTTP `200`, `GET /docs` HTTP `200`, `GET /api/v1/openapi.json` HTTP `200`) and `pytest` (`9 passed, 1 non-blocking warning`) after final review fixes (`X-Request-ID` validation, `expose_headers=["X-Request-ID"]`, `jsonable_encoder` for 422 details). Verified `.gitignore` ignores `backend/.venv`, `backend/.pytest_cache`, `backend/app/__pycache__`, and `.env`. **Merged into `main` via PR #1 (`968acbd`).**
- **Guide Task 2.5 (Frontend Foundation — Branch `feature/2.5-frontend-foundation`):**
  - Synced local `main` via `--ff-only` to `968acbd` (PR #1 merge of Task 2.3 verified).
  - Created `feature/2.5-frontend-foundation` and scaffolded React `19.3.1` + TypeScript `5.9.3` + Vite `8.4.5` + Tailwind CSS `4.3.5` + `shadcn/ui` (new-york style, 5 primitives: `button`, `card`, `badge`, `alert`, `skeleton`) + React Router `7.18.8` + TanStack Query `5.108.9` + Axios `1.22.0` + Lucide React `1.94.0` (`0 vulnerabilities`, zero peer conflicts).
  - Implemented modular `frontend/src/` structure, mobile-first `AppShell` (hamburger drawer + desktop sidebar), live `BackendStatusCard` connected to `GET /api/v1/health` via `VITE_API_BASE_URL` (showing service/version/env/INR currency, simulator & safety flags, `X-Request-ID`, loading/offline/retry states), and 7 honest `"Planned – Not Yet Implemented"` placeholder routes (`/farmer`, `/smart-farm`, `/irrigation`, `/marketplace`, `/vendor`, `/buyer`, `/admin`) plus 404.
  - Verified: `npm run typecheck` (`exit 0`), `npm run test` (`6 passed (6)` in Vitest), `npm run build` (`vite build` succeeded in `465ms`), live Vite HTTP `200`, live FastAPI HTTP `200` with CORS header `Access-Control-Allow-Origin: http://127.0.0.1:5173` and `Access-Control-Expose-Headers: X-Request-ID`, `.gitignore` blocking `frontend/node_modules`, `frontend/dist`, and `frontend/.env`, and manual browser checks completed by developer. **Merged into `main` via PR #2 (`b727c18`).**
- **Guide Task 2.6 (GitHub Actions CI — Branch `feature/2.6-github-actions-ci`, committed locally `6286ced`):**
  - Synced local `main` via `--ff-only` to `b727c18` (PR #2 merge of Task 2.5 verified).
  - Created [.github/workflows/ci.yml](../.github/workflows/ci.yml) with two parallel `ubuntu-latest` jobs (`backend` on Python `3.14`, `frontend` on Node.js `22`), `push`/`pull_request` triggers for `main`, `permissions: contents: read`, concurrency cancellation, and pip/npm caching.
  - Verified Linux (`manylinux`/`x86_64`) and Windows `cp314` wheel availability for all pinned backend dependencies (`fastapi==0.168.3`, `uvicorn==0.58.0`, `pydantic==2.14.4`, `pydantic-core==2.50.5`, `pydantic-settings==2.16.4`, `pytest==9.2.0`, `httpx==0.29.0`).
  - Local validation passed: YAML syntax/structure check via `pyyaml`, backend `pip check` (`No broken requirements found.`), `pytest` (`9 passed, 1 non-blocking warning`), frontend clean `npm ci` (`added 149 packages, 0 vulnerabilities`), `npm run typecheck` (`exit 0`), `npm run test` (`6 passed (6)`), and `npm run build` (`487ms`).
  - **Merged into `main` via PR #3 (`0eaaedd`).**
- **Guide Task 2.4 (Database Foundation — Branch `feature/2.4-database-foundation`):**
  - Pivoted to local **PostgreSQL** (`postgresql-x64-19` running on Windows port `5432`; Docker/WSL2 postponed). PostGIS deferred per **Option A** (nullable `latitude`/`longitude` `NUMERIC(9,6)` mixin for MVP).
  - Installed Python `3.14`-compatible packages pinned in [requirements.txt](../backend/requirements.txt): `sqlalchemy==2.1.10`, `alembic==1.20.1`, `psycopg[binary]==3.3.10`.
  - Added [base.py](../backend/app/database/base.py) (`Base` w/ naming conventions, `UUIDPrimaryKeyMixin`, `TimestampMixin`, `GeoCoordinatesMixin`), [session.py](../backend/app/database/session.py) (lazy engine, `get_db()`, `check_db_connection()`), [models/__init__.py](../backend/app/models/__init__.py), [alembic.ini](../backend/alembic.ini), [env.py](../backend/alembic/env.py), [0001_baseline.py](../backend/alembic/versions/0001_baseline.py) (`pgcrypto`), and `database_url` (`SecretStr`) in [config.py](../backend/app/core/config.py).
  - Preserved `GET /api/v1/health` unchanged and added `GET /api/v1/health/db` (`200` connected / `503` unavailable, zero secrets leaked) in [health.py](../backend/app/api/v1/health.py). Confirmed both routes in `app.openapi()['paths']`.
  - Added 6 CI-safe DB unit tests in [test_database.py](../backend/tests/test_database.py).
  - Verified against live PostgreSQL (via gitignored root `.env`): `DB connected: True`, `alembic upgrade head` & `alembic current` → `0001_baseline (head)`, live `/api/v1/health` HTTP `200` (`physical_pump_automation_enabled: false`), live `/api/v1/health/db` HTTP `200` (`database: "connected"`), `pip check` (`No broken requirements found.`), `pytest -q` (`15 passed, 1 non-blocking warning`), and `git diff --check` clean. **Frontend untouched. Merged into `main` via PR #4 (`830525c`).**
- **Guide Task 3.1 (Users, Roles, and Profiles Tables — Branch `feature/3.1-users-roles-profiles`):**
  - Created SQLAlchemy ORM models in [users.py](../backend/app/models/users.py) and [auth.py](../backend/app/models/auth.py), registered in [models/__init__.py](../backend/app/models/__init__.py) (zero duplicate DB infrastructure; reused `Base`, `UUIDPrimaryKeyMixin`, `TimestampMixin`, and Option A `GeoCoordinatesMixin`).
  - Added 8 tables matching `DATABASE_DESIGN.md` Section 4.1: `users`, `roles`, `user_roles`, `refresh_tokens`, `farmer_profiles`, `vendor_profiles`, `buyer_profiles`, and `addresses` (with `CHECK`/`UNIQUE`/FK `CASCADE` & `RESTRICT` constraints, plus `passive_deletes="all"` fix on `Role.user_roles`).
  - Generated, manually inspected, and applied incremental Alembic migration [0002_auth_users](../backend/alembic/versions/0002_auth_users_create_users_roles_profiles_and_auth_.py) (parent `0001_baseline`, idempotently seeds `admin`, `buyer`, `farmer`, `vendor` roles). Verified `upgrade head` → `downgrade 0001_baseline` → `upgrade head` → `0002_auth_users (head)`.
  - Added [test_users_models.py](../backend/tests/test_users_models.py) (4 CI-safe metadata/migration tests + 5 live PostgreSQL tests using rolled-back transactions).
  - Verified: `pytest -q` (`24 passed, 2 non-blocking warnings`), `pip check` (`No broken requirements found.`), `users count: 0` (zero leaked test rows), `roles count: 4`, `/api/v1/health` HTTP `200` (`physical_pump_automation_enabled: false`), `/api/v1/health/db` HTTP `200` (`connected`), `git diff --check` clean, and `.env` ignored. **Frontend untouched. Merged into `main` via PR #5 (`7c7c271`).**
- **Guide Task 3.2 (Register API with Argon2id Password Hashing — Branch `feature/3.2-register-api`, committed locally):**
  - Installed `pwdlib[argon2]==0.4.2` and `email-validator==2.4.0` (Python `3.14` Windows & Linux wheels) pinned in [requirements.txt](../backend/requirements.txt).
  - Created [security.py](../backend/app/core/security.py) (`PasswordHash.recommended()` / Argon2id `hash_password` & `verify_password`) and modular auth package (`backend/app/modules/auth/`: [schemas.py](../backend/app/modules/auth/schemas.py), [service.py](../backend/app/modules/auth/service.py), [router.py](../backend/app/modules/auth/router.py)), mounted in [router.py](../backend/app/api/v1/router.py) as **`POST /api/v1/auth/register`** (`201 Created`).
  - Enforced: min `8` / max `128` password policy, `EmailStr` validation + lowercasing + whitespace-to-`None`, pre-length phone space/hyphen normalization, email-or-phone requirement, allowed self-register roles (`farmer`/`vendor`/`buyer`; `admin` rejected with HTTP `422` on both schema and service layers), atomic creation of user + roles + role profile(s) (`vendor_business_name` required for `vendor`, non-blank), `IntegrityError` constraint-specific mapping (`uq_users_email` / `uq_users_phone` → HTTP `409`; unexpected integrity errors re-raised after rollback), and recursive redaction of password/secret/token values in HTTP `422` validation error details in [main.py](../backend/app/main.py).
  - Added 27 tests in [test_auth_register.py](../backend/tests/test_auth_register.py) (22 CI-safe unit tests + 5 rolled-back live PostgreSQL integration tests, covering boundary lengths `7`/`8`/`128`/`129`, whitespace email/business name, formatted phone, oversized/integer password `422` redaction, unexpected `IntegrityError` re-raise, phone-only live signup, and zero-orphan duplicate verification).
  - Verified: `pip check` (`No broken requirements found.`), `pytest -q` (`51 passed, 2 non-blocking warnings in 2.67s`), `users count: 0`, `roles count: 4`, OpenAPI paths `['/api/v1/auth/register', '/api/v1/health', '/api/v1/health/db']`, `/api/v1/health` HTTP `200` (`physical_pump_automation_enabled: false`), `/api/v1/health/db` HTTP `200` (`connected`), `git diff --check` clean, and `.env` ignored. **No new migration, no frontend changes, not pushed or merged.**

## Current
- Task 3.2 committed locally on `feature/3.2-register-api` (pending push/PR review).

## Next
- Push `feature/3.2-register-api` and open a PR against `main` when approved.
- Next development task: **Guide Task 3.3** (Login, refresh token rotation, and logout API).

## Decisions Recorded
- **`OQ-02` (Approved):** Launch MVP marketplace with produce, tools, and IoT items first; keep regulated seeds/fertilizers/pesticides gated (`REGULATED_INPUTS_ENABLED=false`).
- **`OQ-04` (Provisional defaults in `.env.example`):** `MIN_TANK_LEVEL_PCT=20`, `MAX_PUMP_DURATION_SEC=600`, `COMMAND_EXPIRY_SEC=60`, `DEVICE_OFFLINE_TIMEOUT_SEC=180`. **`PHYSICAL_PUMP_AUTOMATION_ENABLED=false`** and **`AUTO_IRRIGATION_ENABLED=false`** until hardware testing and safety validation pass.
- **`OQ-05` (Updated — Option A Approved):** Use local **PostgreSQL** (`postgresql-x64-19` currently running) + `pgcrypto` + nullable `latitude`/`longitude` `NUMERIC(9,6)` for MVP; defer PostGIS until geographic map search (`P2`) or Docker/cloud.
- **Docker/WSL2 Postponed:** Prioritizing working application development against local PostgreSQL.
- **`OQ-06` (Approved):** COD / test mode only in MVP; no Redis until justified.
- **`OQ-08` (Approved & Completed):** Standardized `AGENTS.md` and `docs/AGRISENSE_PROJECT_GUIDE.*` paths.
- **`OQ-09` (Approved):** Include `shadcn/ui` alongside Tailwind CSS when setting up React in Task 2.5.
- **GitHub Remote:** `https://github.com/khuntiasudhansusekhar-netizen/AgriSense-Adaptive-Farm.git` (`main` at `7c7c271` with Tasks 2.3, 2.4, 2.5, 2.6, and 3.1 merged; `feature/3.2-register-api` committed locally, not pushed).

## Known Issues / Prerequisites Before Next Tasks
- **Docker installation postponed:** Required for **Task 2.2** (PostgreSQL + PostGIS & Mosquitto containers).
- **Python note (resolved for Task 2.3):** Actual installed Anaconda Python is `3.14.6` (Windows `py -0p` mislabels it as `3.13`). All checked backend and AI/ML packages publish Windows wheels for `3.14`.
- **Minor path alignment note:** `docs/API_DOCUMENTATION.md` mentions `GET /health` while Task 2.3 implements `GET /api/v1/health` as requested.
- **Test warning (non-blocking):** `starlette.testclient` logs a deprecation warning recommending `httpx2` instead of `httpx`.
- **Remaining open items (non-blocking for Task 2.6):** `OQ-01` (target crops/region), `OQ-03` (ESP32-CAM in `P2`), `OQ-07` (minimal admin in MVP vs. Stage 8.1), `OQ-10` (Mosquitto credential sync in prod), `OQ-11` (AI worker deployment mode).
