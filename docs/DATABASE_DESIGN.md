# Database Design Specification
## AgriSense Adaptive Farm

| Field | Value |
|---|---|
| **Document ID** | `AGRI-DB-001` |
| **Version** | `1.0` (Draft for Team Review) |
| **Date** | 19 December 2026 |
| **Task Reference** | Master Stage 2 / Task 2.1 (Task C) *(Database implemented incrementally in Stage 4+)* |
| **Engine** | PostgreSQL 16 + PostGIS (`OQ-05` to confirm) |
| **ORM / Migrations** | SQLAlchemy 2.x + Alembic (`psycopg` v3) |
| **Companion Docs** | [SRS.md](SRS.md), [ARCHITECTURE.md](ARCHITECTURE.md), [API_DOCUMENTATION.md](API_DOCUMENTATION.md) |

---

## 1. Global Schema Conventions

1. **Primary Keys:** `UUID` (`gen_random_uuid()` / Python `uuid4`) on all domain tables to avoid guessable integer IDs in public URLs. Lookup tables (`roles`) use `SMALLSERIAL` or `UUID` with unique `name`.
2. **Timestamps:** All timestamps use **`TIMESTAMPTZ`** stored in **UTC**. Frontend converts to IST (`Asia/Kolkata`) for display. Standard columns: `created_at NOT NULL DEFAULT now()`, `updated_at NOT NULL DEFAULT now()`.
3. **Money & Precision:** **Never** use `FLOAT` or `DOUBLE PRECISION`. Store all INR monetary amounts as **`NUMERIC(12,2)`** alongside `currency CHAR(3) NOT NULL DEFAULT 'INR'`. Store quantities as `NUMERIC(12,3)` where fractional units (e.g., `12.500 kg`) are valid, or `INTEGER` for discrete counts (`piece`, `bag`).
4. **Geospatial Data:** Use PostGIS `GEOGRAPHY(Point, 4326)` for approximate farm and seller locations (never returned publicly at exact precision — DPDP Act).
5. **Soft Deactivation vs. Hard Delete:** Financial, order, telemetry, command, and audit records are **never hard-deleted** by normal user flows. Use status flags (`is_active`, `archived_at`, `status`).
6. **Incremental Creation:** Tables are created **only when their owning module starts** (never all in one giant initial migration).

---

## 2. Complete Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : grants
    USERS ||--o{ REFRESH_TOKENS : holds
    USERS ||--o| FARMER_PROFILES : extends
    USERS ||--o| VENDOR_PROFILES : extends
    USERS ||--o| BUYER_PROFILES : extends
    USERS ||--o{ ADDRESSES : saves
    VENDOR_PROFILES ||--o{ SELLER_VERIFICATIONS : submits

    USERS ||--o{ FARMS : owns
    FARMS ||--o{ FARM_PLOTS : contains
    CROPS ||--o{ CROP_RECORDS : classifies
    FARM_PLOTS ||--o{ CROP_RECORDS : grows
    CROP_RECORDS ||--o| PRODUCTS : drafts_into

    FARMS ||--o{ IOT_DEVICES : contains
    FARM_PLOTS ||--o{ IOT_DEVICES : monitors
    IOT_DEVICES ||--o{ SENSOR_READINGS : emits
    IOT_DEVICES ||--o{ DEVICE_COMMANDS : receives
    IOT_DEVICES ||--o| IRRIGATION_RULES : configured_by
    IOT_DEVICES ||--o{ AI_ANALYSES : captures
    CROP_RECORDS ||--o{ AI_ANALYSES : diagnosed_for

    CATEGORIES ||--o{ PRODUCTS : classifies
    USERS ||--o{ PRODUCTS : sells
    PRODUCTS ||--o{ PRODUCT_IMAGES : displays
    PRODUCTS ||--|| INVENTORY : tracks

    USERS ||--o| CARTS : owns
    CARTS ||--o{ CART_ITEMS : contains
    PRODUCTS ||--o{ CART_ITEMS : referenced_in

    USERS ||--o{ ORDERS : buys
    USERS ||--o{ ORDERS : sells
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ ORDER_STATUS_HISTORY : logs
    ORDERS ||--o{ PAYMENTS : paid_by
    ORDERS ||--o| SHIPMENTS : fulfilled_via
    ORDERS ||--o{ DISPUTES : raises
    ORDER_ITEMS ||--o| REVIEWS : verified_by

    CONVERSATIONS ||--o{ MESSAGES : contains
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : acts_in
```

---

## 3. Roles & Permissions Model

One user account (`users`) can hold **multiple roles** via `user_roles` (e.g., Farmer + Buyer). Permissions are enforced in FastAPI service dependencies using **Role + Ownership**.

| Role (`roles.name`) | Status | Allowed Scope | Strictly Denied |
|---|---|---|---|
| `farmer` | `P0` | Own farms, plots, devices, telemetry, pump commands, crop records, produce listings, sales orders; own cart/purchases if also `buyer` | Other farmers' farms/devices/orders; vendor admin tools; platform moderation |
| `vendor` | `P0` | Own vendor profile, own product listings & inventory, own sales orders, licence docs (`P1`), own earnings | Any farm sensor data or pump controls; other vendors' products/orders |
| `buyer` | `P0` | Public catalogue, own cart, addresses, orders, verified reviews (`P1`), chats (`P1`) | Private farm data; other buyers' carts/orders; seller listing mutation |
| `admin` | `P1` | Seller verification, product moderation, complaint/dispute handling, device health summary, `audit_logs` | Private farm telemetry/contact data **without a logged `reason` in `audit_logs`** |
| `expert` | `P2` | Assigned pest/disease review cases only | Unassigned cases; marketplace/farm controls |
| `fpo` | `P2` | Combined bulk listings for consenting members | Members' private sensor/contact data without explicit consent |

---

## 4. Detailed Table Specifications

### 4.1 Accounts, Auth & Profiles (`auth/`, `users/`)

| Table | Priority | Primary Key | Key Columns & Types | FKs / Constraints / Notes |
|---|---|---|---|---|
| `users` | `P0` | `id UUID` | `full_name VARCHAR(120)`, `email VARCHAR(255)`, `phone VARCHAR(20)`, `password_hash TEXT NOT NULL`, `is_active BOOLEAN DEFAULT true`, `email_verified BOOLEAN DEFAULT false`, `phone_verified BOOLEAN DEFAULT false`, `preferred_lang VARCHAR(8) DEFAULT 'en'`, `created_at/updated_at TIMESTAMPTZ` | `UNIQUE(email)` (nullable if phone-only later), `UNIQUE(phone)` (nullable). Require at least email or phone via `CHECK`. |
| `roles` | `P0` | `id UUID` | `name VARCHAR(32) NOT NULL`, `description TEXT` | `UNIQUE(name)` — seeded with `farmer`, `vendor`, `buyer`, `admin` (+ `expert`, `fpo` later). |
| `user_roles` | `P0` | `(user_id, role_id)` | `user_id UUID`, `role_id UUID`, `assigned_at TIMESTAMPTZ` | FK → `users(id) ON DELETE CASCADE`, FK → `roles(id) ON DELETE RESTRICT`. |
| `refresh_tokens` | `P0` | `id UUID` | `user_id UUID NOT NULL`, `token_hash VARCHAR(64) NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ` | FK → `users(id) ON DELETE CASCADE`. `UNIQUE(token_hash)`. Supports rotation & logout revocation without Redis. |
| `farmer_profiles` | `P0` | `user_id UUID` | `district VARCHAR(80)`, `state VARCHAR(80)`, `primary_crops TEXT[]`, `farming_experience_yrs SMALLINT` | PK/FK → `users(id) ON DELETE CASCADE`. |
| `vendor_profiles` | `P0` | `user_id UUID` | `business_name VARCHAR(150) NOT NULL`, `gst_number VARCHAR(20)`, `district VARCHAR(80)`, `state VARCHAR(80)`, `verification_status VARCHAR(24) DEFAULT 'PENDING'`, `location GEOGRAPHY(Point,4326)` | PK/FK → `users(id) ON DELETE CASCADE`. `CHECK (verification_status IN ('PENDING','VERIFIED','REJECTED','SUSPENDED'))`. |
| `buyer_profiles` | `P0` | `user_id UUID` | `buyer_type VARCHAR(24) DEFAULT 'INDIVIDUAL'`, `organization_name VARCHAR(150)` | PK/FK → `users(id) ON DELETE CASCADE`. |
| `addresses` | `P0` | `id UUID` | `user_id UUID NOT NULL`, `label VARCHAR(50)`, `recipient_name VARCHAR(120)`, `phone VARCHAR(20)`, `line1 VARCHAR(255)`, `line2 VARCHAR(255)`, `village_city VARCHAR(100)`, `district VARCHAR(80)`, `state VARCHAR(80)`, `pincode VARCHAR(10)`, `is_default BOOLEAN DEFAULT false` | FK → `users(id) ON DELETE CASCADE`. Index `(user_id)`. |
| `seller_verifications` | `P1` | `id UUID` | `seller_user_id UUID NOT NULL`, `doc_type VARCHAR(40)` (`SEED_LICENCE`/`FERTILIZER_LICENCE`/`PESTICIDE_LICENCE`/`ID_PROOF`), `doc_url TEXT`, `licence_number VARCHAR(80)`, `valid_until DATE`, `status VARCHAR(20)`, `reviewed_by UUID`, `review_notes TEXT` | FK → `users(id)`, FK → `users(id)` (reviewer). Gates regulated inputs (`FR-MKT-09`). |

### 4.2 Farms & Crops (`farms/`)

| Table | Priority | Primary Key | Key Columns & Types | FKs / Constraints / Notes |
|---|---|---|---|---|
| `farms` | `P0` | `id UUID` | `owner_id UUID NOT NULL`, `name VARCHAR(120) NOT NULL`, `total_area_acres NUMERIC(10,2)`, `district VARCHAR(80)`, `state VARCHAR(80)`, `location GEOGRAPHY(Point,4326)`, `is_active BOOLEAN DEFAULT true`, timestamps | FK → `users(id) ON DELETE RESTRICT`. Index `(owner_id)`, GIST index `(location)`. Exact GPS never exposed publicly. |
| `farm_plots` | `P0` | `id UUID` | `farm_id UUID NOT NULL`, `name VARCHAR(100) NOT NULL`, `area_acres NUMERIC(10,2)`, `soil_type VARCHAR(60)`, `location GEOGRAPHY(Point,4326)`, `is_active BOOLEAN DEFAULT true`, timestamps | FK → `farms(id) ON DELETE CASCADE`. `UNIQUE(farm_id, name)`. |
| `crops` | `P1` | `id UUID` | `name VARCHAR(100) NOT NULL`, `local_name VARCHAR(100)`, `category VARCHAR(60)`, `typical_duration_days SMALLINT` | `UNIQUE(name)`. Reference table (e.g., Paddy, Tomato, Wheat). |
| `crop_records` | `P1` | `id UUID` | `plot_id UUID NOT NULL`, `crop_id UUID NOT NULL`, `sowing_date DATE NOT NULL`, `expected_harvest_date DATE`, `actual_harvest_date DATE`, `expected_qty NUMERIC(12,3)`, `expected_unit VARCHAR(20)`, `status VARCHAR(24)`, `notes TEXT`, timestamps | FK → `farm_plots(id)`, FK → `crops(id)`. Triggers **`DRAFT`** listing only (never auto-publishes). |

### 4.3 IoT Devices, Sensors & Irrigation (`iot_devices/`, `sensors/`, `irrigation/`)

| Table | Priority | Primary Key | Key Columns & Types | FKs / Constraints / Notes |
|---|---|---|---|---|
| `iot_devices` | `P0` | `id UUID` | `device_code VARCHAR(50) NOT NULL`, `farm_id UUID NOT NULL`, `plot_id UUID`, `device_type VARCHAR(30) NOT NULL` (`SENSOR_PUMP_NODE`/`CAMERA_NODE`), `is_simulated BOOLEAN NOT NULL DEFAULT false`, `secret_hash TEXT NOT NULL`, `status VARCHAR(20) NOT NULL DEFAULT 'OFFLINE'`, `relay_state VARCHAR(12) NOT NULL DEFAULT 'OFF'`, `min_tank_level_pct SMALLINT NOT NULL DEFAULT 20`, `max_pump_duration_sec INTEGER NOT NULL DEFAULT 600`, `last_seen_at TIMESTAMPTZ`, `is_active BOOLEAN DEFAULT true`, timestamps | `UNIQUE(device_code)`. FK → `farms(id)`, FK → `farm_plots(id) ON DELETE SET NULL`. `CHECK (status IN ('ONLINE','OFFLINE','FAULT'))`, `CHECK (relay_state IN ('ON','OFF','UNKNOWN'))`, `CHECK (min_tank_level_pct BETWEEN 0 AND 100)`. Prefix convention: `SIM-*` vs `ESP32-*`. |
| `sensor_readings` | `P0` | `id UUID` | `device_id UUID NOT NULL`, `recorded_at TIMESTAMPTZ NOT NULL`, `received_at TIMESTAMPTZ NOT NULL DEFAULT now()`, `soil_moisture NUMERIC(5,2)`, `temperature_c NUMERIC(5,2)`, `humidity_pct NUMERIC(5,2)`, `water_level_pct NUMERIC(5,2)`, `simulated BOOLEAN NOT NULL`, `raw_payload JSONB` | FK → `iot_devices(id) ON DELETE RESTRICT`. `CHECK (soil_moisture BETWEEN 0 AND 100)`, `CHECK (humidity_pct BETWEEN 0 AND 100)`, `CHECK (water_level_pct BETWEEN 0 AND 100)`. **Index:** `(device_id, recorded_at DESC)`. |
| `device_commands` | `P0` | `id UUID` | `command_id UUID NOT NULL`, `device_id UUID NOT NULL`, `issued_by UUID`, `source VARCHAR(20) NOT NULL` (`MANUAL`/`AUTO`/`EMERGENCY`), `action VARCHAR(20) NOT NULL` (`ON`/`OFF`/`EMERGENCY_STOP`), `max_duration_sec INTEGER`, `status VARCHAR(24) NOT NULL` (`REQUESTED`/`RUNNING`/`STOPPED`/`COMPLETED`/`REJECTED`/`EXPIRED`/`TIMED_OUT`/`FAILED`), `reject_reason VARCHAR(60)`, `issued_at TIMESTAMPTZ NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `acked_at TIMESTAMPTZ`, `completed_at TIMESTAMPTZ`, `simulated BOOLEAN NOT NULL` | `UNIQUE(command_id)` (idempotency!). FK → `iot_devices(id)`, FK → `users(id) ON DELETE SET NULL`. `CHECK (expires_at > issued_at)`. **Index:** `(device_id, issued_at DESC)`. |
| `irrigation_rules` | `P1` | `id UUID` | `device_id UUID NOT NULL`, `auto_enabled BOOLEAN DEFAULT false`, `moisture_on_below_pct NUMERIC(5,2)`, `moisture_off_above_pct NUMERIC(5,2)`, `min_water_level_pct NUMERIC(5,2)`, `max_run_sec INTEGER`, `cooldown_minutes INTEGER DEFAULT 30`, timestamps | `UNIQUE(device_id)`. FK → `iot_devices(id) ON DELETE CASCADE`. `CHECK (moisture_off_above_pct > moisture_on_below_pct)` (prevents flickering!). |

### 4.4 Marketplace, Products & Inventory (`marketplace/`, `products/`)

| Table | Priority | Primary Key | Key Columns & Types | FKs / Constraints / Notes |
|---|---|---|---|---|
| `categories` | `P0` | `id UUID` | `name VARCHAR(80) NOT NULL`, `slug VARCHAR(100) NOT NULL`, `parent_id UUID`, `requires_seller_licence BOOLEAN NOT NULL DEFAULT false`, `is_active BOOLEAN DEFAULT true` | `UNIQUE(slug)`. Self-FK → `categories(id)`. `requires_seller_licence=true` for seeds/fertilizers/pesticides (`FR-MKT-09`). |
| `products` | `P0` | `id UUID` | `seller_id UUID NOT NULL`, `category_id UUID NOT NULL`, `source_crop_record_id UUID`, `title VARCHAR(180) NOT NULL`, `description TEXT`, `seller_type VARCHAR(16) NOT NULL` (`FARMER`/`VENDOR`), `status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'` (`DRAFT`/`ACTIVE`/`INACTIVE`/`MODERATED`), `price_inr NUMERIC(12,2) NOT NULL`, `currency CHAR(3) DEFAULT 'INR'`, `unit VARCHAR(20) NOT NULL`, `bag_weight_kg NUMERIC(8,2)`, `min_order_qty NUMERIC(10,3) DEFAULT 1`, `wholesale_min_qty NUMERIC(10,3)`, `wholesale_price_inr NUMERIC(12,2)`, `district VARCHAR(80)`, `state VARCHAR(80)`, `location GEOGRAPHY(Point,4326)`, timestamps | FK → `users(id)`, FK → `categories(id)`, FK → `crop_records(id) ON DELETE SET NULL`. `CHECK (price_inr > 0)`, `CHECK (unit IN ('kg','quintal','tonne','bag','litre','piece'))`, `CHECK (unit <> 'bag' OR bag_weight_kg > 0)`. Indexes: `(status, category_id)`, `(seller_id)`, `(district, state)`, `(price_inr)`. |
| `product_images` | `P0` | `id UUID` | `product_id UUID NOT NULL`, `image_url TEXT NOT NULL`, `sort_order SMALLINT DEFAULT 0`, `created_at TIMESTAMPTZ` | FK → `products(id) ON DELETE CASCADE`. |
| `inventory` | `P0` | `product_id UUID` | `quantity_available NUMERIC(12,3) NOT NULL`, `quantity_reserved NUMERIC(12,3) NOT NULL DEFAULT 0`, `low_stock_threshold NUMERIC(12,3)`, `updated_at TIMESTAMPTZ` | PK/FK → `products(id) ON DELETE CASCADE`. **`CHECK (quantity_available >= 0)`**, `CHECK (quantity_reserved >= 0)`. Locked via `SELECT ... FOR UPDATE` on checkout. |

### 4.5 Cart, Orders, Payments & Reviews (`orders/`, `marketplace/`)

| Table | Priority | Primary Key | Key Columns & Types | FKs / Constraints / Notes |
|---|---|---|---|---|
| `carts` | `P0` | `id UUID` | `user_id UUID NOT NULL`, timestamps | `UNIQUE(user_id)`. FK → `users(id) ON DELETE CASCADE`. |
| `cart_items` | `P0` | `id UUID` | `cart_id UUID NOT NULL`, `product_id UUID NOT NULL`, `quantity NUMERIC(12,3) NOT NULL`, timestamps | `UNIQUE(cart_id, product_id)`. FK → `carts(id) ON DELETE CASCADE`, FK → `products(id)`. `CHECK (quantity > 0)`. |
| `orders` | `P0` | `id UUID` | `order_number VARCHAR(32) NOT NULL`, `checkout_group_id UUID NOT NULL`, `buyer_id UUID NOT NULL`, `seller_id UUID NOT NULL`, `status VARCHAR(24) NOT NULL`, `payment_method VARCHAR(20) NOT NULL` (`COD`/`TEST`/`ONLINE`), `payment_status VARCHAR(20) NOT NULL` (`PENDING`/`PAID`/`FAILED`/`REFUNDED`), `subtotal_inr NUMERIC(12,2) NOT NULL`, `delivery_fee_inr NUMERIC(12,2) NOT NULL DEFAULT 0`, `total_inr NUMERIC(12,2) NOT NULL`, `shipping_address JSONB NOT NULL`, `fulfillment_type VARCHAR(20) DEFAULT 'DELIVERY'`, timestamps | `UNIQUE(order_number)`. One row per seller sub-order; `checkout_group_id` ties multi-seller checkouts together. FK → `users(id)` (buyer & seller). `CHECK (total_inr = subtotal_inr + delivery_fee_inr)`, `CHECK (status IN ('PENDING','ACCEPTED','PACKED','SHIPPED','COMPLETED','CANCELLED','REFUND_REQUESTED','REFUNDED'))`. Indexes: `(buyer_id, created_at DESC)`, `(seller_id, status)`. |
| `order_items` | `P0` | `id UUID` | `order_id UUID NOT NULL`, `product_id UUID NOT NULL`, `product_title_snapshot VARCHAR(180) NOT NULL`, `unit_snapshot VARCHAR(20) NOT NULL`, `bag_weight_kg_snapshot NUMERIC(8,2)`, `unit_price_inr NUMERIC(12,2) NOT NULL`, `quantity NUMERIC(12,3) NOT NULL`, `line_total_inr NUMERIC(12,2) NOT NULL` | FK → `orders(id) ON DELETE RESTRICT`, FK → `products(id) ON DELETE RESTRICT`. Immutable snapshot protects history if product edits later. |
| `order_status_history` | `P0` | `id UUID` | `order_id UUID NOT NULL`, `from_status VARCHAR(24)`, `to_status VARCHAR(24) NOT NULL`, `changed_by UUID`, `reason TEXT`, `created_at TIMESTAMPTZ` | FK → `orders(id)`, FK → `users(id)`. Append-only audit of state machine transitions. |
| `payments` | `P0`/`P1` | `id UUID` | `order_id UUID NOT NULL`, `provider VARCHAR(30)` (`COD`/`TEST`/`RAZORPAY`), `provider_order_id VARCHAR(120)`, `provider_payment_id VARCHAR(120)`, `webhook_event_id VARCHAR(120)`, `amount_inr NUMERIC(12,2) NOT NULL`, `currency CHAR(3) DEFAULT 'INR'`, `status VARCHAR(20) NOT NULL`, `verified_at TIMESTAMPTZ`, `raw_webhook JSONB`, timestamps | FK → `orders(id)`. `UNIQUE(webhook_event_id)` (idempotent webhooks!). Never store card numbers/CVV/UPI PIN. |
| `shipments` | `P1` | `id UUID` | `order_id UUID NOT NULL`, `carrier_name VARCHAR(80)`, `tracking_code VARCHAR(100)`, `shipped_at TIMESTAMPTZ`, `delivered_at TIMESTAMPTZ` | `UNIQUE(order_id)`. FK → `orders(id)`. |
| `reviews` | `P1` | `id UUID` | `order_item_id UUID NOT NULL`, `product_id UUID NOT NULL`, `buyer_id UUID NOT NULL`, `rating SMALLINT NOT NULL`, `comment TEXT`, timestamps | `UNIQUE(order_item_id)`. FK → `order_items(id)` (guarantees verified-buyer-only review!). `CHECK (rating BETWEEN 1 AND 5)`. |

### 4.6 AI, Comms, Notifications & Admin (`ai_notifications/`, `marketplace/`, `admin/`)

| Table | Priority | Primary Key | Key Columns & Types | FKs / Constraints / Notes |
|---|---|---|---|---|
| `ai_analyses` | `P1`/`P2` | `id UUID` | `user_id UUID NOT NULL`, `farm_id UUID`, `crop_record_id UUID`, `device_id UUID`, `analysis_type VARCHAR(24)` (`CROP_DISEASE`/`ANIMAL_INTRUSION`), `image_url TEXT NOT NULL`, `predicted_label VARCHAR(120)`, `confidence NUMERIC(5,4)`, `is_uncertain BOOLEAN NOT NULL`, `model_version VARCHAR(40)`, `user_feedback VARCHAR(24)` (`HELPFUL`/`FALSE_ALARM`/`WRONG`), `created_at TIMESTAMPTZ` | FK → `users(id)`, nullable FKs → `farms`, `crop_records`, `iot_devices`. `CHECK (confidence BETWEEN 0 AND 1)`. Stores `"not sure"` state explicitly via `is_uncertain`. |
| `conversations` | `P1` | `id UUID` | `participant_a_id UUID NOT NULL`, `participant_b_id UUID NOT NULL`, `product_id UUID`, `order_id UUID`, `created_at TIMESTAMPTZ` | FK → `users(id)`. `CHECK (participant_a_id < participant_b_id)` (prevents duplicate pairs!). |
| `messages` | `P1` | `id UUID` | `conversation_id UUID NOT NULL`, `sender_id UUID NOT NULL`, `body TEXT NOT NULL`, `read_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ` | FK → `conversations(id) ON DELETE CASCADE`, FK → `users(id)`. Index `(conversation_id, created_at)`. |
| `notifications` | `P1` | `id UUID` | `user_id UUID NOT NULL`, `severity VARCHAR(16)` (`INFO`/`WARNING`/`CRITICAL`), `category VARCHAR(30)` (`IOT`/`IRRIGATION`/`ORDER`/`AI`/`SYSTEM`), `title VARCHAR(140)`, `body TEXT`, `reference_type VARCHAR(40)`, `reference_id UUID`, `read_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ` | FK → `users(id) ON DELETE CASCADE`. Index `(user_id, read_at, created_at DESC)`. |
| `disputes` | `P1` | `id UUID` | `order_id UUID NOT NULL`, `raised_by UUID NOT NULL`, `reason VARCHAR(100)`, `description TEXT`, `status VARCHAR(24)` (`OPEN`/`UNDER_REVIEW`/`RESOLVED`/`REJECTED`), `resolution_notes TEXT`, `resolved_by UUID`, timestamps | FK → `orders(id)`, FK → `users(id)`. |
| `audit_logs` | `P1` | `id UUID` | `actor_id UUID`, `actor_role VARCHAR(32)`, `action VARCHAR(80) NOT NULL`, `entity_type VARCHAR(40)`, `entity_id UUID`, `reason TEXT`, `metadata JSONB`, `ip_address INET`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()` | Append-only (no UPDATE/DELETE by app role). `reason` required whenever `admin` reads private farm data. Index `(entity_type, entity_id)`, `(actor_id, created_at DESC)`. |

---

## 5. Transaction & Concurrency Strategy

1. **Checkout / Stock Deduction (`orders` + `inventory`):**
   - Begin transaction → sort cart items by `product_id` (prevents deadlocks!) → `SELECT * FROM inventory WHERE product_id = ANY(...) FOR UPDATE` → verify `quantity_available >= requested_qty` and product `status = 'ACTIVE'` → recompute exact `NUMERIC(12,2)` prices on server → insert `orders` (grouped by `seller_id`), `order_items`, `order_status_history` → decrement `quantity_available` → clear `cart_items` → commit.
2. **Idempotent Pump Commands:** `UNIQUE(command_id)` rejects duplicate server inserts; device tracks recent `command_id`s to ignore MQTT QoS 1 redeliveries.
3. **Idempotent Payment Webhooks (`P1`):** `UNIQUE(webhook_event_id)` prevents double-crediting `PAID` on provider retries.
4. **Telemetry Burst Writes:** Keep MQTT ingestion transactions tiny (single insert + device heartbeat update); add partitioning or TimescaleDB only later if row volume justifies it.

---

## 6. Incremental Alembic Migration Roadmap

| Migration Step | Guide Task ID | Tables Created |
|---|---|---|
| `0001_baseline` | `2.4` | Enable `pgcrypto` + `postgis` (if approved in `OQ-05`); empty verified up/down |
| `0002_auth_users` | `3.1` | `users`, `roles`, `user_roles`, `refresh_tokens`, `farmer_profiles`, `vendor_profiles`, `buyer_profiles`, `addresses` |
| `0003_farms_plots` | `4.2` | `farms`, `farm_plots` |
| `0004_catalogue_products` | `5.1`–`5.3` | `categories`, `products`, `product_images`, `inventory` |
| `0005_cart_orders` | `5.7`–`5.10` | `carts`, `cart_items`, `orders`, `order_items`, `order_status_history`, `payments` |
| `0006_iot_core` | `6.1`–`6.6` | `iot_devices`, `sensor_readings`, `device_commands` |
| `0007_irrigation_crops` | `6.8`, `P1` | `irrigation_rules`, `crops`, `crop_records` |
| `0008_market_trust_comms` | `5.11`–`5.12` | `shipments`, `reviews`, `conversations`, `messages` |
| `0009_ai_notifications_admin` | `7.3`–`7.4`, `8.1` | `ai_analyses`, `notifications`, `seller_verifications`, `disputes`, `audit_logs` |

---

*Note: Table details may be refined when each module's implementation task is planned and approved. `OQ-04` and `OQ-05` affect default column values on `iot_devices` and `GEOGRAPHY` columns.*
