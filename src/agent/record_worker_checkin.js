/**
 * Creates a validated, idempotent worker check-in record for offline-first storage and sync.
 */

const VALID_FEELINGS = new Set(['comfortable', 'chilly', 'very_cold']);
const VALID_CLOTHING = new Set(['dry', 'damp', 'wet']);
const VALID_SHELTER = new Set(['yes', 'no', 'temporary']);

/**
 * Generates a deterministic-safe client ID when crypto.randomUUID is unavailable.
 * @param {string} prefix
 */
function makeId(prefix) {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Validates and builds a check-in object tagged for local persistence & AWS sync.
 * @param {object} input
 */
export function record_worker_checkin(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('record_worker_checkin: check-in payload is required.');
  }
  const shiftId = typeof input.shiftId === 'string' ? input.shiftId.trim() : '';
  const workerId = typeof input.workerId === 'string' ? input.workerId.trim() : '';
  if (!shiftId) {
    throw new Error('record_worker_checkin: valid shiftId is required.');
  }
  if (!workerId) {
    throw new Error('record_worker_checkin: valid workerId is required.');
  }

  const feeling = input.feeling === undefined ? 'chilly' : input.feeling;
  if (!VALID_FEELINGS.has(feeling)) {
    throw new Error(`record_worker_checkin: invalid feeling "${String(input.feeling)}".`);
  }

  const clothingCondition = input.clothingCondition === undefined ? 'dry' : input.clothingCondition;
  if (!VALID_CLOTHING.has(clothingCondition)) {
    throw new Error(`record_worker_checkin: invalid clothingCondition "${String(input.clothingCondition)}".`);
  }

  const shelterAvailable = input.shelterAvailable === undefined ? 'yes' : input.shelterAvailable;
  if (!VALID_SHELTER.has(shelterAvailable)) {
    throw new Error(`record_worker_checkin: invalid shelterAvailable "${String(input.shelterAvailable)}".`);
  }

  const symptoms = Array.isArray(input.symptoms)
    ? [...new Set(input.symptoms.filter((s) => typeof s === 'string' && s.trim() && s !== 'none').map((s) => s.trim()))]
    : [];
  const missingResources = Array.isArray(input.missingResources)
    ? [...new Set(input.missingResources.filter((r) => typeof r === 'string' && r.trim()).map((r) => r.trim()))]
    : [];

  const hasUrgentSymptom = symptoms.some((s) =>
    ['confusion', 'slurred_speech', 'severe_drowsiness', 'chest_discomfort'].includes(s)
  );
  const hasConcerningSymptom = symptoms.some((s) =>
    ['numbness', 'persistent_shivering', 'tingling', 'dizziness', 'pale_skin'].includes(s)
  );

  let reviewStatus = 'routine';
  if (hasUrgentSymptom) {
    reviewStatus = 'urgent_medical_attention';
  } else if (hasConcerningSymptom || clothingCondition === 'wet') {
    reviewStatus = 'attention_needed';
  } else if (feeling === 'very_cold' || missingResources.length > 0 || shelterAvailable === 'no') {
    reviewStatus = 'plan_adapted';
  }

  const nowIso = typeof input.createdAt === 'string' && input.createdAt.trim()
    ? input.createdAt
    : new Date().toISOString();
  const isOnline = typeof input.isOnline === 'boolean' ? input.isOnline : true;
  const checkinId = typeof input.checkinId === 'string' && input.checkinId.trim()
    ? input.checkinId.trim()
    : makeId('chk');
  const idempotencyKey = typeof input.idempotencyKey === 'string' && input.idempotencyKey.trim()
    ? input.idempotencyKey.trim()
    : `idem_${checkinId}`;

  return {
    checkinId,
    idempotencyKey,
    shiftId,
    workerId,
    createdAt: nowIso,
    feeling,
    clothingCondition,
    shelterAvailable,
    symptoms,
    missingResources,
    note: typeof input.note === 'string' ? input.note.trim().slice(0, 280) : '',
    reviewStatus,
    syncStatus: input.syncStatus || (isOnline ? 'pending_aws_setup' : 'awaiting_sync'),
    recordedOffline: !isOnline,
    disclaimer: 'A completed check-in logs worker-reported status only and does not guarantee safety.',
  };
}
