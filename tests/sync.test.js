import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../src/services/db.ts';
import {
  buildAcknowledgeFollowupPayload,
  discardSyncItem,
  fetchBuddyDashboard,
  fetchPlaybooks,
  flushSyncQueue,
  queueRecordForSync,
  retrySyncItem,
  validateApiBaseUrl,
} from '../src/services/syncClient.ts';
import { record_worker_checkin } from '../src/agent/index.js';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('Scenario 9: offline check-in queues locally and syncs to synced status on reconnect', async () => {
  await localDb.clearAll();
  const checkin = record_worker_checkin({
    checkinId: 'chk_sync_01',
    shiftId: 'shf_sync_01',
    workerId: 'wrk_sync_01',
    feeling: 'chilly',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
    isOnline: false,
  });

  await localDb.saveCheckin(checkin);
  await queueRecordForSync({
    entityType: 'checkin',
    entityId: checkin.checkinId,
    endpoint: `/shifts/${checkin.shiftId}/checkins`,
    payload: checkin,
    idempotencyKey: checkin.idempotencyKey,
    isOnline: false,
  });

  // Unconfigured backend leaves record untouched
  const noBackend = await flushSyncQueue(true, { baseUrl: '' });
  assert.equal(noBackend.mode, 'aws_not_configured');
  assert.equal(noBackend.pendingCount, 1);
  assert.equal((await localDb.getCheckinById(checkin.checkinId)).syncStatus, 'awaiting_sync');

  // Reconnect with mocked AWS API Gateway returning 201
  const seenHeaders = [];
  const synced = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    authToken: 'test-token',
    fetchImpl: async (_url, init) => {
      seenHeaders.push(init.headers);
      return jsonResponse(201, { checkin });
    },
  });

  assert.equal(synced.mode, 'synced');
  assert.equal(synced.syncedCount, 1);
  assert.equal(synced.pendingCount, 0);
  assert.equal(seenHeaders[0]['Idempotency-Key'], 'idem_chk_sync_01');
  assert.equal(seenHeaders[0].Authorization, 'Bearer test-token');
  assert.equal((await localDb.getCheckinById(checkin.checkinId)).syncStatus, 'synced');
});

test('HTTP 409 is treated as synced only when server confirms matching idempotent replay', async () => {
  await localDb.clearAll();
  const checkin = record_worker_checkin({
    checkinId: 'chk_replay_01',
    shiftId: 'shf_r1',
    workerId: 'wrk_1',
    isOnline: false,
  });
  await localDb.saveCheckin(checkin);
  await queueRecordForSync({
    entityType: 'checkin',
    entityId: checkin.checkinId,
    endpoint: '/shifts/shf_r1/checkins',
    payload: checkin,
    idempotencyKey: checkin.idempotencyKey,
    isOnline: false,
  });

  const replayResult = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async () =>
      jsonResponse(409, {
        code: 'IDEMPOTENT_REPLAY',
        idempotentDuplicate: true,
        idempotencyKey: checkin.idempotencyKey,
      }),
  });

  assert.equal(replayResult.mode, 'synced');
  assert.equal(replayResult.syncedCount, 1);
  assert.equal(replayResult.conflictCount, 0);
  assert.equal((await localDb.getCheckinById(checkin.checkinId)).syncStatus, 'synced');
});

test('Unrelated HTTP 409 conflict stays queued as conflict and is not silently discarded', async () => {
  await localDb.clearAll();
  const shift = {
    shiftId: 'shf_conflict_01',
    workerId: 'wrk_1',
    syncStatus: 'awaiting_sync',
  };
  await localDb.saveShift(shift);
  await queueRecordForSync({
    entityType: 'shift',
    entityId: shift.shiftId,
    endpoint: '/shifts',
    payload: shift,
    idempotencyKey: 'shf_conflict_key',
    isOnline: false,
  });

  const result = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async () =>
      jsonResponse(409, { error: 'Version mismatch on shift record.' }),
  });

  assert.equal(result.mode, 'conflict');
  assert.equal(result.syncedCount, 0);
  assert.equal(result.conflictCount, 1);
  const queued = await localDb.getSyncItemById('q_shift_shf_conflict_01');
  assert.equal(queued.status, 'conflict');
  assert.equal(queued.attempts, 1);
  assert.match(queued.lastError, /Version mismatch/i);
  assert.equal((await localDb.getShiftById(shift.shiftId)).syncStatus, 'awaiting_sync');

  // Subsequent flush must not auto-retry an unresolved conflict item
  let retried = false;
  const secondPass = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async () => {
      retried = true;
      return jsonResponse(200, {});
    },
  });
  assert.equal(retried, false);
  assert.equal(secondPass.conflictCount, 1);
});

test('HTTP 409 with mismatched idempotencyKey is treated as unresolved conflict', async () => {
  await localDb.clearAll();
  const checkin = record_worker_checkin({
    checkinId: 'chk_mismatch_01',
    shiftId: 'shf_m1',
    workerId: 'wrk_1',
    isOnline: false,
  });
  await localDb.saveCheckin(checkin);
  await queueRecordForSync({
    entityType: 'checkin',
    entityId: checkin.checkinId,
    endpoint: '/shifts/shf_m1/checkins',
    payload: checkin,
    idempotencyKey: checkin.idempotencyKey,
    isOnline: false,
  });

  const result = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async () =>
      jsonResponse(409, {
        code: 'IDEMPOTENT_REPLAY',
        idempotencyKey: 'different_key_value',
      }),
  });

  assert.equal(result.conflictCount, 1);
  assert.equal(result.syncedCount, 0);
  assert.equal((await localDb.getCheckinById(checkin.checkinId)).syncStatus, 'awaiting_sync');
});

test('Network failure preserves queue item and increments retry attempts', async () => {
  await localDb.clearAll();
  const followup = { followupId: 'fup_net_01', syncStatus: 'awaiting_sync' };
  await localDb.saveFollowup(followup);
  await queueRecordForSync({
    entityType: 'followup',
    entityId: followup.followupId,
    endpoint: '/followups/fup_net_01/acknowledge',
    payload: followup,
    idempotencyKey: 'ack_fup_net_01',
    isOnline: true,
  });

  const result = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });

  assert.equal(result.mode, 'offline');
  assert.equal(result.pendingCount, 1);
  const queued = await localDb.getSyncItemById('q_followup_fup_net_01');
  assert.equal(queued.status, 'awaiting_sync');
  assert.equal(queued.attempts, 1);
  assert.ok(queued.lastAttemptAt);
});

test('Modular API client helpers attach Bearer auth header and parse JSON', async () => {
  const seen = [];
  const mockFetch = async (url, init) => {
    seen.push({ url, auth: init.headers.Authorization });
    if (url.includes('/dashboard')) return jsonResponse(200, { workers: [], followups: [] });
    return jsonResponse(200, { playbooks: [{ playbookId: 'PB-CW-001' }] });
  };

  const dash = await fetchBuddyDashboard('buddy_01', {
    baseUrl: 'https://api.example.test/prod',
    authToken: 'jwt_abc',
    fetchImpl: mockFetch,
  });
  const pbs = await fetchPlaybooks({
    baseUrl: 'https://api.example.test/prod',
    authToken: 'jwt_abc',
    fetchImpl: mockFetch,
  });

  assert.deepEqual(dash, { workers: [], followups: [] });
  assert.equal(pbs.playbooks[0].playbookId, 'PB-CW-001');
  assert.equal(seen[0].auth, 'Bearer jwt_abc');
  assert.equal(seen[1].auth, 'Bearer jwt_abc');
});

test('Follow-up acknowledgement sends buddyName payload matching API contract', async () => {
  await localDb.clearAll();
  const followup = {
    followupId: 'fup_ack_01',
    status: 'acknowledged',
    acknowledgedBy: 'Kavita Nair',
    acknowledgedAt: '2026-12-19T02:00:00.000Z',
    actionTaken: 'spoke_with_worker',
    outcomeNote: 'Confirmed warm shelter break.',
    syncStatus: 'pending_aws_setup',
  };
  await localDb.saveFollowup(followup);

  const contractPayload = buildAcknowledgeFollowupPayload({
    buddyName: 'Kavita Nair',
    actionTaken: 'spoke_with_worker',
    outcomeNote: 'Confirmed warm shelter break.',
    acknowledgedAt: followup.acknowledgedAt,
  });

  await queueRecordForSync({
    entityType: 'followup',
    entityId: followup.followupId,
    endpoint: `/followups/${followup.followupId}/acknowledge`,
    payload: contractPayload,
    idempotencyKey: `ack_${followup.followupId}_${followup.acknowledgedAt}`,
    isOnline: true,
  });

  let sentBody = null;
  const result = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async (_url, init) => {
      sentBody = JSON.parse(init.body);
      return jsonResponse(200, followup);
    },
  });

  assert.equal(result.mode, 'synced');
  assert.deepEqual(sentBody, {
    buddyName: 'Kavita Nair',
    actionTaken: 'spoke_with_worker',
    outcomeNote: 'Confirmed warm shelter break.',
    acknowledgedAt: '2026-12-19T02:00:00.000Z',
  });
  assert.equal('acknowledgedBy' in sentBody, false);
  assert.equal((await localDb.getFollowupById(followup.followupId)).syncStatus, 'synced');
});

test('Re-queueing an entity with unresolved conflict preserves metadata until explicitly resolved', async () => {
  await localDb.clearAll();
  const shiftV1 = { shiftId: 'shf_keep_conflict', status: 'active', syncStatus: 'awaiting_sync' };
  const shiftV2 = { shiftId: 'shf_keep_conflict', status: 'completed', syncStatus: 'awaiting_sync' };
  await localDb.saveShift(shiftV1);

  await queueRecordForSync({
    entityType: 'shift',
    entityId: shiftV1.shiftId,
    endpoint: '/shifts',
    payload: shiftV1,
    idempotencyKey: 'shf_v1',
    isOnline: true,
  });

  await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async () => jsonResponse(409, { error: 'Server revision is newer.' }),
  });

  const before = await localDb.getSyncItemById('q_shift_shf_keep_conflict');
  assert.equal(before.status, 'conflict');
  assert.equal(before.attempts, 1);
  assert.ok(before.conflictDetectedAt);

  // Subsequent local edit must NOT wipe conflict status, attempts, or lastError
  await queueRecordForSync({
    entityType: 'shift',
    entityId: shiftV2.shiftId,
    endpoint: '/shifts',
    payload: shiftV2,
    idempotencyKey: 'shf_v2',
    isOnline: true,
  });

  const after = await localDb.getSyncItemById('q_shift_shf_keep_conflict');
  assert.equal(after.status, 'conflict');
  assert.equal(after.attempts, 1);
  assert.equal(after.lastError, 'Server revision is newer.');
  assert.equal(after.conflictDetectedAt, before.conflictDetectedAt);
  assert.deepEqual(after.pendingPayload, shiftV2);

  // Explicit retry promotes pendingPayload and succeeds
  await retrySyncItem(after.queueId, { usePendingPayload: true });
  let retriedPayload = null;
  const retryRes = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async (_url, init) => {
      retriedPayload = JSON.parse(init.body);
      return jsonResponse(200, shiftV2);
    },
  });
  assert.equal(retryRes.mode, 'synced');
  assert.equal(retriedPayload.status, 'completed');

  // Explicit discard removes queued item cleanly
  await queueRecordForSync({
    entityType: 'shift',
    entityId: 'shf_discard',
    endpoint: '/shifts',
    payload: { shiftId: 'shf_discard' },
    idempotencyKey: 'shf_d',
    isOnline: true,
  });
  await discardSyncItem('q_shift_shf_discard');
  assert.equal(await localDb.getSyncItemById('q_shift_shf_discard'), null);
});

test('HTTP 409 IDEMPOTENT_REPLAY without matching idempotencyKey is held as conflict', async () => {
  await localDb.clearAll();
  const checkin = record_worker_checkin({
    checkinId: 'chk_no_key_409',
    shiftId: 'shf_nk',
    workerId: 'wrk_1',
    isOnline: false,
  });
  await localDb.saveCheckin(checkin);
  await queueRecordForSync({
    entityType: 'checkin',
    entityId: checkin.checkinId,
    endpoint: '/shifts/shf_nk/checkins',
    payload: checkin,
    idempotencyKey: checkin.idempotencyKey,
    isOnline: false,
  });

  const res = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async () => jsonResponse(409, { code: 'IDEMPOTENT_REPLAY', idempotentDuplicate: true }),
  });

  assert.equal(res.conflictCount, 1);
  assert.equal(res.syncedCount, 0);
  assert.equal((await localDb.getCheckinById(checkin.checkinId)).syncStatus, 'awaiting_sync');
});

test('Invalid API base URL reports api_misconfigured and preserves queue', async () => {
  await localDb.clearAll();
  assert.equal(validateApiBaseUrl('not-a-valid-url').valid, false);
  assert.equal(validateApiBaseUrl('ftp://example.test').valid, false);
  assert.equal(validateApiBaseUrl('https://api.example.test/prod/').normalizedUrl, 'https://api.example.test/prod');

  await queueRecordForSync({
    entityType: 'shift',
    entityId: 'shf_cfg',
    endpoint: '/shifts',
    payload: { shiftId: 'shf_cfg' },
    idempotencyKey: 'shf_cfg_k',
    isOnline: true,
  });

  const res = await flushSyncQueue(true, { baseUrl: 'not-a-valid-url' });
  assert.equal(res.mode, 'api_misconfigured');
  assert.equal(res.pendingCount, 1);
  assert.match(res.errorMessage, /VITE_API_BASE_URL/i);
});

test('Permanent HTTP 400/401 errors mark failed without auto-retry; 5xx remains retryable', async () => {
  await localDb.clearAll();
  await queueRecordForSync({
    entityType: 'worker',
    entityId: 'wrk_401',
    endpoint: '/workers',
    payload: { workerId: 'wrk_401' },
    idempotencyKey: 'wrk_401_k',
    isOnline: true,
  });
  await queueRecordForSync({
    entityType: 'shift',
    entityId: 'shf_503',
    endpoint: '/shifts',
    payload: { shiftId: 'shf_503' },
    idempotencyKey: 'shf_503_k',
    isOnline: true,
  });

  const first = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async (url) => {
      if (url.endsWith('/workers')) return jsonResponse(401, { error: 'Unauthorized' });
      return jsonResponse(503, { error: 'Service unavailable' });
    },
  });

  assert.equal(first.failedCount, 1);
  assert.equal(first.pendingCount, 2);
  assert.equal(first.mode, 'offline');
  assert.equal((await localDb.getSyncItemById('q_worker_wrk_401')).status, 'failed');
  assert.equal((await localDb.getSyncItemById('q_worker_wrk_401')).errorKind, 'permanent_http');
  assert.equal((await localDb.getSyncItemById('q_shift_shf_503')).status, 'awaiting_sync');
  assert.equal((await localDb.getSyncItemById('q_shift_shf_503')).errorKind, 'retryable');

  // Second pass retries 503 item, skips 401 permanent failure
  const calls = [];
  const second = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    fetchImpl: async (url) => {
      calls.push(url);
      return jsonResponse(200, {});
    },
  });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].endsWith('/shifts'));
  assert.equal(second.mode, 'permanent_error');
  assert.equal(second.failedCount, 1);
});

test('Request timeout and concurrent flush coalescing work safely', async () => {
  await localDb.clearAll();
  await queueRecordForSync({
    entityType: 'shift',
    entityId: 'shf_timeout',
    endpoint: '/shifts',
    payload: { shiftId: 'shf_timeout' },
    idempotencyKey: 'shf_to_k',
    isOnline: true,
  });

  const timeoutRes = await flushSyncQueue(true, {
    baseUrl: 'https://api.example.test/prod',
    timeoutMs: 25,
    fetchImpl: async (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        });
      }),
  });
  assert.equal(timeoutRes.mode, 'offline');
  assert.match(timeoutRes.errorMessage, /timed out/i);
  assert.equal((await localDb.getSyncItemById('q_shift_shf_timeout')).attempts, 1);

  let fetchCalls = 0;
  const slowOk = async () => {
    fetchCalls += 1;
    await new Promise((r) => setTimeout(r, 30));
    return jsonResponse(200, {});
  };
  const [r1, r2] = await Promise.all([
    flushSyncQueue(true, { baseUrl: 'https://api.example.test/prod', fetchImpl: slowOk }),
    flushSyncQueue(true, { baseUrl: 'https://api.example.test/prod', fetchImpl: slowOk }),
  ]);
  assert.equal(fetchCalls, 1);
  assert.equal(r1.syncedCount, 1);
  assert.equal(r2.syncedCount, 1);
});
