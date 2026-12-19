# ShiftShield

**Your Winter Shift Safety Agent.**

An installable, offline-first Progressive Web App designed for outdoor winter shift workers — delivery riders, security guards, construction workers, and sanitation crews — and their consented buddies or supervisors.

## Problem Statement & Target Users

Outdoor workers in cold-wave and foggy conditions face prolonged wind chill, damp clothing, limited warm shelter, and unreliable mobile networks during night and early-morning shifts. ShiftShield provides practical, rule-based preparation guidance, quick offline check-ins, and calm staged buddy follow-ups without invasive GPS tracking, camera/microphone monitoring, or external paid APIs.

## Core Safety Principles

- **Deterministic offline agent:** 10 standalone JavaScript modules under `src/agent/` execute locally without internet access or external LLM calls.
- **No medical diagnosis:** Concerning or urgent symptoms produce cautious shelter and medical-care instructions and surface India's emergency number **112**.
- **No false safety claims:** Completing a check-in records worker-reported status only and never declares a worker safe.
- **Consent first:** Workers control whether shift status, check-in details, personal notes, and overdue follow-ups are shared.
- **Staged follow-up:** Overdue check-ins follow Stage 1 (0–15 min buffer) → Stage 2 (direct call/text) → Stage 3 (supervisor verification) and are never automatically treated as emergencies.
- **Honest sync state:** Offline records remain clearly marked as awaiting sync. Remote delivery is never shown as completed when the AWS backend is not deployed.

## Architecture

```text
[ Worker / Buddy PWA (React + Vite + Tailwind + Service Worker) ]
       │
       ├── Local-first store: IndexedDB (workers, shifts, checkins, followups, syncQueue)
       ├── Deterministic Agent: src/agent/*.js (10 pure JS modules)
       └── Bundled Guidance: src/data/playbooks.json (7 official Indian guidance playbooks)
       │
       ▼ (Optional when VITE_API_BASE_URL is configured after SAM deploy)
[ AWS Amplify ] -> [ API Gateway ] -> [ AWS Lambda (aws/src/handler.mjs) ]
                                            ├── [ DynamoDB (5 tables, PAY_PER_REQUEST) ]
                                            └── [ S3 (versioned playbooks.json) ]
```

### AWS Services (`aws/template.yaml`)

- **AWS Amplify:** Static HTTPS hosting for the built PWA (`aws/amplify.yml`).
- **API Gateway:** REST endpoints for workers, shifts, check-ins, assessment, adaptation, buddy dashboard, follow-up acknowledgement, and playbooks.
- **AWS Lambda:** Runs the shared deterministic agent modules server-side with idempotent check-in handling and consent filtering.
- **Amazon DynamoDB:** On-demand tables for workers, shifts, check-ins, follow-ups, and audit events.
- **Amazon S3:** Private, versioned bucket storing `playbooks.json`.

## Running Locally (Without AWS)

No AWS account, backend deployment, or API keys are required. Leaving `VITE_API_BASE_URL` empty keeps ShiftShield strictly in local-first IndexedDB mode.

```bash
npm install
npm run dev
```

To inspect the production build and service worker locally:

```bash
npm run build
npm run preview
```

Optional environment variable (copy `.env.example` to `.env.local` only when connecting a deployed backend):

```env
VITE_API_BASE_URL=""
```

Run automated agent, validation, consent, and sync queue unit tests (27 tests):

```bash
npm test
```

Type-check and build:

```bash
npm run lint
npm run build
```

## Team Split & Backend Integration

- **Frontend / local-first scope (frozen for handoff):** React PWA, service worker, IndexedDB persistence, offline check-ins, deterministic agent (`src/agent/*.js`), consent enforcement (`src/services/consent.ts`), local sync queue & API client (`src/services/syncClient.ts`), and automated unit tests (`tests/`).
- **AWS backend scope (separate developer):** API Gateway, Lambda, DynamoDB, S3, SAM deployment, Amplify hosting, and authentication under `aws/`.

Documentation:
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) — exact REST endpoints, headers, request/response schemas, HTTP `409` idempotency rules, and server-side consent enforcement.
- [`docs/FRONTEND_HANDOFF.md`](docs/FRONTEND_HANDOFF.md) — frontend architecture, IndexedDB schema, agent modules, sync queue state machine, environment variables, backend integration checklist, and known limitations.

## Known Limitations

- The live AWS backend is not deployed in this repository preview; the app operates in local-first IndexedDB mode unless `VITE_API_BASE_URL` is configured with a valid HTTP(S) URL.
- No frontend login or auth-token provider is implemented yet (`authToken` is supported as an option in `src/services/syncClient.ts` once backend authentication is defined).
- Exported direct read/compute helpers (`fetchBuddyDashboard`, `fetchPlaybooks`, `postAssessShift`, `postAdaptPlan`) are implemented in `src/services/syncClient.ts` but not yet wired into `src/App.tsx`.
- Push notifications and SMS delivery are intentionally omitted to avoid third-party paid services.
- Sample workers and shifts loaded on first launch are demo records labeled as `Sample data`.
- Language selection translates core workspace navigation and offline labels in English, Hindi, and Telugu; full checklists and bundled playbook text remain in English.
- Automated tests verify deterministic agent logic, validation, live consent filtering, and mocked sync queue behaviour; real mobile installation, offline browser reload, keyboard/screen-reader sweep, external playbook URL checks, and live AWS integration require separate manual verification.
