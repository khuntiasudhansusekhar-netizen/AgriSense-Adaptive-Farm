# System Architecture Design
## AgriSense Adaptive Farm

| Field | Value |
|---|---|
| **Document ID** | `AGRI-ARCH-001` |
| **Version** | `1.0` (Draft for Team Review) |
| **Date** | 19 December 2026 |
| **Task Reference** | Master Stage 2 / Task 2.1 *(maps to Guide Task 1.2)* |
| **Status** | Pending approval by D1 and D2 |
| **Companion Docs** | [SRS.md](SRS.md) (`AGRI-SRS-001`), [DATABASE_DESIGN.md](DATABASE_DESIGN.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md) |

> **Scope note:** This document defines the technical architecture **only**. It does not duplicate functional requirements from [SRS.md](SRS.md) and contains no application code.

---

## 1. Architectural Principles & Key Decisions (ADRs)

| ADR | Decision | Rationale (Why) | Revisit Trigger |
|---|---|---|---|
| **ADR-01** | **Modular Monolith** (single FastAPI deployable) | Two developers cannot absorb microservices operational overhead (distributed tracing, service mesh, separate deploys). Strict internal module boundaries give clarity today and allow clean extraction later. | Team grows beyond ~5 engineers or a single component (e.g., AI or MQTT ingestion) hits independent scaling limits. |
| **ADR-02** | **Single shared backend, DB & identity** | Farmers also buy inputs; crop records generate draft produce listings; a future mobile app reuses `/api/v1` unchanged. | Never merge frontend directly to DB/devices. |
| **ADR-03** | **PostgreSQL + PostGIS** | ACID transactions prevent inventory overselling; `NUMERIC(12,2)` ensures exact INR money math; PostGIS enables farm coordinates and future nearby-seller map search without adding a separate geo database. | Confirm hosting PostGIS support (`OQ-05`). |
| **ADR-04** | **MQTT (Mosquitto) for IoT** | Lightweight pub/sub suited for constrained ESP32 microcontrollers and intermittent rural Wi-Fi, with Last Will and Testament (LWT) for offline detection. | If device fleet outgrows single Mosquitto broker (cluster or managed broker). |
| **ADR-05** | **Simulator-first hardware boundary** | Hardware is not procured yet. A Python simulator uses the **exact same MQTT topics and JSON schemas** as future ESP32 firmware, strictly separated via `simulated: true` and distinct device credentials. | When physical ESP32 hardware arrives (Guide Task 6.9–6.10). |
| **ADR-06** | **No Redis in MVP** | Adding Redis prematurely adds another stateful container without a proven bottleneck. FastAPI + PostgreSQL + in-process MQTT worker suffice for MVP. | Measured latency/rate-limit/background-job pressure requiring Redis (with explicit team approval). |
| **ADR-07** | **Server-derived safety & money states** | Browser never dictates prices, totals, stock deductions, payment `PAID` status, or pump `ON` state. | Hard security & safety invariant (never relaxed). |
| **ADR-08** | **UI Kit: Tailwind CSS + `shadcn/ui` (Note)** | Task 2.1 introduces `shadcn/ui` alongside Tailwind CSS (copy-paste accessible Radix primitives, zero lock-in). Not in v1.0 guide — flagged as `OQ-09` for confirmation before Stage 3 package setup. | Confirm in review before installing dependencies. |

---

## 2. Overall System Architecture (Task A)

### 2.1 High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph Clients["Client Layer"]
        WEB["React + TypeScript + Vite<br/>Tailwind CSS (+ shadcn/ui*)"]
        MOB["Future Mobile App (P2+)"]
    end

    subgraph Edge["Edge / Reverse Proxy (Staging & Prod)"]
        NGX["Nginx (HTTPS / TLS Termination)"]
    end

    subgraph Backend["FastAPI Modular Monolith (Python 3.12)"]
        API["REST API Layer (/api/v1)<br/>Auth, Validation, Rate Limits"]
        SVC["Domain Modules & Services<br/>(11 Core Modules)"]
        SUB["MQTT Ingestion Worker<br/>(paho-mqtt client)"]
        JOB["Scheduled Checks (P1)<br/>Offline detection, Auto-irrigation"]
    end

    subgraph Data["Data Layer"]
        PG[("PostgreSQL + PostGIS<br/>(SQLAlchemy + Alembic)")]
        OBJ[("Media Storage<br/>Dev: Local Volume | Prod: S3-compatible")]
        RD[("Redis (Optional, Deferred)<br/>Cache / Jobs / Rate Limits")]
    end

    subgraph IoT["IoT & Field Layer"]
        MQ["Mosquitto MQTT Broker<br/>(Dev: Local | Prod: TLS + ACLs)"]
        SIM["Python Device Simulator<br/>(simulated: true) [MVP]"]
        ESP["ESP32 Sensors & Relay Pump<br/>(simulated: false) [HW]"]
        CAM["ESP32-CAM<br/>(Crop / Intrusion) [P2]"]
    end

    subgraph External["AI & External Services (P1/P2)"]
        AI["AI Inference Module<br/>(OpenCV + PyTorch)"]
        PAY["Payment Gateway<br/>(Signed Webhook) [P1]"]
        MSG["SMS / OTP / Email<br/>(Alerts & Reset) [P1/P2]"]
        WTH["Weather API [P2]"]
    end

    WEB -->|HTTPS JSON| NGX
    MOB -.->|HTTPS JSON| NGX
    NGX --> API
    API --> SVC
    SVC --> PG
    SVC --> OBJ
    SVC -.->|When justified| RD
    SUB <-->|MQTT / TLS| MQ
    SUB --> SVC
    JOB --> SVC
    JOB --> MQ
    SVC -->|Publish Commands| MQ
    MQ <-->|MQTT| SIM
    MQ <-->|MQTT / TLS| ESP
    CAM -.->|HTTPS Multipart Upload| NGX
    SVC --> AI
    AI --> OBJ
    SVC <-->|Checkout & Webhook| PAY
    SVC -->|Async alerts| MSG
    SVC -.->|Forecast| WTH
```

### 2.2 Component Responsibilities & Communication

| Layer | Component | Responsibility | Communicates With | Protocol |
|---|---|---|---|---|
| **Frontend** | React SPA (`frontend/`) | Role-based dashboards (Farmer, Vendor, Buyer, Admin), forms, charts, responsive mobile-first UI (INR `₹`). Never accesses DB or MQTT directly. | Nginx / FastAPI | HTTPS REST JSON |
| **Backend** | FastAPI App (`backend/`) | Authentication, authorization (role + ownership), Pydantic validation, business rules, transactions, MQTT publishing, AI orchestration. | PostgreSQL, Mosquitto, Storage, AI, External APIs | SQL (`psycopg`), MQTT, HTTP(S) |
| **Backend Worker** | MQTT Subscriber | Consumes `telemetry`, `ack`, and `status` topics; validates schema/ranges/device identity; persists readings and updates pump/device states. | Mosquitto, Domain Services, PostgreSQL | MQTT (local/TLS) |
| **Database** | PostgreSQL + PostGIS | Single source of truth for accounts, farms, IoT readings/commands, products, inventory, carts, orders, payments, reviews, notifications, audit logs. | Backend only | TCP / TLS (`psycopg`) |
| **IoT Broker** | Mosquitto | Routes telemetry, commands, acknowledgements, and LWT offline events between backend and field devices/simulator. | Backend, ESP32, Simulator | MQTT (1883 dev, 8883 TLS prod) |
| **IoT Devices** | Simulator (`[SIM]`) / ESP32 (`[HW]`) | Emits sensor readings, enforces local pump safety timers & duplicate suppression, replies with `ack` and `status`. | Mosquitto | MQTT |
| **AI Service** | OpenCV + PyTorch (`ai/` + backend adapter) | Crop pest/disease photo analysis (`P1`) and animal intrusion detection (`P2`). Starts as an in-process or isolated internal worker; returns class + confidence (`"Not sure"` when low). | Backend, Media Storage | Internal Python / HTTP |
| **External** | Payment, SMS/Email, Weather, Object Storage | Third-party integrations strictly behind adapter interfaces so providers can be swapped without touching domain logic. | Backend Services | HTTPS + signed webhooks |

---

## 3. Modular Backend Architecture (Task B)

### 3.1 Clean Layered Pattern (Inside Every Module)

```text
HTTP Request / MQTT Message
        │
        ▼
  api/v1/routers/   (or mqtt/handlers/)  ── Parse, validate (Pydantic), enforce auth/role
        │
        ▼
  services/                              ── Business rules, ownership checks, transactions, state machines
        │
        ▼
  repositories/                          ── Pure SQLAlchemy queries, locks (SELECT ... FOR UPDATE)
        │
        ▼
  models/  (PostgreSQL + PostGIS)        ── ORM entities & DB constraints
```

**Rule:** Routers never write SQL queries. Repositories never make HTTP/MQTT calls. Cross-module communication goes through the target module's **service interface** (never directly mutating another module's tables).

### 3.2 The 11 Domain Modules

| # | Module Name | Folder (`backend/app/modules/`) | Core Responsibilities | Primary Tables | Priority |
|---|---|---|---|---|---|
| **1** | **Authentication** | `auth/` | Register, login, Argon2 hashing, JWT access/refresh rotation, logout, OTP/reset (`P1`), token verification dependency. | `users`, `refresh_tokens` | `P0` |
| **2** | **User Management** | `users/` | Profile CRUD, role assignment (`user_roles`), Farmer/Vendor/Buyer profiles, account status, ownership helper utilities. | `roles`, `user_roles`, `farmer_profiles`, `vendor_profiles`, `buyer_profiles`, `addresses` | `P0` |
| **3** | **Farmer & Farm Management** | `farms/` | Farms, plots (PostGIS approx. location), crop catalog, crop records, harvest-to-market draft trigger (`P1`). | `farms`, `farm_plots`, `crops`, `crop_records` | `P0` / `P1` |
| **4** | **Marketplace** | `marketplace/` | Public browsing, categories, search/filter/sort, seller public view, licensing gate flag, verified-buyer reviews (`P1`), buyer–seller chat (`P1`). | `categories`, `reviews`, `conversations`, `messages` | `P0` / `P1` |
| **5** | **Product & Inventory** | `products/` | Product listing CRUD, photo upload/validation, agricultural units & `bag_weight_kg`, wholesale/MOQ (`P1`), transactional stock tracking & locks. | `products`, `product_images`, `inventory` | `P0` |
| **6** | **Cart & Order** | `orders/` | Persistent cart, atomic multi-seller checkout (1 sub-order per seller), strict order state machine, order history snapshots, COD/test mode (`P0`), payment webhook & refunds (`P1`). | `carts`, `cart_items`, `orders`, `order_items`, `order_status_history`, `payments`, `shipments` | `P0` / `P1` |
| **7** | **IoT Device Management** | `iot_devices/` | Device registration, credential issuance/rotation, binding to farm/plot, heartbeat & `ONLINE`/`OFFLINE`/`FAULT` status, simulated vs real device classification. | `iot_devices` | `P0` |
| **8** | **Sensor Monitoring** | `sensors/` | MQTT telemetry ingestion, schema & range validation, `simulated` flag preservation, latest & historical reading queries, alert threshold evaluation (`P1`). | `sensor_readings`, `irrigation_rules` | `P0` / `P1` |
| **9** | **Irrigation Control** | `irrigation/` | Safety checks (online, water level, expiry), idempotent `command_id`, publish pump commands, process `ack`, manual override & `EMERGENCY_STOP`, auto-irrigation loop (`P1`). | `device_commands`, `irrigation_rules` | `P0` / `P1` |
| **10** | **AI & Notification** | `ai_notifications/` | Crop photo preprocessing (OpenCV) + ML inference (`P1`), confidence + `"Not sure"` guard, ESP32-CAM intrusion (`P2`), in-app notifications & preferences (`P1`), future SMS/email adapter. | `ai_analyses`, `notifications` | `P1` / `P2` |
| **11** | **Admin** | `admin/` | Seller verification & licence review, product moderation, complaint/dispute handling, device health summary, platform reports, immutable `audit_logs` (mandatory reason for viewing private farm data). | `seller_verifications`, `disputes`, `audit_logs` | `P1` |

### 3.3 Allowed Module Dependency Direction (No Cycles)

```mermaid
flowchart LR
    AUTH["1. Auth"] --> USERS["2. Users"]
    USERS --> FARMS["3. Farms"]
    USERS --> MKT["4. Marketplace"]
    USERS --> PROD["5. Products & Inventory"]
    PROD --> MKT
    PROD --> ORD["6. Cart & Orders"]
    MKT --> ORD
    FARMS -->|"Draft listing (P1)"| PROD
    FARMS --> DEV["7. IoT Devices"]
    DEV --> SENS["8. Sensor Monitoring"]
    DEV --> IRR["9. Irrigation Control"]
    SENS -->|"Water level & moisture"| IRR
    SENS -->|"Alerts (P1)"| AINOT["10. AI & Notifications"]
    IRR -->|"Pump fault/stop (P1)"| AINOT
    FARMS -->|"Crop photo (P1)"| AINOT
    ORD -->|"Order updates (P1)"| AINOT
    ADM["11. Admin"] -.->|"Govern & audit"| USERS
    ADM -.-> PROD
    ADM -.-> ORD
    ADM -.-> DEV
```

### 3.4 Target Repository Folder Structure

```text
AgriSense-Adaptive-Farm/
├── AGENTS.md                       # Agent rules
├── README.md
├── docker-compose.yml              # Local dev: PostGIS + Mosquitto
├── .env.example                    # Documented env vars (never real secrets)
├── .github/workflows/              # CI: pytest, lint, frontend build
├── docs/
│   ├── SRS.md                      # Task 1.1 (Requirements)
│   ├── ARCHITECTURE.md             # This file (Task 2.1 / Guide 1.2)
│   ├── DATABASE_DESIGN.md          # Task 2.1 (Schema & ER)
│   ├── API_DOCUMENTATION.md        # Task 2.1 (REST & Auth contract)
│   └── DEVELOPMENT_PROGRESS.md     # Living progress log
├── frontend/
│   └── src/
│       ├── components/             # Shared UI & layout (+ ui/ if shadcn/ui approved)
│       ├── layouts/                # Role-based shells (Farmer, Vendor, Buyer, Admin)
│       ├── pages/                  # Route pages grouped by role + public
│       ├── routes/                 # React Router guards (role-protected)
│       ├── services/               # Axios client, API modules, TanStack Query hooks
│       ├── types/                  # Shared TS types matching OpenAPI schemas
│       └── lib/                    # Formatting (INR ₹, IST dates), Zod schemas
├── backend/
│   ├── alembic/                    # Versioned DB migrations
│   ├── app/
│   │   ├── main.py                 # FastAPI entrypoint, CORS, exception handlers
│   │   ├── core/                   # Settings, security (JWT/Argon2), logging, errors
│   │   ├── database/               # SQLAlchemy engine, session, Base
│   │   ├── modules/                # The 11 domain modules (each: router/service/repo/model/schema)
│   │   ├── mqtt/                   # Mosquitto client, subscriber lifecycle, topic parser
│   │   ├── integrations/           # Adapters: payment, sms/email, storage, weather
│   │   └── workers/                # Background loops (offline monitor, auto-irrigation P1)
│   └── tests/                      # Unit, API, concurrency, MQTT & safety tests
├── iot/
│   ├── simulator/                  # Python MQTT simulator (MVP, simulated: true)
│   ├── esp32/                      # C++/Arduino/PlatformIO firmware (post-purchase)
│   └── esp32_cam/                  # Camera capture firmware (P2)
├── ai/
│   ├── datasets/                   # Dataset source notes (no raw huge datasets in Git)
│   ├── training/                   # PyTorch training & real-field evaluation scripts
│   └── inference/                  # OpenCV preprocessing + model loader
└── infrastructure/
    ├── docker/                     # Dockerfiles (backend, frontend)
    ├── mqtt/                       # mosquitto.conf, ACL templates, password setup docs
    └── nginx/                      # Prod reverse proxy + TLS headers
```

---

## 4. IoT Architecture (Task E)

### 4.1 Device Registration & Authentication

1. **Registration:** Authenticated Farmer creates a device record via `POST /api/v1/iot/devices` bound to a specific owned `farm_id` and optional `plot_id`.
2. **Device Kind:** Each record declares `is_simulated` (`true` for Python simulator, `false` for physical ESP32 hardware) and `device_type` (`SENSOR_PUMP_NODE` or `CAMERA_NODE`).
3. **Unique Credentials:** Backend generates a unique `device_id` (e.g., `SIM-001` vs. `ESP32-001`) and a unique random device secret. Only the **hashed** secret is stored in PostgreSQL; the plaintext secret is shown **once** at registration for provisioning.
4. **Mosquitto Authentication & ACLs:**
   - **Local dev:** Docker Compose Mosquitto bound to `127.0.0.1` only, password file enforced (`allow_anonymous false`).
   - **Staging & production:** TLS on port `8883` + per-device credentials + topic ACLs restricting each device strictly to:
     - Publish: `agrisense/farms/{farm_id}/devices/{device_id}/telemetry`, `.../ack`, `.../status`
     - Subscribe: `agrisense/farms/{farm_id}/devices/{device_id}/commands`
   - Unknown or unregistered `device_id` messages arriving at the backend subscriber are rejected and logged.

### 4.2 MQTT Topic Contract & QoS

| Topic Pattern | Direction | QoS | Retained? | Purpose |
|---|---|---|---|---|
| `agrisense/farms/{farm_id}/devices/{device_id}/telemetry` | Device → Server | `1` | No | Periodic sensor JSON readings (soil, temp, humidity, tank water level) |
| `agrisense/farms/{farm_id}/devices/{device_id}/commands` | Server → Device | `1` | **No** (critical!) | Pump `ON`/`OFF`/`EMERGENCY_STOP` command with expiry & max duration |
| `agrisense/farms/{farm_id}/devices/{device_id}/ack` | Device → Server | `1` | No | Command receipt & real relay state confirmation |
| `agrisense/farms/{farm_id}/devices/{device_id}/status` | Device → Server | `1` | Yes (incl. LWT) | Online/offline heartbeat (`ONLINE` / `OFFLINE` via MQTT Last Will) |

> **Why commands are NEVER retained:** A retained `ON` command would immediately trigger the pump when a device reconnects hours later after a power cut.

### 4.3 Sensor Telemetry Data Flow

```mermaid
sequenceDiagram
    participant Dev as ESP32 / Python Simulator
    participant MQ as Mosquitto Broker
    participant Sub as Backend MQTT Worker
    participant DB as PostgreSQL
    participant UI as Farmer React Dashboard

    Dev->>MQ: PUBLISH .../telemetry (JSON + simulated flag)
    MQ->>Sub: Deliver message (QoS 1)
    Sub->>Sub: Check device exists, active, topic matches device_id
    Sub->>Sub: Validate Pydantic schema & physical ranges (0-100%, etc.)
    alt Invalid payload or unknown device
        Sub->>Sub: Reject, increment metric, log warning
    else Valid payload
        Sub->>Sub: Enforce simulated = device.is_simulated (no spoofing)
        Sub->>DB: INSERT sensor_readings + UPDATE iot_devices.last_seen_at / ONLINE
    end
    UI->>Sub: GET /api/v1/iot/readings/latest (TanStack Query poll)
    Sub-->>UI: Readings JSON (with simulated badge flag)
```

### 4.4 Safe Irrigation Command & Ack Flow

```mermaid
sequenceDiagram
    participant Farmer as Farmer UI
    participant API as FastAPI (Irrigation Service)
    participant DB as PostgreSQL
    participant MQ as Mosquitto Broker
    participant Dev as ESP32 / Simulator

    Farmer->>API: POST /api/v1/iot/commands (device_id, ON, duration)
    API->>DB: Verify ownership, device ONLINE, water_level >= min_safe & fresh
    alt Safety check fails (low/stale tank or offline)
        API-->>Farmer: 409 Conflict (reason: LOW_WATER / STALE_READING / DEVICE_OFFLINE)
    else Safety check passes
        API->>DB: INSERT device_commands (UUID command_id, expires_at, status=REQUESTED)
        API->>MQ: PUBLISH .../commands (QoS 1, retain=false)
        API-->>Farmer: 202 Accepted (status=REQUESTED — UI does NOT show ON!)
        MQ->>Dev: Deliver command
        Dev->>Dev: Check not expired, not duplicate command_id, local water sensor OK
        Dev->>Dev: Start hardware fail-safe timer (max_duration_seconds) & turn relay ON
        Dev->>MQ: PUBLISH .../ack (command_id, status=RUNNING, relay_state=ON)
        MQ->>API: Subscriber processes ack
        API->>DB: UPDATE device_commands (status=RUNNING, acked_at)
        Farmer->>API: Poll command/device status
        API-->>Farmer: status=RUNNING (NOW UI displays ON)
        Note over Dev: On timer expiry (even if Wi-Fi drops), ESP32 forces relay OFF
        Dev->>MQ: PUBLISH .../ack (command_id, status=COMPLETED, relay_state=OFF)
    end
```

### 4.5 Strict Separation: Simulated vs. Real Devices

| Dimension | Simulated Device (`[SIM]`) | Real Hardware (`[HW]`) |
|---|---|---|
| **ID prefix convention** | `SIM-*` (e.g., `SIM-001`) | `ESP32-*` / `CAM-*` |
| **DB flag (`iot_devices.is_simulated`)** | `true` | `false` |
| **Telemetry flag (`sensor_readings.simulated`)** | Backend forces `true` from device record | Backend sets `false` from device record |
| **UI display** | Prominent amber **`SIMULATED DATA`** badge | Green **`LIVE HARDWARE`** badge |
| **Analytics & reports** | Excluded or explicitly segregated by default | Included in real farm reports |
| **Fail-safe proof** | Software-verified via simulator scenarios | Must pass physical Wi-Fi-cut & dry-tank bench tests (`Task 6.10`) |

### 4.6 ESP32-CAM & AI Flow (`P2`)
- Separate camera node uploads JPEG snapshots over HTTPS (`POST /api/v1/ai/camera-capture`) with device credentials (large binary images are **not** pushed through MQTT).
- Backend validates file size/MIME type, stores image via storage adapter, triggers OpenCV/PyTorch inference asynchronously, records result + confidence score in `ai_analyses`, and creates a farmer notification on potential pest or animal intrusion (with false-alarm feedback button).

---

## 5. Security, Privacy & Deployment Architecture

### 5.1 Security Controls
- **Auth & Access:** Argon2 password hashing (`pwdlib[argon2]`), short-lived JWT access tokens + rotated refresh tokens, default-deny role + ownership checks on every protected route.
- **Data Privacy (DPDP Act):** Exact farm GPS coordinates (`farm_plots`/`farms`) and user phone numbers are **never** returned in public marketplace endpoints; public responses expose district/state or approximate distance only (`P2`). Admin access to private farm telemetry requires a logged `reason` in `audit_logs`.
- **Upload Safety:** Allow-listed image MIME types (`image/jpeg`, `image/png`, `image/webp`), size limits, UUID filenames, stored outside executable web root.
- **Commerce Integrity:** Server recomputes all INR totals (`Decimal`), row-locked stock updates, webhook HMAC signature verification before marking `PAID`.

### 5.2 Environments (Local Dev vs. Staging vs. Production)

| Aspect | Local Dev (Windows 11) | Staging / Production (Cloud, Stage 13) |
|---|---|---|
| **Orchestration** | `docker compose up -d` (PostGIS + Mosquitto) + local FastAPI/Vite | Docker Compose or managed containers behind Nginx TLS |
| **Database** | PostGIS container, local volume | Managed PostgreSQL + PostGIS (or container), automated daily backups + tested restore |
| **MQTT** | `127.0.0.1:1883`, auth enabled, no TLS locally | TLS port `8883`, strict per-device ACLs & certs |
| **Media Storage** | Local disk adapter (`./uploads`, gitignored) | S3-compatible object storage adapter |
| **Secrets** | Local `.env` (gitignored), `.env.example` committed | Cloud secrets manager / injected env vars |

---

## 6. Two-Developer Team Architecture (Task F)

### 6.1 Ownership Matrix

| Area | Developer 1 (D1) — Platform & Market | Developer 2 (D2) — Farm, IoT & AI | Shared (Both Approve) |
|---|---|---|---|
| **Backend Modules** | `auth`, `users`, `marketplace`, `products`, `orders`, `admin` | `farms`, `iot_devices`, `sensors`, `irrigation`, `ai_notifications` *(AI + alerts)* | `core/`, `database/`, Alembic baseline, `notifications` contract |
| **Frontend** | Shared layout/UI kit, auth pages, Farmer/Vendor/Buyer/Admin dashboards, catalogue, cart, checkout, orders | Sensor charts, live readings, irrigation control panel, AI crop check UI, device management screens | Routing shell, design tokens, mobile (~360 px) review |
| **Non-Web** | GitHub Actions CI, API tests, payment webhook tests | Mosquitto config, Python simulator, ESP32/ESP32-CAM firmware, OpenCV/PyTorch | Docker Compose, security audit, E2E 5-journey tests, backups |
| **Docs Owned** | `API_DOCUMENTATION.md` (market/auth), release notes | `ARCHITECTURE.md` (IoT/AI), firmware & dataset notes | `SRS.md`, `DATABASE_DESIGN.md`, `DEVELOPMENT_PROGRESS.md` |

### 6.2 Integration Rules & Conflict Prevention
1. **Contract-first:** Freeze request/response Pydantic schemas and MQTT payloads before D1 and D2 build opposite sides.
2. **One Alembic head:** Coordinate before generating migrations so branches do not create conflicting heads; rebase on `main` before merging.
3. **Branching & PRs:** Branch `feature/<task-id>-<short-name>` → PR reviewed by the **other** developer → CI green → merge to `main`. Never push directly to `main`.
4. **Module boundaries:** D1 consumes Farm data only via `farms` service (e.g., harvest draft listing); D2 triggers notifications via `ai_notifications` service.

### 6.3 Integration Checkpoints
- **CP1 (End of Stage 3 / Guide 2.6):** Both laptops run `docker compose up`, `/health`, empty migration, and React shell; CI passes.
- **CP2 (End of Stage 5 / Guide 3.5):** Auth + multi-role + ownership guards merged; both dashboards use the same JWT dependencies.
- **CP3 (End of Stage 8–9 / MVP):** All 5 end-to-end journeys verified together (Farmer + Farm + Vendor + Buyer Order + Simulator Telemetry + Safe Pump).

---

## 7. Unresolved Architectural Decisions & Risks

Cross-referenced to [SRS.md](SRS.md#124-open-questions--decisions-needed-before-coding):

- **Carried from SRS:** `OQ-01` (target crop/region), `OQ-02` (launch regulated fertilizers/seeds gated vs. deferred), `OQ-03` (ESP32-CAM strictly `P2`), `OQ-04` (exact pump safety defaults: min tank %, max duration, expiry, offline timeout), `OQ-05` (confirm PostGIS day 1), `OQ-06` (COD-only MVP & future providers), `OQ-07` (minimal admin in MVP vs. Stage 11/8.1), `OQ-08` (standardized `AGENTS.md` and `docs/AGRISENSE_PROJECT_GUIDE.md` paths — completed in Task 2.1).
- **New Architecture Questions:**
  - **`OQ-09` (`shadcn/ui` confirmation):** Approve adding `shadcn/ui` (Radix UI primitives + Tailwind) when setting up the frontend in Stage 3?
  - **`OQ-10` (Mosquitto credential sync):** In MVP, manually provision simulator/dev passwords via Mosquitto `passwd` file; in staging/prod, decide between `mosquitto-go-auth` (DB-backed) vs. scripted dynamic security plugin for automatic device registration.
  - **`OQ-11` (AI execution mode):** Run PyTorch inference inside FastAPI (CPU, simplest for MVP/P1) or as a separate lightweight container (`ai-service`) to avoid bloating the main API image?
  - **`OQ-12` (Workspace reality check):** Confirm Stage 3 (repo init, Docker, FastAPI/React scaffolding) has **not** been executed yet—current workspace contains planning docs only.
