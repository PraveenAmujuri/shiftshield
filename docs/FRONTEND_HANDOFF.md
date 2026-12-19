# ShiftShield Frontend Handoff Guide

**Status:** Frontend frozen for AWS backend integration.  
**Contract reference:** [`docs/API_CONTRACT.md`](API_CONTRACT.md)

This document describes the frozen frontend architecture, local persistence model, deterministic agent modules, offline sync queue, consent rules, configuration, and backend integration requirements.

---

## 1. Frontend Architecture

- **Framework:** React 19, Vite 8, Tailwind CSS v4, Lucide icons, TypeScript (plus pure ES module JS for `src/agent/*.js`).
- **PWA:** `vite-plugin-pwa` (Workbox `generateSW`, `registerType: 'autoUpdate'`, `includeManifestIcons: false` so icons are precached once via `globPatterns`).
- **Error safeguard:** `src/main.tsx` wraps `<App />` in `src/components/ErrorBoundary.tsx`.
- **Single-state coordinator:** `src/App.tsx` owns screen routing, IndexedDB hydration, active worker/shift state, single-active-shift enforcement, live consent filtering (`visibleFollowups`), online/offline sync flushing, and toast notifications.
- **No direct AWS SDK dependency:** Zero files under `src/` import AWS SDKs or `aws/src/handler.mjs`. All backend HTTP traffic flows exclusively through `src/services/syncClient.ts`.

### Directory Map

```text
src/
  main.tsx                         # SW registration + ErrorBoundary + root mount
  App.tsx                          # State orchestration, routing, sync triggers
  agent/
    index.js                       # Exports all 10 deterministic agent functions
    index.d.ts                     # Shared TypeScript interfaces
    *.js                           # 10 pure deterministic modules
  components/
    LandingPage.tsx                # Product overview, playbooks, 112 link
    RoleSelectionScreen.tsx        # Worker / Buddy workspace switcher
    WorkerOnboardingScreen.tsx     # Minimal profile, gear, buddy, consent
    ShiftSetupScreen.tsx           # Shift inputs + inline validation + preview
    ReadinessChecklistScreen.tsx   # Gear gap check + shift start
    ActionPlanScreen.tsx           # Prioritised safety steps, urgent banner, check-ins
    WorkerCheckinScreen.tsx        # Offline-ready check-in + non-diagnostic symptoms
    BuddyDashboardScreen.tsx       # Consented worker rows + overdue detection
    OverdueFollowupScreen.tsx      # Stage 1–3 follow-ups + acknowledgement form
    HistorySettingsScreen.tsx      # Sync queue, conflict review, consent, history
    WorkspaceShell.tsx             # Responsive top/bottom navigation + offline bar
    PWAInstallButton.tsx           # Install prompt / iOS guide
    ErrorBoundary.tsx              # Root rendering safeguard
  data/playbooks.json              # 7 bundled cold-wave playbooks (v1.0.0)
  hooks/
    useOnlineStatus.ts             # Browser online/offline + test-mode toggle
    usePWAInstall.ts               # beforeinstallprompt / standalone detection
  services/
    db.ts                          # IndexedDB wrapper + in-memory fallback
    syncClient.ts                  # Modular REST client & offline sync queue
    consent.ts                     # Live follow-up consent filtering/redaction
    shiftValidation.ts             # Safe ShiftSetup input validator
    seedData.ts                    # First-launch sample dataset (isSample: true)
    i18n.ts                        # Basic en/hi/te dictionary
tests/
  agent.test.js                    # Agent, validation, consent tests (15 tests)
  sync.test.js                     # Sync queue, 409, error, timeout tests (12 tests)
```

### Screens & Navigation

1. Landing page (`landing`)
2. Role selection (`roles`)
3. Worker onboarding (`worker_onboarding`)
4. Shift setup (`shift_setup`)
5. Personalised readiness checklist (`readiness`)
6. Action plan (`plan`)
7. Worker check-in (`checkin`)
8. Buddy/supervisor dashboard (`buddy_dashboard`)
9. Overdue follow-ups (`followups`)
10. History & settings (`history`)

### Key Runtime Rules

- **Single active shift per worker:** `handleStartShift` marks any previously `active` shift for the same `workerId` as `completed`, sets `endedAt`, persists it to IndexedDB, and queues it to `POST /shifts` before creating the new active shift. `BuddyDashboardScreen` also selects the newest active shift by `createdAt`.
- **Worker gear sync:** Starting a shift saves updated `availableGear` on `WorkerProfile` and queues `POST /workers`.
- **Safe form validation:** `ShiftSetupScreen` keeps `outdoorHours` as string state and validates via `validateShiftSetupInput` before calling `assess_shift_conditions`, preventing render crashes on cleared time inputs or out-of-range hours.

---

## 2. Local IndexedDB Data Model

Implemented in `src/services/db.ts`.

- **Database:** `shiftshield_local_db` (version `1`)
- **Fallback:** In-memory `Map` when `window.indexedDB` is unavailable (used in Node unit tests and restricted contexts).
- **Initial seed:** Triggered once when `meta.seeded_v1` is absent. Demo records are tagged `isSample: true`. Users can restore sample data from **History & settings** (`localDb.clearAll()` followed by re-hydration).

| Object Store | Key Path | Stored Type | Notes |
| --- | --- | --- | --- |
| `workers` | `workerId` | `WorkerProfile` | Profile, gear, buddy info, language, 4 consent flags |
| `shifts` | `shiftId` | `ShiftRecord` | Shift inputs, `assessment`, `readiness`, `plan`, `syncStatus` |
| `checkins` | `checkinId` | `CheckinRecord` | Immutable `idempotencyKey`, symptoms, note, `syncStatus`, `recordedOffline` |
| `followups` | `followupId` | `FollowupRecord` | Stage 1–3 follow-up, `sharedSummary`, `acknowledgedBy`, `syncStatus` |
| `syncQueue` | `queueId` | `SyncQueueItem` | Format: `q_<entityType>_<entityId>`, retry/conflict/failure metadata |
| `meta` | `key` | `{ key, value }` | `seeded_v1`, `activeWorkerId`, `language` |

---

## 3. Deterministic Agent Modules (`src/agent/*.js`)

All 10 functions are pure, deterministic (except ID/timestamp defaults when not supplied), offline-capable, non-diagnostic, and exported from `src/agent/index.js` with TypeScript declarations in `src/agent/index.d.ts`.

| Function | Primary Input | Output | Key Behaviour / Validation |
| --- | --- | --- | --- |
| `assess_shift_conditions(input)` | Shift config (`workCategory`, `startTime`, `endTime`, `outdoorHours`, cold/wind/moisture/visibility/shelter, `hasBuddy`) | `ShiftAssessment` | Validates enums, `HH:MM`, `0–24` hours (rejects `''`, `null`, booleans) |
| `retrieve_winter_playbook({ topics, playbooks })` | Topic strings + bundled `Playbook[]` | `Playbook[]` | Maps topics (`clothing`, `wet_clothing`, `shelter`, `symptoms`, `visibility`, `ventilation`, `overdue`) to `PB-CW-001`–`007` |
| `check_readiness_gaps(gearState, assessment?)` | `GearState` + optional `ShiftAssessment` | `ReadinessResult` | Flags missing items; upgrades missing gloves in very/extreme cold to `critical` |
| `generate_shift_plan({ assessment, readiness, playbooks, workerName? })` | Assessment, readiness, playbooks | `ShiftPlan` | Creates initial before/during-shift actions with playbook citations and non-diagnostic notice |
| `prioritise_safety_actions(actions)` | `SafetyAction[]` | `SafetyAction[]` | Non-mutating sort: incomplete first → severity → phase → `id.localeCompare` tie-break |
| `adapt_plan_from_checkin({ currentPlan, checkin, playbooks, updatedAt? })` | Current plan, check-in, playbooks | `ShiftPlan` | Deduplicates actions by `id`; never downgrades `urgent` (`112`) banner to `caution`; non-diagnostic guidance |
| `record_worker_checkin(input)` | `shiftId`, `workerId`, feeling, clothing, shelter, symptoms, missingResources, note, `isOnline` | `CheckinRecord` | Strict enum/ID validation; caps note at 280 chars; deterministic `idem_<checkinId>` when `checkinId` is given |
| `detect_overdue_checkin({ shift, checkins?, nowMs? })` | Active shift, check-ins, timestamp | `OverdueResult` | `<=0`: `on_schedule`; `1–15`: `stage_1_wait`; `16–30`: `stage_2_reach_out`; `>30`: `stage_3_escalate_contact`; never auto-emergency |
| `create_buddy_followup({ worker, shift, overdueResult, lastCheckin? })` | Worker, shift, overdue result, optional check-in | `{ created, code?, reason, followup }` | Blocks when `shareShiftStatus` is false or `allowOverdueFollowup === false` without leaking details |
| `acknowledge_followup({ followup, buddyName, actionTaken, outcomeNote?, isOnline?, acknowledgedAt?, allowUpdate? })` | Follow-up + buddy action | `FollowupRecord` | Validates 6 allowed actions; blocks duplicate acknowledgement unless `allowUpdate: true` |

Bundled playbooks (`src/data/playbooks.json`): `PB-CW-001` through `PB-CW-007` (NDMA, NCDC/MoHFW, 112 ERSS, IMD; version `1.0.0`, reviewed `2026-12-01`).

---

## 4. Offline & Sync Queue Workflow

Implemented in `src/services/syncClient.ts`.

### Queue Operations

- `queueRecordForSync(params)` writes `q_<entityType>_<entityId>` to IndexedDB:
  - Preserves immutable `idempotencyKey` for existing `checkin` items.
  - **Conflict protection:** If the existing item has `status: 'conflict'`, metadata (`status`, `lastError`, `attempts`, `conflictDetectedAt`, `httpStatus`) is **never overwritten**. Newer updates are stored in `pendingPayload` until explicitly resolved.
- `flushSyncQueue(isOnline, options)` processes eligible items sequentially:
  - **Coalescing:** Reuses an in-flight `activeFlushPromise` so simultaneous online events and manual clicks cannot double-POST.
  - **Timeouts:** Uses `AbortController` with `timeoutMs` (default `10000` ms).
  - **Skipped automatically:** Items with `status: 'conflict'` or `status: 'failed'`.
- `retrySyncItem(queueId, { usePendingPayload?, newIdempotencyKey? })`: Explicitly resets a conflicted or permanently failed item to `awaiting_sync` (optionally promoting `pendingPayload`).
- `discardSyncItem(queueId)`: Explicitly deletes a queued item after user action.

### Status & Error Classification Matrix

| Outcome | Queue `status` | `errorKind` | Auto-Retried? | Local Entity `syncStatus` |
| --- | --- | --- | --- | --- |
| `200` / `201` | Removed from queue | — | — | Updated to `'synced'` (`shift`, `checkin`, `followup`) |
| `409` with `IDEMPOTENT_REPLAY` / `idempotentDuplicate: true` / `status: 'duplicate_processed'` **and** exact matching `idempotencyKey` | Removed from queue | — | — | Updated to `'synced'` |
| Any other `409` (mismatch, missing key, real conflict) | `'conflict'` | `'conflict'` | **No** | Unchanged |
| `400`, `401`, `403`, `404`, `405`, `422` | `'failed'` | `'permanent_http'` | **No** | Unchanged |
| `408`, `429`, `5xx`, network error, timeout | `'awaiting_sync'` | `'retryable'` | Yes | Unchanged |
| Missing `VITE_API_BASE_URL` | Unchanged (`aws_not_configured`) | — | No | Unchanged |
| Invalid `VITE_API_BASE_URL` | Unchanged (`api_misconfigured`) | — | No | Unchanged |

---

## 5. Consent Enforcement

All four flags on `WorkerProfile.consent` are enforced on the client (and must also be enforced server-side):

| Flag | Behaviour When `false` |
| --- | --- |
| `shareShiftStatus` | Worker omitted from `BuddyDashboardScreen`; `create_buddy_followup` returns `consent_shift_status_disabled`; existing follow-ups hidden by `filterVisibleFollowups` |
| `allowOverdueFollowup` | `create_buddy_followup` returns `consent_overdue_followup_disabled`; existing follow-ups hidden; `BuddyDashboardScreen` withholds check-in details and notes and hides follow-up actions |
| `shareCheckinDetails` | Redacts `clothingCondition` and `lastCheckinStatus` (`withheld_by_consent`) in dashboard and existing follow-ups |
| `sharePersonalNotes` | Always sets/shows personal note as withheld (`null` / `Withheld by worker consent`), even when `shareCheckinDetails` is `true` |

`App.tsx` derives `visibleFollowups = filterVisibleFollowups(followups, workers)` via `src/services/consent.ts` so revoking any flag in **History & settings** immediately hides or redacts previously created follow-ups and updates `openFollowupCount`.

---

## 6. API Client Configuration

Exported from `src/services/syncClient.ts`:

- Configuration & validation: `validateApiBaseUrl(baseUrl?)`, `isAwsBackendConfigured(baseUrl?)`, `getAwsEndpointLabel(baseUrl?)`
- Queue helpers: `queueRecordForSync`, `flushSyncQueue`, `retrySyncItem`, `discardSyncItem`, `buildAcknowledgeFollowupPayload`
- Direct REST helpers (exported, not yet wired into `App.tsx`):
  - `fetchBuddyDashboard(buddyId, options)` → `GET /buddies/{buddyId}/dashboard`
  - `fetchPlaybooks(options)` → `GET /playbooks`
  - `postAssessShift(shiftId, input, options)` → `POST /shifts/{shiftId}/assess`
  - `postAdaptPlan(shiftId, payload, options)` → `POST /shifts/{shiftId}/adapt`

`ApiClientOptions`: `{ baseUrl?: string; fetchImpl?: typeof fetch; authToken?: string; timeoutMs?: number }`. When `authToken` is provided, requests send `Authorization: Bearer <token>`.

---

## 7. Environment Variables

Defined in `.env.example` (`.env*` files are gitignored; no secrets are stored in the repository):

| Variable | Required | Format | Default / Behaviour |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Optional | Absolute `http://` or `https://` URL, no trailing slash (e.g. `https://<api-id>.execute-api.<region>.amazonaws.com/<stage>`) | Empty `""` runs strictly in local IndexedDB mode. Invalid URLs report `api_misconfigured` without losing queued data. |

Never place AWS access keys, secret keys, or private credentials in `VITE_*` variables — Vite embeds them into client bundles.

---

## 8. Running the Frontend Locally Without AWS

```bash
# Install dependencies (repo includes bun.lock; npm install also works)
npm install

# Start development server on http://localhost:3000
# Leave VITE_API_BASE_URL unset or empty for local IndexedDB mode
npm run dev

# Run all 27 unit/regression tests
npm test

# Type-check
npm run lint

# Build production bundle + service worker into dist/
npm run build

# Preview production build locally (to inspect service worker & offline behaviour)
npm run preview
```

---

## 9. Backend Integration Requirements & Endpoint Summary

See [`docs/API_CONTRACT.md`](API_CONTRACT.md) for full request/response schemas and headers.

| Method & Path | Frontend Usage | Required Success Response |
| --- | --- | --- |
| `POST /workers` | Sync queue | `200`/`201` saved `WorkerProfile` |
| `GET /workers/{workerId}` | Contract parity (no frontend helper yet) | `200` `WorkerProfile` (`404` if missing) |
| `POST /shifts` | Sync queue | `200`/`201` saved `ShiftRecord` (`409` without `IDEMPOTENT_REPLAY` on version conflict) |
| `GET /shifts/{shiftId}` | Contract parity (no frontend helper yet) | `200` `ShiftRecord` (`404` if missing) |
| `POST /shifts/{shiftId}/checkins` | Sync queue (`Idempotency-Key` required) | `201` `{ checkin, plan }`; `409` with exact `IDEMPOTENT_REPLAY` JSON + matching `idempotencyKey` on replay |
| `POST /shifts/{shiftId}/assess` | `postAssessShift` (exported) | `200` `ShiftAssessment` (`400` on invalid input) |
| `POST /shifts/{shiftId}/adapt` | `postAdaptPlan` (exported) | `200` `ShiftPlan` (`400` on invalid input) |
| `GET /buddies/{buddyId}/dashboard` | `fetchBuddyDashboard` (exported) | `200` `{ workers, followups }` filtered by all 4 consent flags |
| `POST /followups/{followupId}/acknowledge` | Sync queue (`buildAcknowledgeFollowupPayload` sends `buddyName`, **not** `acknowledgedBy`) | `200` updated `FollowupRecord` (`400` invalid action/missing `buddyName`; `409` duplicate unless `allowUpdate: true`) |
| `GET /playbooks` | `fetchPlaybooks` (exported) | `200` `{ playbooks: Playbook[] }` |

### Existing `aws/` Notes for Backend Developer (Untouched by Frontend)

- Bundle/copy `src/agent/` into `aws/src/` (`aws/src/handler.mjs` currently imports `../../src/agent/index.js` outside `CodeUri: ./src`).
- Add `aws/src/package.json` for AWS SDK v3 dependencies (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-s3`).
- Reconcile `aws/amplify.yml` (`npm ci`) with the repo lockfile (`bun.lock`, no `package-lock.json`).
- Add API Gateway authorizers and tenant/role authorization checks.
- Return `400` (not `500`) for agent validation errors.
- Deduplicate `POST /shifts/{shiftId}/checkins` by `idempotencyKey` (not solely `checkinId`) and return the strict `409` `IDEMPOTENT_REPLAY` payload with matching `idempotencyKey`.
- Replace `ScanCommand` on `WORKERS_TABLE` in `GET /buddies/{buddyId}/dashboard` with a GSI query by `buddyId`, and enforce all 4 consent flags including `allowOverdueFollowup`.
- Configure CORS allowing `Content-Type`, `Idempotency-Key`, and `Authorization`, and restrict `ALLOWED_ORIGIN` to the hosted frontend origin.

---

## 10. Known Limitations & Unverified Items

- **No auth/session UI:** `syncClient.ts` supports `Authorization: Bearer <token>`, but `App.tsx` does not yet acquire or pass an auth token.
- **Direct API helpers not yet wired to UI:** `fetchBuddyDashboard`, `fetchPlaybooks`, `postAssessShift`, and `postAdaptPlan` are exported and unit-tested with mocked `fetch`, not called during normal UI navigation yet.
- **No manual browser/device/AWS testing performed in this environment:** Verify PWA install, offline reload, IndexedDB reload persistence, keyboard/screen-reader accessibility, external official playbook URLs, and live CORS/sync against the deployed AWS stage before production launch.
- **Sample defaults:** `WorkerOnboardingScreen` and `OverdueFollowupScreen` default buddy fields to sample contact `Kavita Nair` / `buddy_sample_01`.
- **Partial localization:** `src/services/i18n.ts` translates `actionPlan` and `offlineNote` in English, Hindi, and Telugu; remaining screen copy and playbooks are English.
- **Bundle chunk size:** Vite reports `dist/assets/index-*.js` at ~632 kB (non-blocking warning; code splitting not applied).
- **Asset copy plugin:** `LandingPage.tsx` references `/src/assets/images/...jpg` via root-relative paths backed by the `copy-unbundled-src-assets` plugin in `vite.config.ts` (keep hosting at site root `/` unless converted to ES imports).
- **Unused starter dependencies:** `package.json` still retains `@google/genai`, `express`, and `dotenv` from the initial workspace template (not imported by the app).
