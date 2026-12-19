# ShiftShield REST API Contract

This document defines the exact HTTP contract expected by the frontend sync adapter (`src/services/syncClient.ts`) when `VITE_API_BASE_URL` is configured.

Base URL format: `https://<api-id>.execute-api.<region>.amazonaws.com/<stage>` (no trailing slash).

## Common Headers

- `Content-Type: application/json`
- `Idempotency-Key: <string>` — sent on all mutating queue requests (`POST` / `PUT`).
- `Authorization: Bearer <token>` — sent whenever an `authToken` is passed to the API client. Backend must enforce auth and tenant/role access checks on every protected route.

## Error & Conflict Semantics

Return JSON error bodies: `{ "error": "Human-readable message", "code": "OPTIONAL_CODE" }`.

Standard status codes handled by `src/services/syncClient.ts`:
- `200` / `201`: Success. Frontend removes the item from IndexedDB `syncQueue` and updates local `syncStatus` to `"synced"` (for `shift`, `checkin`, and `followup`).
- `400`, `401`, `403`, `404`, `405`, `422`: **Permanent HTTP errors.** Frontend preserves the queue item with `status: "failed"`, `errorKind: "permanent_http"`, `httpStatus`, `attempts`, `lastAttemptAt`, and `lastError`, skips auto-retry on subsequent flushes, and surfaces it in **History & settings** for explicit **Retry** or **Dismiss**. Do not return `500` for validation errors.
- `409`: **Strict idempotency rule:**
  - The frontend treats `409` as **already synchronised** *only* when the JSON response explicitly confirms the exact same idempotent operation was previously processed **and** returns a matching `idempotencyKey`:
    ```json
    {
      "code": "IDEMPOTENT_REPLAY",
      "idempotentDuplicate": true,
      "idempotencyKey": "<must exactly equal request Idempotency-Key header>"
    }
    ```
    (`status: "duplicate_processed"` is also accepted as the confirmation flag, still requiring exact `idempotencyKey` equality.)
  - Any other `409` (version mismatch, missing or mismatched `idempotencyKey`, duplicate acknowledgement without replay confirmation, generic conflict) is preserved in `syncQueue` with `status: "conflict"`, `errorKind: "conflict"`, `httpStatus: 409`, `conflictDetectedAt`, `attempts`, `lastAttemptAt`, and `lastError`. Subsequent local edits stash newer data under `pendingPayload` without overwriting conflict metadata or retrying.
- `408`, `429`, `5xx`, network error, or timeout (`timeoutMs`, default `10000` ms): **Retryable.** Frontend keeps the item queued with `status: "awaiting_sync"`, `errorKind: "retryable"`, incremented `attempts`, `lastAttemptAt`, and `lastError`.

Concurrent `flushSyncQueue` calls are coalesced onto a single in-flight promise.

---

## Consent & Privacy Enforcement (Server-Side Mandatory)

Backend endpoints returning worker/buddy data must enforce all four worker consent flags:

1. `shareShiftStatus === false`: Omit worker from buddy dashboard and reject follow-up creation (`created: false`, `code: "consent_shift_status_disabled"`). Omit existing follow-ups for that worker from dashboard responses.
2. `allowOverdueFollowup === false`: Do not create or return overdue follow-up tasks (`code: "consent_overdue_followup_disabled"`). Buddy dashboard must also return no check-in details, symptoms, clothing status, or notes for that worker.
3. `shareCheckinDetails === false`: Withhold `clothingCondition`, `reviewStatus`, `symptoms`, and `missingResources`; return `{ "createdAt": "...", "detailsWithheldByConsent": true }`.
4. `sharePersonalNotes === false`: Always return `note: null` even if `shareCheckinDetails === true`.

---

## Endpoints

### 1. `POST /workers`
Creates or updates a worker profile (called via sync queue on onboarding save, gear updates at shift start, consent updates, and language changes).
- `Idempotency-Key` examples: `wrk_<workerId>_<updatedAt>`, `wrk_<workerId>_gear_<iso>`, `wrk_<workerId>_consent_<iso>`, `wrk_<workerId>_lang_<iso>`.
- Request body: `WorkerProfile`:
  - `workerId`, `displayName`, `workCategory`, `typicalStartTime`, `typicalEndTime`, `typicalOutdoorHours`, `availableGear`, `shelterAccess`, `buddyName`, `buddyContactLabel`, `buddyId`, `preferredLanguage` (`"en" | "hi" | "te"`), `consent` (`{ shareShiftStatus, shareCheckinDetails, sharePersonalNotes, allowOverdueFollowup }`), `updatedAt`, optional `isSample`.
- Response `200`/`201`: Saved `WorkerProfile`.

### 2. `GET /workers/{workerId}`
Returns a single worker profile scoped to the authenticated owner (or authorized admin).
- Note: Contract endpoint for backend parity; no dedicated `GET` helper is currently exported in `src/services/syncClient.ts`.
- Response `200`: `WorkerProfile`. `404` if not found.

### 3. `POST /shifts`
Creates or updates a shift record (called via sync queue on shift start, prior active shift auto-completion, action toggle, and shift finish).
- `Idempotency-Key` examples: `shf_<shiftId>`, `shf_<shiftId>_actions_<actionId>_<ts>`, `shf_<shiftId>_completed`, `shf_<shiftId>_completed_<iso>`.
- Request body: `ShiftRecord`:
  - `shiftId`, `workerId`, `workerName`, `workCategory`, `startTime`, `endTime`, `outdoorHours`, `perceivedCold`, `windLevel`, `moisture`, `visibility`, `shelterAccess`, `hasBuddy`, `checkInIntervalMin`, `gearState`, `status` (`"planned" | "active" | "completed"`), `createdAt`, `startedAt`, `endedAt`, `assessment`, `readiness`, `plan`, `syncStatus`, optional `isSample`.
- Note: Use optimistic concurrency / version checks to avoid silently overwriting newer server revisions. Return `409` **without** `IDEMPOTENT_REPLAY` on real version conflicts.
- Response `200`/`201`: Saved `ShiftRecord`.

### 4. `GET /shifts/{shiftId}`
Returns a single shift record scoped to authorized caller.
- Note: Contract endpoint for backend parity; no dedicated `GET` helper is currently exported in `src/services/syncClient.ts`.
- Response `200`: `ShiftRecord`. `404` if not found.

### 5. `POST /shifts/{shiftId}/checkins`
Records a worker check-in and returns the adapted safety plan.
- Required header: `Idempotency-Key` (frontend preserves initial `checkin.idempotencyKey`, e.g. `idem_<checkinId>`).
- Backend must deduplicate by `idempotencyKey` (not solely `checkinId`). Return `409` with `{ "code": "IDEMPOTENT_REPLAY", "idempotentDuplicate": true, "idempotencyKey": "<exact header>" }` on replay.
- Request body: `CheckinRecord`:
  - `checkinId`, `idempotencyKey`, `shiftId`, `workerId`, `createdAt`, `feeling` (`"comfortable" | "chilly" | "very_cold"`), `clothingCondition` (`"dry" | "damp" | "wet"`), `shelterAvailable` (`"yes" | "no" | "temporary"`), `symptoms` (`string[]`), `missingResources` (`string[]`), `note` (`string`, max 280 chars), `reviewStatus`, `syncStatus`, `recordedOffline`, `disclaimer`.
- Response `201`: `{ "checkin": CheckinRecord, "plan": ShiftPlan }`.

### 6. `POST /shifts/{shiftId}/assess`
Runs deterministic `assess_shift_conditions` server-side.
- Frontend helper: `postAssessShift(shiftId, input, options)` in `src/services/syncClient.ts` (exported, not yet wired into `src/App.tsx`).
- Request body: Partial shift condition fields (`workCategory`, `startTime`, `endTime`, `outdoorHours`, `perceivedCold`, `windLevel`, `moisture`, `visibility`, `shelterAccess`, `hasBuddy`).
- Response `200`: `ShiftAssessment`. `400` on invalid input.

### 7. `POST /shifts/{shiftId}/adapt`
Runs deterministic `adapt_plan_from_checkin` server-side using S3 playbooks.
- Frontend helper: `postAdaptPlan(shiftId, payload, options)` in `src/services/syncClient.ts` (exported, not yet wired into `src/App.tsx`).
- Request body: `{ "currentPlan": ShiftPlan, "checkin": CheckinRecord }`.
- Response `200`: Updated `ShiftPlan`. `400` on invalid input.

### 8. `GET /buddies/{buddyId}/dashboard`
Returns consented workers assigned to `buddyId`, active shift summary, overdue stage evaluation, consent-filtered last check-in, and follow-ups.
- Frontend helper: `fetchBuddyDashboard(buddyId, options)` in `src/services/syncClient.ts` (exported, not yet wired into `src/App.tsx`).
- Must filter strictly by `consent.shareShiftStatus`, `consent.allowOverdueFollowup`, `consent.shareCheckinDetails`, and `consent.sharePersonalNotes`.
- Response `200`: `{ "workers": [...], "followups": [...] }`.

### 9. `POST /followups/{followupId}/acknowledge`
Logs buddy/supervisor acknowledgement and action taken.
- `Idempotency-Key` format: `ack_<followupId>_<acknowledgedAt>`.
- Request body (built by `buildAcknowledgeFollowupPayload` in `src/services/syncClient.ts`):
  ```json
  {
    "buddyName": "string",
    "actionTaken": "sent_message | called_worker | spoke_with_worker | contacted_supervisor | checked_shelter_break | called_emergency_112",
    "outcomeNote": "string (optional, max 280 chars)",
    "acknowledgedAt": "ISO-8601 string (optional)",
    "allowUpdate": false
  }
  ```
  Note: `acknowledgedBy` is stored locally on `FollowupRecord` in IndexedDB and is **not** sent in the HTTP request body.
- Reject invalid `actionTaken` values or missing `buddyName` with `400`. Reject duplicate acknowledgement (unless `allowUpdate: true`) with `409` (without `IDEMPOTENT_REPLAY`, unless it is an exact replay of the same `Idempotency-Key`).
- Response `200`: Updated `FollowupRecord`.

### 10. `GET /playbooks`
Returns versioned bundled safety playbooks from S3.
- Frontend helper: `fetchPlaybooks(options)` in `src/services/syncClient.ts` (exported, not yet wired into `src/App.tsx`).
- Response `200`: `{ "playbooks": Playbook[] }`.

---

## Frontend Integration Note

When the backend is deployed, set `VITE_API_BASE_URL` in the frontend environment (HTTP or HTTPS, no trailing slash). Invalid URLs produce an explicit `api_misconfigured` status without discarding queued records. All frontend client methods live in `src/services/syncClient.ts`. See [`docs/FRONTEND_HANDOFF.md`](FRONTEND_HANDOFF.md) for the full architecture and handoff checklist.
