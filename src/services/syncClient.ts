import { localDb } from './db.ts';
import type {
  CheckinRecord,
  Playbook,
  ShiftAssessment,
  ShiftPlan,
  SyncQueueItem,
} from '../agent/index.js';

const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
const PERMANENT_HTTP_STATUSES = new Set([400, 401, 403, 404, 405, 422]);

let activeFlushPromise: Promise<FlushSyncResult> | null = null;

/**
 * Modular API client & offline sync queue adapter for the AWS REST backend.
 * Reads VITE_API_BASE_URL when available in Vite builds. When not configured or
 * invalid, records remain safely persisted in IndexedDB and are never marked delivered.
 */
function readEnvApiBaseUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (metaEnv?.VITE_API_BASE_URL || '').trim();
}

export interface ApiBaseUrlValidation {
  configured: boolean;
  valid: boolean;
  normalizedUrl: string;
  error?: string;
}

export function validateApiBaseUrl(baseUrl?: string): ApiBaseUrlValidation {
  const raw = (baseUrl !== undefined ? baseUrl : readEnvApiBaseUrl()).trim();
  if (!raw) {
    return { configured: false, valid: false, normalizedUrl: '' };
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        configured: true,
        valid: false,
        normalizedUrl: '',
        error: `Invalid VITE_API_BASE_URL protocol "${parsed.protocol}". Expected https:// or http://.`,
      };
    }
    return {
      configured: true,
      valid: true,
      normalizedUrl: raw.replace(/\/+$/, ''),
    };
  } catch {
    return {
      configured: true,
      valid: false,
      normalizedUrl: '',
      error: `Invalid VITE_API_BASE_URL "${raw}". Provide a valid absolute HTTP(S) URL with no trailing slash.`,
    };
  }
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  authToken?: string;
  timeoutMs?: number;
}

export interface AcknowledgeFollowupPayload {
  buddyName: string;
  actionTaken: string;
  outcomeNote?: string;
  acknowledgedAt?: string;
  allowUpdate?: boolean;
}

export interface FlushSyncResult {
  syncedCount: number;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  mode: 'synced' | 'offline' | 'aws_not_configured' | 'api_misconfigured' | 'conflict' | 'permanent_error';
  errorMessage?: string;
}

export function buildAcknowledgeFollowupPayload(params: {
  buddyName: string;
  actionTaken: string;
  outcomeNote?: string;
  acknowledgedAt?: string | null;
  allowUpdate?: boolean;
}): AcknowledgeFollowupPayload {
  const payload: AcknowledgeFollowupPayload = {
    buddyName: params.buddyName.trim(),
    actionTaken: params.actionTaken,
  };
  if (params.outcomeNote !== undefined) {
    payload.outcomeNote = params.outcomeNote.trim().slice(0, 280);
  }
  if (params.acknowledgedAt) {
    payload.acknowledgedAt = params.acknowledgedAt;
  }
  if (params.allowUpdate === true) {
    payload.allowUpdate = true;
  }
  return payload;
}

export function isAwsBackendConfigured(baseUrl?: string): boolean {
  return validateApiBaseUrl(baseUrl).valid;
}

export function getAwsEndpointLabel(baseUrl?: string): string {
  const check = validateApiBaseUrl(baseUrl);
  if (!check.configured) return 'Not deployed (local IndexedDB mode)';
  if (!check.valid) return `Misconfigured (${check.error})`;
  return check.normalizedUrl;
}

function buildHeaders(options?: { idempotencyKey?: string; authToken?: string }): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options?.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }
  if (options?.authToken) {
    headers.Authorization = `Bearer ${options.authToken}`;
  }
  return headers;
}

async function safeParseJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const data = await response.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function requireValidApiBaseUrl(baseUrl?: string): string {
  const check = validateApiBaseUrl(baseUrl);
  if (!check.configured) {
    throw new Error('AWS API base URL is not configured.');
  }
  if (!check.valid) {
    throw new Error(check.error || 'AWS API base URL is invalid.');
  }
  return check.normalizedUrl;
}

/**
 * Only treats HTTP 409 as already-synced when the server explicitly confirms
 * the exact same idempotent operation was previously processed with a matching idempotencyKey.
 */
function isConfirmedIdempotentReplay(
  body: Record<string, unknown> | null,
  expectedKey: string
): boolean {
  if (!body) return false;
  const confirmedFlag =
    body.code === 'IDEMPOTENT_REPLAY' ||
    body.idempotentDuplicate === true ||
    body.status === 'duplicate_processed';
  if (!confirmedFlag) return false;
  return body.idempotencyKey === expectedKey;
}

async function markLocalEntitySynced(
  entityType: SyncQueueItem['entityType'],
  entityId: string
): Promise<void> {
  if (entityType === 'shift') {
    const shift = await localDb.getShiftById(entityId);
    if (shift) await localDb.saveShift({ ...shift, syncStatus: 'synced' });
  } else if (entityType === 'checkin') {
    const checkin = await localDb.getCheckinById(entityId);
    if (checkin) await localDb.saveCheckin({ ...checkin, syncStatus: 'synced' });
  } else if (entityType === 'followup') {
    const followup = await localDb.getFollowupById(entityId);
    if (followup) await localDb.saveFollowup({ ...followup, syncStatus: 'synced' });
  }
}

async function runFlushSyncQueue(
  isOnline: boolean,
  options: ApiClientOptions
): Promise<FlushSyncResult> {
  const urlCheck = validateApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_REQUEST_TIMEOUT_MS;

  const queue = await localDb.getSyncQueue();
  const initialConflicts = queue.filter((q) => q.status === 'conflict').length;
  const initialFailed = queue.filter((q) => q.status === 'failed').length;

  if (!urlCheck.configured) {
    return {
      syncedCount: 0,
      pendingCount: queue.length,
      conflictCount: initialConflicts,
      failedCount: initialFailed,
      mode: 'aws_not_configured',
    };
  }

  if (!urlCheck.valid) {
    return {
      syncedCount: 0,
      pendingCount: queue.length,
      conflictCount: initialConflicts,
      failedCount: initialFailed,
      mode: 'api_misconfigured',
      errorMessage: urlCheck.error,
    };
  }

  if (queue.length === 0) {
    return {
      syncedCount: 0,
      pendingCount: 0,
      conflictCount: 0,
      failedCount: 0,
      mode: isOnline ? 'synced' : 'offline',
    };
  }

  if (!isOnline) {
    return {
      syncedCount: 0,
      pendingCount: queue.length,
      conflictCount: initialConflicts,
      failedCount: initialFailed,
      mode: 'offline',
    };
  }

  const apiBaseUrl = urlCheck.normalizedUrl;
  let syncedCount = 0;
  let lastError: string | undefined;

  for (const item of queue) {
    // Do not silently retry unresolved conflicts or permanent HTTP errors automatically.
    if (item.status === 'conflict' || item.status === 'failed') {
      continue;
    }

    const attemptAt = new Date().toISOString();
    const attempts = (item.attempts || 0) + 1;

    try {
      const response = await fetchWithTimeout(
        fetchFn,
        `${apiBaseUrl}${item.endpoint}`,
        {
          method: item.method,
          headers: buildHeaders({
            idempotencyKey: item.idempotencyKey,
            authToken: options.authToken,
          }),
          body: JSON.stringify(item.payload),
        },
        timeoutMs
      );

      if (response.ok) {
        await markLocalEntitySynced(item.entityType, item.entityId);
        await localDb.removeSyncItem(item.queueId);
        syncedCount += 1;
        continue;
      }

      if (response.status === 409) {
        const body = await safeParseJson(response);
        if (isConfirmedIdempotentReplay(body, item.idempotencyKey)) {
          await markLocalEntitySynced(item.entityType, item.entityId);
          await localDb.removeSyncItem(item.queueId);
          syncedCount += 1;
          continue;
        }

        const msg =
          typeof body?.error === 'string' && body.error.trim()
            ? body.error
            : `Conflict (HTTP 409) for ${item.endpoint}; preserved for review.`;
        lastError = msg;
        await localDb.enqueueSync({
          ...item,
          status: 'conflict',
          errorKind: 'conflict',
          httpStatus: 409,
          conflictDetectedAt: item.conflictDetectedAt || attemptAt,
          attempts,
          lastAttemptAt: attemptAt,
          lastError: msg,
        });
        continue;
      }

      const errBody = await safeParseJson(response);
      const serverMsg =
        typeof errBody?.error === 'string' && errBody.error.trim() ? errBody.error.trim() : '';

      if (PERMANENT_HTTP_STATUSES.has(response.status)) {
        const msg = serverMsg
          ? `Permanent error (HTTP ${response.status}): ${serverMsg}`
          : `Permanent sync error (HTTP ${response.status}) for ${item.endpoint}; requires review before retry.`;
        lastError = msg;
        await localDb.enqueueSync({
          ...item,
          status: 'failed',
          errorKind: 'permanent_http',
          httpStatus: response.status,
          attempts,
          lastAttemptAt: attemptAt,
          lastError: msg,
        });
        continue;
      }

      // 408, 429, 5xx are retryable server/transient errors.
      const msg = serverMsg
        ? `Retryable sync error (HTTP ${response.status}): ${serverMsg}`
        : `Sync HTTP ${response.status} for ${item.endpoint}; will retry when available.`;
      lastError = msg;
      await localDb.enqueueSync({
        ...item,
        status: 'awaiting_sync',
        errorKind: 'retryable',
        httpStatus: response.status,
        attempts,
        lastAttemptAt: attemptAt,
        lastError: msg,
      });
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === 'AbortError' || /abort/i.test(err.message));
      const msg = isTimeout
        ? `Request timed out after ${timeoutMs}ms; record stays queued safely on device.`
        : 'Network request failed; records stay queued safely on device.';
      lastError = msg;
      await localDb.enqueueSync({
        ...item,
        status: 'awaiting_sync',
        errorKind: 'retryable',
        attempts,
        lastAttemptAt: attemptAt,
        lastError: msg,
      });
    }
  }

  const remaining = await localDb.getSyncQueue();
  const conflictCount = remaining.filter((q) => q.status === 'conflict').length;
  const failedCount = remaining.filter((q) => q.status === 'failed').length;
  const retryableCount = remaining.length - conflictCount - failedCount;

  let mode: FlushSyncResult['mode'] = 'synced';
  if (remaining.length > 0) {
    if (retryableCount > 0) {
      mode = 'offline';
    } else if (conflictCount > 0) {
      mode = 'conflict';
    } else {
      mode = 'permanent_error';
    }
  }

  return {
    syncedCount,
    pendingCount: remaining.length,
    conflictCount,
    failedCount,
    mode,
    errorMessage: lastError,
  };
}

export async function flushSyncQueue(
  isOnline: boolean,
  options: ApiClientOptions = {}
): Promise<FlushSyncResult> {
  if (activeFlushPromise) {
    return activeFlushPromise;
  }
  activeFlushPromise = runFlushSyncQueue(isOnline, options).finally(() => {
    activeFlushPromise = null;
  });
  return activeFlushPromise;
}

export async function queueRecordForSync(params: {
  entityType: SyncQueueItem['entityType'];
  entityId: string;
  endpoint: string;
  method?: 'POST' | 'PUT';
  payload: unknown;
  idempotencyKey: string;
  isOnline: boolean;
}): Promise<SyncQueueItem> {
  const queueId = `q_${params.entityType}_${params.entityId}`;
  const existing = await localDb.getSyncItemById(queueId);
  const nowIso = new Date().toISOString();

  // Never silently overwrite an unresolved conflict; preserve its metadata and stash newer payload.
  if (existing && existing.status === 'conflict') {
    const preserved: SyncQueueItem = {
      ...existing,
      pendingPayload: params.payload,
      updatedAt: nowIso,
    };
    await localDb.enqueueSync(preserved);
    return preserved;
  }

  // Immutable check-ins keep their initial idempotencyKey.
  const idempotencyKey =
    existing && params.entityType === 'checkin'
      ? existing.idempotencyKey
      : params.idempotencyKey;

  const item: SyncQueueItem = {
    queueId,
    entityType: params.entityType,
    entityId: params.entityId,
    endpoint: params.endpoint,
    method: params.method || 'POST',
    payload: params.payload,
    idempotencyKey,
    status: params.isOnline ? 'pending_aws_setup' : 'awaiting_sync',
    attempts: existing?.attempts || 0,
    lastError: undefined,
    errorKind: undefined,
    httpStatus: undefined,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await localDb.enqueueSync(item);
  return item;
}

/**
 * Explicitly approves retrying a conflicted or permanently failed queue item.
 */
export async function retrySyncItem(
  queueId: string,
  options: { usePendingPayload?: boolean; newIdempotencyKey?: string } = {}
): Promise<SyncQueueItem | null> {
  const existing = await localDb.getSyncItemById(queueId);
  if (!existing) return null;

  const hasPending = options.usePendingPayload && existing.pendingPayload !== undefined;
  const resolved: SyncQueueItem = {
    ...existing,
    payload: hasPending ? existing.pendingPayload : existing.payload,
    pendingPayload: undefined,
    idempotencyKey: options.newIdempotencyKey || existing.idempotencyKey,
    status: 'awaiting_sync',
    errorKind: undefined,
    httpStatus: undefined,
    conflictDetectedAt: undefined,
    lastError: undefined,
    updatedAt: new Date().toISOString(),
  };
  await localDb.enqueueSync(resolved);
  return resolved;
}

/**
 * Explicitly removes a conflicted or failed queue item after user confirmation.
 */
export async function discardSyncItem(queueId: string): Promise<void> {
  await localDb.removeSyncItem(queueId);
}

// --- Modular REST client methods matching docs/API_CONTRACT.md ---

export async function fetchBuddyDashboard(
  buddyId: string,
  options: ApiClientOptions = {}
): Promise<unknown> {
  const apiBaseUrl = requireValidApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_REQUEST_TIMEOUT_MS;
  const response = await fetchWithTimeout(
    fetchFn,
    `${apiBaseUrl}/buddies/${encodeURIComponent(buddyId)}/dashboard`,
    {
      method: 'GET',
      headers: buildHeaders({ authToken: options.authToken }),
    },
    timeoutMs
  );
  if (!response.ok) {
    throw new Error(`Dashboard request failed (HTTP ${response.status}).`);
  }
  return response.json();
}

export async function fetchPlaybooks(
  options: ApiClientOptions = {}
): Promise<{ playbooks: Playbook[] }> {
  const apiBaseUrl = requireValidApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_REQUEST_TIMEOUT_MS;
  const response = await fetchWithTimeout(
    fetchFn,
    `${apiBaseUrl}/playbooks`,
    {
      method: 'GET',
      headers: buildHeaders({ authToken: options.authToken }),
    },
    timeoutMs
  );
  if (!response.ok) {
    throw new Error(`Playbooks request failed (HTTP ${response.status}).`);
  }
  return response.json() as Promise<{ playbooks: Playbook[] }>;
}

export async function postAssessShift(
  shiftId: string,
  input: Record<string, unknown>,
  options: ApiClientOptions = {}
): Promise<ShiftAssessment> {
  const apiBaseUrl = requireValidApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_REQUEST_TIMEOUT_MS;
  const response = await fetchWithTimeout(
    fetchFn,
    `${apiBaseUrl}/shifts/${encodeURIComponent(shiftId)}/assess`,
    {
      method: 'POST',
      headers: buildHeaders({ authToken: options.authToken }),
      body: JSON.stringify(input),
    },
    timeoutMs
  );
  if (!response.ok) {
    throw new Error(`Assess request failed (HTTP ${response.status}).`);
  }
  return response.json() as Promise<ShiftAssessment>;
}

export async function postAdaptPlan(
  shiftId: string,
  payload: { currentPlan: ShiftPlan; checkin: CheckinRecord },
  options: ApiClientOptions = {}
): Promise<ShiftPlan> {
  const apiBaseUrl = requireValidApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl || globalThis.fetch;
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_REQUEST_TIMEOUT_MS;
  const response = await fetchWithTimeout(
    fetchFn,
    `${apiBaseUrl}/shifts/${encodeURIComponent(shiftId)}/adapt`,
    {
      method: 'POST',
      headers: buildHeaders({ authToken: options.authToken }),
      body: JSON.stringify(payload),
    },
    timeoutMs
  );
  if (!response.ok) {
    throw new Error(`Adapt request failed (HTTP ${response.status}).`);
  }
  return response.json() as Promise<ShiftPlan>;
}
