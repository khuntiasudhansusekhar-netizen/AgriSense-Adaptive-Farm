# AgriSense Adaptive Farm: agent rules

## Project
One platform with two connected systems: Smart Farm (ESP32, MQTT, irrigation, AI) and e-AgriMarket (farmers, vendors, buyers, admin). Fresh project; hardware not bought yet, so use a labelled simulator.

Full details: `docs/AGRISENSE_PROJECT_GUIDE.md`. Read the section for the current task. Progress: `docs/DEVELOPMENT_PROGRESS.md` (create it if missing: completed, current, next, decisions, known issues).

## Stack
React, TypeScript, Vite, Tailwind CSS, TanStack Query | Python 3.12, FastAPI, SQLAlchemy, Alembic, PyJWT, pwdlib[argon2] | PostgreSQL + PostGIS | MQTT (Mosquitto) | Docker Compose | pytest. Modular monolith. Add Redis or other tools only with a stated reason and approval.

## Way of working
1. One task per request, using the task IDs in guide section 15.
2. Inspect related files first. Give a short plan and file list. Wait for approval.
3. Build only the approved scope. Do not rewrite unrelated files.
4. Run tests. Never say something works without running it.
5. Report changes, manual check steps and limitations. Update the progress file. Stop.
6. Explain in simple language.

## Ask before
Deleting files, running migrations on data that matters, installing new dependencies, deploying, or pushing to `main`.

## Code rules
- Frontend never talks to the database or devices directly. APIs are under `/api/v1`.
- Check role AND ownership on every protected endpoint.
- Validate all input. No secrets in code; keep `.env.example` current.
- Money is exact decimal. Prices and totals are computed on the server.
- Stock changes use database transactions.
- Payment is "paid" only after a verified webhook. Never store card data.
- Label demo and simulated data.

## Device safety
- Every pump command has an ID, expiry and maximum duration; duplicates are ignored.
- ESP32 stops the pump on its own after the limit, even offline. Pump is OFF at boot.
- No pumping on low water. Show ON only after device confirmation.

## AI rules
Show confidence; say "not sure" when low. Never present output as a confirmed diagnosis.

## Git
Branch `feature/<task-id>-<name>`, small commits, pull request reviewed by the other developer.
