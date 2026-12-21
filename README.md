# AgriSense Adaptive Farm

One integrated, modular-monolith platform combining:

1. **Smart Farm Management (IoT + AI):** Soil moisture, temperature, humidity, and water-tank level monitoring; fail-safe irrigation pump control; crop records; and AI-assisted pest/disease checks (plus future ESP32-CAM & animal intrusion alerts).
2. **e-AgriMarket (Online Marketplace):** Direct farmer produce listings, vendor tools/equipment/IoT supplies, buyer search/cart/orders in INR (`₹`), transactional inventory control, and admin governance.

> **Current status:** Stage 3 / Guide **Task 2.1** (repository structure & local Git setup) complete. No application code, database migrations, or physical IoT hardware yet. All early IoT work uses a clearly labelled Python simulator (`simulated: true`). **Physical pump automation is disabled** until hardware testing and safety validation are completed.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, `shadcn/ui` *(approved via `OQ-09`)*, TanStack Query, React Router, Axios, React Hook Form + Zod, Recharts
- **Backend:** Python, FastAPI, SQLAlchemy 2.x, Alembic, Pydantic, PyJWT, `pwdlib[argon2]`, `paho-mqtt`
- **Database:** PostgreSQL + PostGIS *(approved via `OQ-05`)*
- **IoT:** MQTT (Mosquitto), Python simulator (`[SIM]`), ESP32 / ESP32-CAM (`[HW]`, later)
- **AI (`P1`/`P2`):** Python, OpenCV, PyTorch
- **Tooling:** Docker Compose, Git/GitHub, GitHub Actions, `pytest`

*(Redis is intentionally deferred until a measured bottleneck justifies adding it — `OQ-06`.)*

## Repository Structure

```text
AgriSense-Adaptive-Farm/
├── AGENTS.md                 # Agent rules & safety guardrails
├── README.md
├── .env.example              # Environment variable template (no real secrets)
├── .gitignore
├── .github/workflows/        # CI workflows (Task 2.6)
├── docs/                     # Complete project planning & architecture docs
├── frontend/src/             # React web app (Task 2.5+)
├── backend/                  # FastAPI modular monolith (Task 2.3+)
│   ├── app/
│   └── tests/
├── iot/                      # simulator/, esp32/, esp32_cam/
├── ai/                       # datasets/, training/, inference/
└── infrastructure/           # docker/, mqtt/, nginx/
```

## Documentation

- [AGENTS.md](AGENTS.md) — Operating rules, safety invariants, and Git workflow
- [docs/AGRISENSE_PROJECT_GUIDE.md](docs/AGRISENSE_PROJECT_GUIDE.md) — Full 20-section beginner-friendly project guide (also available as [PDF](docs/AGRISENSE_PROJECT_GUIDE.pdf))
- [docs/SRS.md](docs/SRS.md) — Software Requirements Specification (`AGRI-SRS-001`)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System, module, IoT & team architecture (`AGRI-ARCH-001`)
- [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) — ER diagram, schema specs & Alembic plan (`AGRI-DB-001`)
- [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) — REST `/api/v1` contract & auth flow (`AGRI-API-001`)
- [docs/DEVELOPMENT_PROGRESS.md](docs/DEVELOPMENT_PROGRESS.md) — Living task & decision log

## Approved Defaults (Stage 1–2 Decisions)

- **`OQ-02`:** Launch MVP marketplace with produce, tools, and IoT items first; keep regulated seeds/fertilizers/pesticides gated behind licence verification.
- **`OQ-04` (Provisional):** `MIN_TANK_LEVEL_PCT=20`, `MAX_PUMP_DURATION_SEC=600`, `COMMAND_EXPIRY_SEC=60`, `DEVICE_OFFLINE_TIMEOUT_SEC=180`. Physical pump automation stays **disabled** (`PHYSICAL_PUMP_AUTOMATION_ENABLED=false`) until hardware safety tests pass.
- **`OQ-05`:** PostgreSQL + PostGIS from day 1.
- **`OQ-06`:** COD / test mode only in MVP; no Redis until justified.
- **`OQ-08`:** Standardized `AGENTS.md` and `docs/AGRISENSE_PROJECT_GUIDE.*` paths.
- **`OQ-09`:** `shadcn/ui` approved alongside Tailwind CSS for frontend setup.

## Repository & Git Workflow

- Remote: `https://github.com/khuntiasudhansusekhar-netizen/AgriSense-Adaptive-Farm.git`
- Branches: `feature/<task-id>-<short-name>` → Pull Request reviewed by the other developer → `main`.
- Never commit `.env`, secrets, real device passwords, or raw payment credentials.
- Never push directly to `main` without explicit approval.

## Next Setup Steps

Docker Desktop and Python 3.12 are required before running upcoming local backend/infrastructure tasks (`Task 2.2` Docker Compose for PostGIS + Mosquitto, `Task 2.3` FastAPI app).
