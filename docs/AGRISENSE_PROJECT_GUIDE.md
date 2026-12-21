# AgriSense Adaptive Farm: Complete Project Guide

Version 1.0 | 17 December 2026 | For the two-developer team, any beginner reader, and Google Antigravity

> **How to use this file:** People read it from top to bottom. Antigravity reads `AGENTS.md` first (short rules), then opens the section of this file that matches the current task.

## 1. The project in simple words

AgriSense is **one platform with two connected systems**.

1. **Smart Farm:** small sensors in the field measure soil and air. The farmer sees the readings on a phone, gets alerts, and can run the water pump safely.
2. **e-AgriMarket:** an online shop for agriculture. Farmers sell crops, vendors sell seeds, tools and equipment, and buyers order.

**Current status:** fresh project, no code yet, hardware not bought yet. Everything below is the plan, not something already built.

### A story to understand it

Ravi (an example farmer) grows paddy. He registers and adds his farm. A sensor reports that the soil is dry. AgriSense checks that the water tank is not empty, then asks the pump to run for a limited time. The device confirms that the pump really started. Near harvest, Ravi creates a rice listing. A buyer orders it, Ravi accepts and delivers, and the buyer leaves a review.

### Problems and solutions

| Farmer's problem | What AgriSense does |
|---|---|
| Does not know when the field needs water | Soil moisture readings and alerts |
| Water wasted or pump left running | Automatic irrigation with strict time limits |
| Pests noticed late | Photo check by AI, with a confidence score |
| Animals damage crops | Camera or motion alert |
| Hard to reach buyers | Own product listings and orders |
| Farm supplies scattered across shops | Vendor marketplace |

## 2. Who uses it

| Role | What they can do | What they must not see or do |
|---|---|---|
| Farmer | Farms, sensors, pump, crop records, sell produce, buy supplies, chat | Another farmer's farm or orders |
| Vendor | List inputs, manage stock and orders, view earnings | Farm sensor data; other vendors' products |
| Buyer | Search, cart, order, pay, track, review | Private farm data |
| Expert (later) | Review pest photos sent for advice | Cases not assigned to them |
| FPO / farmer group (later) | Combined bulk listings | Members' private data without consent |
| Admin | Verify sellers, moderate products, handle complaints, view logs | Private farm data without a recorded reason |

One account can hold more than one role. A farmer can buy without making a second account.

## 3. All features

**MVP** means the first small version that works from start to end. **P0** = must have, **P1** = next, **P2** = future.

### 3.1 Accounts (shared by everyone)

| Feature | Priority |
|---|---|
| Register, log in, log out, profile | P0 |
| Roles and permissions | P0 |
| Password reset | P1 |
| OTP by phone | P1 |
| Odia, Hindi and English screens | P2 |

### 3.2 Smart Farm

| Feature | Priority |
|---|---|
| Add farms and plots | P0 |
| Device registration and online/offline status | P0 |
| Soil moisture, temperature, humidity, water level | P0 |
| Manual pump control with safety checks | P0 |
| Automatic irrigation and thresholds | P1 |
| Alerts and history charts | P1 |
| Crop records and expected harvest date | P1 |
| Pest and disease photo check | P1 |
| Animal intrusion alert | P2 |
| Weather forecast to delay watering before rain | P2 |
| Crop calendar, expense and profit diary | P2 |

### 3.3 e-AgriMarket

| Feature | Priority |
|---|---|
| Product listing with photos, unit, price, stock | P0 |
| Search and filters | P0 |
| Cart, address, order, order status | P0 |
| Seller dashboard | P0 |
| Cash on delivery or test payment | P0 |
| Online payment with verification | P1 |
| Reviews from real buyers only | P1 |
| Buyer and seller chat | P1 |
| Returns, refunds, disputes | P1 |
| Wholesale price and minimum order quantity | P1 |
| Delivery partner or farm pickup | P1 |
| Pre-orders before harvest | P2 |
| Nearby sellers on a map | P2 |
| Daily mandi price reference | P2 |
| Farm equipment rental | P2 |
| QR code showing where produce came from | P2 |
| Voice search and SMS alerts for weak internet | P2 |

**Units:** kg, quintal (100 kg), tonne (1,000 kg), bag, litre, piece. A bag listing must also state its weight.

## 4. Screens for each user

| Farmer (My Farm + My Market) | Vendor | Buyer | Admin |
|---|---|---|---|
| Overview | Overview | Marketplace home | Verification |
| My Farms | Products | Categories | Users |
| Smart Monitoring | Add product | Search | Product moderation |
| Irrigation | Inventory | Cart | Orders |
| AI Crop Check | Orders | My orders | Complaints |
| My Crops | Customers | Wishlist | Devices |
| My Products | Earnings | Messages | Reports |
| Orders, Messages, Profile | Reviews, Business profile | Account | Audit logs |

Public screens: landing page, product browsing, login, registration.

## 5. How the whole system works

<!--flow: Farmer, Vendor, Buyer, Admin | React website (works on phone and computer) | FastAPI backend: checks who you are, applies the rules | PostgreSQL database | MQTT broker | ESP32 sensors and pump-->

```mermaid
flowchart TD
    U[Farmer / Vendor / Buyer / Admin] --> W[React web app]
    W -->|HTTPS| B[FastAPI backend]
    B --> D[(PostgreSQL + PostGIS)]
    B <--> M[MQTT broker]
    M <--> E[ESP32 devices]
    B --> A[AI service]
    B --> N[Notifications]
    B --> P[Payment gateway]
```

**Golden rules**

- The website never talks to the database or the ESP32 directly. Everything goes through the backend.
- One backend and one database serve both systems, and later the mobile app.
- We build a **modular monolith**: one backend application, split into clean modules. Microservices are not needed for two developers.

## 6. Tools and technology: what is used for what

### 6.1 Building the website

| Tool | In simple words | Used in AgriSense for |
|---|---|---|
| HTML, CSS | Structure and look of a page | Every screen |
| TypeScript | JavaScript that catches type mistakes early | All frontend code |
| React | Builds screens from reusable pieces | Dashboards and marketplace |
| Vite | Runs and builds the React project quickly | Development server and build |
| Tailwind CSS | Ready-made style classes | Colours, spacing, mobile layout |
| React Router | Moves between pages | Role-based pages |
| Axios | Sends requests to the backend | API calls |
| TanStack Query | Fetches and caches server data | Product lists, live readings |
| React Hook Form + Zod | Form handling and checking | Register, add product, checkout |
| Recharts | Charts | Sensor history, sales |
| Lucide | Icons | Menus and buttons |

### 6.2 Building the backend

| Tool | In simple words | Used for |
|---|---|---|
| Python 3.12 | The backend language | API, IoT handling, AI |
| FastAPI | Framework to create APIs | All server features |
| Uvicorn | Server that runs FastAPI | Local and production running |
| Pydantic | Checks incoming data | Rejects wrong input |
| SQLAlchemy | Use database tables as Python objects | All data access |
| Alembic | Version history for database changes | Migrations |
| psycopg | Python to PostgreSQL connector | Database connection |
| PyJWT | Creates and checks login tokens | Sessions |
| pwdlib (Argon2) | Safely hashes passwords | Registration and login |
| paho-mqtt | MQTT client for Python | Talking to devices |
| pytest + httpx | Automated tests | Checking the backend |

### 6.3 Data and communication

| Tool | In simple words | Used for |
|---|---|---|
| PostgreSQL | Table-based database | Users, farms, products, orders, readings |
| PostGIS | Location add-on for PostgreSQL | Nearby sellers, farm location |
| MQTT | Very light messaging for devices | Sensor data and pump commands |
| Mosquitto | The MQTT "post office" (broker) | Passes messages |
| Redis (only when needed) | Fast temporary memory | Caching, background jobs |
| Object storage (later) | File storage in the cloud | Product and crop photos |

### 6.4 Hardware

| Part | Used for | Beginner warning |
|---|---|---|
| ESP32 board | The field "brain" with Wi-Fi | Read analog sensors on GPIO 32-39 (ADC1); ADC2 pins clash with Wi-Fi |
| 2 capacitive soil moisture sensors | Soil wetness | Prefer capacitive; bare-metal probes corrode. Calibrate dry and wet |
| DHT22 | Air temperature and humidity | Do not read more than once every 2 seconds |
| Water level sensor | Stops the pump running dry | Also test what happens if it fails |
| Relay module | Switches the pump | Check its trigger level; pump must stay OFF at boot |
| Small DC water pump | Irrigation | Give it its own power supply, never an ESP32 pin |
| ESP32-CAM | Crop and intrusion photos | A separate board; AI runs on the server |
| Tank, pipes, wires | Prototype water system | Keep electronics away from water |

Indicative prototype budget from our plan: Rs 3,000 to 5,000. Check current shop prices before buying. Do not work with 230 V mains; use a low-voltage DC setup.

### 6.5 AI

| Tool | Used for |
|---|---|
| OpenCV | Resize, clean and check photos |
| PyTorch | Train and run the pest or disease model |
| Public datasets + our own field photos | Training and testing |

Start with **photo upload** and a few classes for one or two crops. Lab-photo datasets often do worse on real field photos, so test with our own. The app must show a confidence score and say "not sure" when it is low. It is an aid, not a confirmed diagnosis. Check the licence of any ready-made model.

### 6.6 Team, running and release

| Tool | Used for |
|---|---|
| Google Antigravity | AI coding partner, one small task at a time |
| VS Code | Reading and editing code |
| Git + GitHub | Saving versions, issues, pull requests |
| GitHub Actions | Runs tests automatically |
| Docker + Docker Compose | Runs database and broker the same way on both laptops |
| Figma | Screen designs before coding |
| Nginx (or similar) | Front door and HTTPS in production |
| Node.js LTS | Needed to run the React tools |

## 7. Smart irrigation: step by step

<!--flow: 1. Sensor measures soil | 2. ESP32 sends reading by MQTT | 3. Backend checks threshold, water level and settings | 4. Backend sends command with a time limit | 5. ESP32 switches the relay and confirms | 6. Farmer sees the real pump status-->

**Safety rules that are never skipped**

- Every command has an ID, an expiry time and a maximum duration.
- The ESP32 itself turns the pump off after the maximum time, even with no internet.
- No water in the tank means no pumping.
- "Command sent" is not "pump running". Show ON only after the device reports it.
- Manual override and emergency stop always exist.
- A repeated command ID is ignored.

**MQTT topics**

```text
agrisense/farms/{farm_id}/devices/{device_id}/telemetry   device -> server
agrisense/farms/{farm_id}/devices/{device_id}/commands    server -> device
agrisense/farms/{farm_id}/devices/{device_id}/ack         device -> server
agrisense/farms/{farm_id}/devices/{device_id}/status      device -> server
```

**Example reading**

```json
{"device_id": "ESP32-001", "timestamp": "2026-12-17T10:30:00Z",
 "soil_moisture": 32, "temperature": 29.5, "humidity": 68,
 "water_level": 70, "simulated": true}
```

Until hardware arrives, a Python **simulator** sends these messages. Simulated data is always labelled.

## 8. How shopping works

<!--flow: Search product | Add to cart | Check stock and price on the server | Address and payment choice | Order created and stock reserved | Seller accepts, packs, delivers | Buyer reviews-->

**Order states:** `PENDING -> ACCEPTED -> PACKED -> SHIPPED -> COMPLETED`. An order can also become `CANCELLED` or, after delivery, `REFUND_REQUESTED -> REFUNDED`. Only allowed moves are accepted.

- A cart with items from three sellers creates one checkout and one sub-order per seller.
- Stock is reduced inside a database transaction so two buyers cannot buy the same last bag.
- Price is calculated by the server, never trusted from the browser.
- An order is marked paid only after the gateway's verified webhook.

### How farm and market connect

The farmer records a crop and expected harvest. AgriSense prepares a **draft** listing. The farmer checks the real quantity and quality, then publishes. Sensors cannot prove quality or harvested quantity, so nothing is published automatically.

## 9. Database

| Group | Tables |
|---|---|
| Accounts | users, roles, user_roles, farmer_profiles, vendor_profiles, buyer_profiles |
| Farm | farms, farm_plots, crops, crop_records |
| IoT | iot_devices, sensor_readings, device_commands |
| Market | categories, products, product_images, inventory |
| Buying | carts, cart_items, orders, order_items, payments, shipments, reviews |
| Common | conversations, messages, notifications, audit_logs |

How they link: a user owns farms; a farm has plots and devices; a device creates readings and receives commands; a seller lists products; an order has order items and payments.

Use UUID IDs, timestamps, foreign keys, indexes and migrations. Create each table only when its module starts. Store money as exact decimals, never floating point.

## 10. APIs

An API is a fixed "request window" between the app and the server. All start with `/api/v1`.

| Method and path | Purpose |
|---|---|
| POST /auth/register, /auth/login, /auth/refresh, /auth/logout | Accounts |
| GET /users/me | My profile |
| POST, GET /farms | Add and list my farms |
| POST, GET /iot/devices | Register and list devices |
| GET /iot/readings/latest | Latest readings |
| POST /iot/commands | Ask the device to act |
| POST, GET /products and PATCH /products/{id} | Listings |
| POST /cart/items | Add to cart |
| POST, GET /orders | Place and view orders |
| POST /payments and /payments/webhook | Payment |
| GET /notifications | Alerts |

## 11. Folder structure

```text
AgriSense-Adaptive-Farm/
  AGENTS.md              rules Antigravity follows
  README.md
  docs/                  this guide, SRS, architecture, progress
  frontend/src/          components, layouts, pages, routes, services, types
  backend/app/           core, database, models, schemas, api/v1,
                         services, repositories, mqtt, workers
  backend/tests/
  iot/                   esp32, esp32_cam, simulator
  ai/                    data notes, training, inference
  infrastructure/        docker, mqtt, nginx
  .github/workflows/     automatic tests
  docker-compose.yml  .env.example  .gitignore
```

## 12. First-time setup (Windows 11)

**Step 1. Install** Git, VS Code, Python 3.12, Node.js LTS, Docker Desktop and Antigravity. PostgreSQL runs inside Docker, so a separate install is not needed.

**Step 2. Check** in PowerShell:

```powershell
git --version
python --version
node --version
docker --version
```

**Step 3. Create the project.** Git ignores empty folders, so we add a README first.

```powershell
mkdir AgriSense-Adaptive-Farm
cd AgriSense-Adaptive-Farm
mkdir frontend, backend, iot, ai, docs, infrastructure
"# AgriSense Adaptive Farm" | Out-File README.md -Encoding utf8
git init
git add README.md
git commit -m "Initial commit"
git branch -M main
```

Create an empty GitHub repository, then run `git remote add origin YOUR_URL` and `git push -u origin main`.

**Step 4.** Copy `AGENTS.md` into the project root and this guide into `docs/`. Open the folder in Antigravity.

**Step 5.** Give the first prompt in section 14. Antigravity creates the code in the order of section 15.

**Running the project (after stage 2 is built)**

```powershell
docker compose up -d
cd backend
.\venv\Scripts\activate
alembic upgrade head
uvicorn app.main:app --reload
```

In a second terminal: `cd frontend`, then `npm install` and `npm run dev`. API test page: http://127.0.0.1:8000/docs

## 13. How we work with Antigravity

<!--flow: Pick ONE small task | Antigravity reads files and gives a plan | You check and approve | Antigravity builds only that task | Run tests and try it yourself | Commit on a branch, open a pull request | Update the progress file-->

**Two developers**

| Developer 1 (D1): platform and market | Developer 2 (D2): farm and intelligence |
|---|---|
| React screens, login, roles | ESP32, simulator, MQTT |
| Products, cart, orders, payments | Readings, irrigation, AI |

Together: database design, API agreement, testing, security, deployment, documents. Review each other's pull requests. Never push straight to `main`.

**Rules for safety:** read every command before approving; be extra careful with deletes, migrations and deployment; never paste passwords or keys into a prompt.

## 14. Ready prompts

**First prompt**

```text
Read AGENTS.md and docs/AGRISENSE_PROJECT_GUIDE.md completely.
Do not write code, install anything or change existing files.
Tell me in simple words what you understood, list risks and open
questions, then plan Task 1.1 and wait for my approval.
```

**Prompt for every task** (fill the brackets from section 15)

```text
Task [ID]: [task text]
Done when: [done-when text]

Follow AGENTS.md. Read the related guide section and existing files.
First give a short plan and the files you will change. Wait for my OK.
Build only this task. Run the tests. Then tell me what changed, how I
can check it by hand, and what is still missing.
Update docs/DEVELOPMENT_PROGRESS.md and stop.
```

**When something breaks**

```text
There is a bug: [what I did, what I expected, what happened, error text].
Reproduce it and find the root cause. Do not rewrite other modules.
Explain the smallest fix and wait for my OK. After fixing, run the tests
and show that the problem is gone.
```

**Continue on another day**

```text
Read AGENTS.md and docs/DEVELOPMENT_PROGRESS.md. Check the real code
against it. Tell me where we are and the next task. Do not code yet.
```

## 15. Full work plan in small tasks

Do them in order. One row = one prompt. If a task still feels big, ask Antigravity to split it.

### Stage 1: Planning

| ID | Task | Done when | Who |
|---|---|---|---|
| 1.1 | Write the requirement document (SRS) with IDs and priorities | Both developers approve it | Both |
| 1.2 | Draw architecture and data flow diagrams | Every module has a clear place | Both |
| 1.3 | Sketch five main journeys in Figma, phone and desktop | Screens agreed | Both |
| 1.4 | Create task list and GitHub issues | Every issue has an owner | Both |

### Stage 2: Foundation

| ID | Task | Done when | Who |
|---|---|---|---|
| 2.1 | Folders, .gitignore, .env.example, README | No secrets in Git | D1 |
| 2.2 | Docker Compose for PostGIS and Mosquitto, local only | Both laptops start them | D2 |
| 2.3 | FastAPI app, settings, health check, error handling | /health answers | D2 |
| 2.4 | SQLAlchemy and Alembic connection | Empty migration runs | D2 |
| 2.5 | React + TypeScript + Tailwind + Router | Landing page opens on phone width | D1 |
| 2.6 | GitHub Actions for tests and build | Pull request shows pass or fail | D1 |

### Stage 3: Login and roles

| ID | Task | Done when | Who |
|---|---|---|---|
| 3.1 | User, role and profile tables | Migration up and down works | Both |
| 3.2 | Register API with password hashing | No plain password stored | D1 |
| 3.3 | Login, refresh and logout | Expired token is rejected | D1 |
| 3.4 | Register and login screens | All three roles can sign in | D1 |
| 3.5 | Role and ownership checks | Tests prove user A cannot read user B | D1 |

### Stage 4: Dashboards and farms

| ID | Task | Done when | Who |
|---|---|---|---|
| 4.1 | Shared design parts: navbar, sidebar, cards, tables, forms | Reused on two pages | D1 |
| 4.2 | Farm and plot tables and APIs | Farmer manages own farms only | D2 |
| 4.3 | Farmer dashboard | Real farms shown; demo data labelled | D1 |
| 4.4 | Vendor dashboard | Only vendor can open | D1 |
| 4.5 | Buyer home | Opens after buyer login | D1 |

### Stage 5: e-AgriMarket

| ID | Task | Done when | Who |
|---|---|---|---|
| 5.1 | Category and product tables | Units and price validated | D1 |
| 5.2 | Create, edit, deactivate listing APIs | Seller edits only own items | D1 |
| 5.3 | Product photo upload | Type and size are checked | D1 |
| 5.4 | Product list and detail screens | Works on phone | D1 |
| 5.5 | Search, filters, pages | Filter by category, price, place | D1 |
| 5.6 | Stock, minimum quantity, wholesale price | Stock never below zero | D1 |
| 5.7 | Cart | Quantity limits work | D1 |
| 5.8 | Checkout and order creation | Two buyers cannot oversell | D1 |
| 5.9 | Order states for seller and buyer | Invalid moves rejected | D1 |
| 5.10 | Cash on delivery and test-mode payment | Verified webhook tested | D1 |
| 5.11 | Cancel, refund record, reviews | Only real buyers review | D1 |
| 5.12 | Buyer and seller messages | Only the two parties read them | D1 |

### Stage 6: Smart Farm IoT

| ID | Task | Done when | Who |
|---|---|---|---|
| 6.1 | Device registration and unique credentials | Unknown device rejected | D2 |
| 6.2 | Python device simulator | Sends labelled readings | D2 |
| 6.3 | MQTT subscriber, validation, storage | Bad messages rejected | D2 |
| 6.4 | Latest and history APIs, online status | Offline is shown | D2 |
| 6.5 | Live dashboard and charts | Updates from simulator | D2 |
| 6.6 | Manual pump command with acknowledgement | Status follows device reply | D2 |
| 6.7 | Safety: time limit, low water, emergency stop | Each case tested | D2 |
| 6.8 | Automatic mode with thresholds | Does not flicker on and off | D2 |
| 6.9 | ESP32 firmware for sensors (after buying) | Calibrated real readings | D2 |
| 6.10 | ESP32 relay and offline fail-safe | Pump stops when Wi-Fi is cut | D2 |

### Stage 7: AI and alerts

| ID | Task | Done when | Who |
|---|---|---|---|
| 7.1 | Choose crops and classes; collect and label photos | Dataset source recorded | D2 |
| 7.2 | Train and evaluate the model | Report on unseen field photos | D2 |
| 7.3 | Upload photo and get result | Low confidence says "not sure" | D2 |
| 7.4 | In-app notifications and preferences | Critical alerts stand out | D2 |
| 7.5 | Farm and sales reports | Uses only own real data | Both |
| 7.6 | ESP32-CAM capture and intrusion alert | Tested with false-alarm count | D2 |

### Stage 8: Admin, testing, release

| ID | Task | Done when | Who |
|---|---|---|---|
| 8.1 | Admin: verify sellers, moderate, complaints | Actions are logged | D1 |
| 8.2 | Security check: access, rate limits, uploads, secrets | Critical issues fixed | Both |
| 8.3 | Full end-to-end tests of five journeys | All pass | Both |
| 8.4 | Production Docker, HTTPS, MQTT over TLS | Staging works | D2 |
| 8.5 | Backups, logs, monitoring, rollback | Restore actually tested | Both |
| 8.6 | Small pilot with a few real users | Feedback listed and fixed | Both |

## 16. Definition of the first working version

The MVP is done when all five work from start to end:

1. A farmer registers, logs in and adds a farm.
2. A vendor publishes a product.
3. A buyer searches, adds to cart and places a test order.
4. A simulated device (later a real ESP32) sends readings through MQTT.
5. The farmer sees readings and safely runs the pump.

To reach it, do stages 1 to 4, tasks 5.1 to 5.9 and 6.1 to 6.7. Test payment can be left to 5.10 if cash on delivery is used.

## 17. How a company would build it

| Phase | What happens | Our version |
|---|---|---|
| Discovery | Talk to real users | Interview a few farmers and sellers |
| Requirements | Write what and why | SRS |
| Design | Screens and architecture | Figma and diagrams |
| Sprints | Small pieces, 1-2 weeks each | Stages above |
| Review | Another person checks code | Pull requests |
| Testing | Automatic and manual | pytest, hardware tests |
| Staging | A practice copy of production | Separate server and data |
| Pilot, release, improve | Start small, watch, fix | Few users first |

A polished production system takes months, not one week. Release small and working.

## 18. Real-world rules to know before going live

These are not legal advice. Confirm with a lawyer or the local agriculture office.

- **Pesticides, fertilisers, seeds:** sellers need the relevant state licences. Online pesticide sale is allowed only for licensed sellers, and the platform should verify the licence first. For the first release, sell produce, tools and IoT items only.
- **Splitting payments among sellers:** Razorpay Route currently requires the business to have over Rs 40 lakh domestic turnover (or Rs 5 lakh export) in FY26 or FY25. A student project will not normally qualify, so use test mode and cash on delivery, and compare providers before launch.
- **Personal data:** follow India's Digital Personal Data Protection Act and Rules. Ask consent, collect only what is needed, never show exact farm location or phone number publicly.
- **Selling food and goods:** check GST, FSSAI and consumer e-commerce duties that apply.

## 19. Security and testing checklist

- [ ] Passwords hashed; tokens expire; HTTPS everywhere
- [ ] Every API checks ownership, not only login
- [ ] All input validated; uploads limited
- [ ] Secrets only in `.env`; `.env` never committed
- [ ] Each device has its own credentials; MQTT uses TLS
- [ ] Rate limits on login and public APIs
- [ ] Unit, API, end-to-end and hardware tests
- [ ] Database backup restored at least once

## 20. Word list for beginners

| Word | Meaning |
|---|---|
| Frontend | What you see and tap |
| Backend | The server that applies the rules |
| Database | Organised storage |
| API | How two programs ask each other for things |
| IoT | Physical devices connected to the internet |
| Telemetry | Readings sent by a device |
| Broker | Message post office |
| Migration | A recorded database change |
| Authentication | Proving who you are |
| Authorization | Deciding what you may do |
| Webhook | A message a service sends to our server |
| Repository | The project folder tracked by Git |
| Branch / pull request | A safe copy to work in / a request to merge it |
| Environment variable | A setting kept outside the code |
| Staging / production | Practice copy / real live system |
