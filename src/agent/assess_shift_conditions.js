/**
 * Validates and deterministically assesses reported winter shift conditions.
 * Uses only worker-provided inputs; does not call weather or external APIs.
 */

const VALID_CATEGORIES = new Set([
  'delivery',
  'security',
  'construction',
  'sanitation',
  'other_outdoor',
]);

const VALID_TEMP_FEELS = new Set(['cool', 'cold', 'very_cold', 'extreme_cold']);
const VALID_WIND = new Set(['calm', 'breezy', 'strong']);
const VALID_MOISTURE = new Set(['dry', 'fog_damp', 'rain_wet']);
const VALID_VISIBILITY = new Set(['clear', 'hazy', 'dense_fog']);

/**
 * Parses HH:MM strings into minutes from midnight.
 * @param {string} hhmm
 * @returns {number | null}
 */
function parseTimeMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Computes shift duration in hours, handling overnight shifts safely.
 * @param {string} startTime
 * @param {string} endTime
 * @returns {number}
 */
function computeShiftDurationHours(startTime, endTime) {
  const s = parseTimeMinutes(startTime);
  const e = parseTimeMinutes(endTime);
  if (s === null || e === null) return 0;
  let diff = e - s;
  if (diff <= 0) diff += 24 * 60;
  return Math.round((diff / 60) * 10) / 10;
}

/**
 * Determines whether a shift overlaps dusk/night/early-morning hours (19:00–07:00).
 * @param {string} startTime
 * @param {string} endTime
 * @returns {boolean}
 */
function includesNightOrDawnHours(startTime, endTime) {
  const s = parseTimeMinutes(startTime);
  const e = parseTimeMinutes(endTime);
  if (s === null || e === null) return false;
  const nightStart = 19 * 60;
  const dawnEnd = 7 * 60;
  const duration = e > s ? e - s : 24 * 60 - s + e;
  for (let offset = 0; offset < duration; offset += 30) {
    const t = (s + offset) % (24 * 60);
    if (t >= nightStart || t < dawnEnd) return true;
  }
  return false;
}

/**
 * Assesses shift conditions and returns a structured, rule-based risk profile.
 * @param {object} input
 */
export function assess_shift_conditions(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('assess_shift_conditions: shift input object is required.');
  }

  const VALID_SHELTER = new Set(['consistent', 'intermittent', 'none']);

  const workCategory = input.workCategory === undefined ? 'other_outdoor' : input.workCategory;
  if (!VALID_CATEGORIES.has(workCategory)) {
    throw new Error(`assess_shift_conditions: invalid workCategory "${String(input.workCategory)}".`);
  }

  const startTime = input.startTime === undefined ? '20:00' : input.startTime;
  const endTime = input.endTime === undefined ? '04:00' : input.endTime;
  if (parseTimeMinutes(startTime) === null) {
    throw new Error(`assess_shift_conditions: invalid startTime "${String(startTime)}". Expected HH:MM.`);
  }
  if (parseTimeMinutes(endTime) === null) {
    throw new Error(`assess_shift_conditions: invalid endTime "${String(endTime)}". Expected HH:MM.`);
  }

  let safeOutdoorHours;
  if (input.outdoorHours === undefined) {
    safeOutdoorHours = computeShiftDurationHours(startTime, endTime);
  } else {
    const rawHours = input.outdoorHours;
    if (
      rawHours === null ||
      typeof rawHours === 'boolean' ||
      (typeof rawHours === 'string' && rawHours.trim() === '')
    ) {
      throw new Error('assess_shift_conditions: outdoorHours must be a number between 0 and 24.');
    }
    const outdoorHours = Number(rawHours);
    if (!Number.isFinite(outdoorHours) || outdoorHours < 0 || outdoorHours > 24) {
      throw new Error('assess_shift_conditions: outdoorHours must be a number between 0 and 24.');
    }
    safeOutdoorHours = outdoorHours;
  }

  const perceivedCold = input.perceivedCold === undefined ? 'cold' : input.perceivedCold;
  if (!VALID_TEMP_FEELS.has(perceivedCold)) {
    throw new Error(`assess_shift_conditions: invalid perceivedCold "${String(input.perceivedCold)}".`);
  }

  const windLevel = input.windLevel === undefined ? 'breezy' : input.windLevel;
  if (!VALID_WIND.has(windLevel)) {
    throw new Error(`assess_shift_conditions: invalid windLevel "${String(input.windLevel)}".`);
  }

  const moisture = input.moisture === undefined ? 'dry' : input.moisture;
  if (!VALID_MOISTURE.has(moisture)) {
    throw new Error(`assess_shift_conditions: invalid moisture "${String(input.moisture)}".`);
  }

  const visibility = input.visibility === undefined ? 'clear' : input.visibility;
  if (!VALID_VISIBILITY.has(visibility)) {
    throw new Error(`assess_shift_conditions: invalid visibility "${String(input.visibility)}".`);
  }

  const shelterAccess = input.shelterAccess === undefined ? 'intermittent' : input.shelterAccess;
  if (!VALID_SHELTER.has(shelterAccess)) {
    throw new Error(`assess_shift_conditions: invalid shelterAccess "${String(input.shelterAccess)}".`);
  }

  const hasBuddy = Boolean(input.hasBuddy);

  const durationHours = computeShiftDurationHours(startTime, endTime);
  const nightOrDawn = includesNightOrDawnHours(startTime, endTime);

  const drivers = [];
  let levelScore = 0;

  if (perceivedCold === 'extreme_cold') {
    levelScore += 3;
    drivers.push('Extreme cold reported by worker');
  } else if (perceivedCold === 'very_cold') {
    levelScore += 2;
    drivers.push('Very cold outdoor conditions reported');
  } else if (perceivedCold === 'cold') {
    levelScore += 1;
    drivers.push('Cold outdoor conditions reported');
  }

  if (windLevel === 'strong') {
    levelScore += 2;
    drivers.push('Strong wind exposure increases heat loss');
  } else if (windLevel === 'breezy' && workCategory === 'delivery') {
    levelScore += 1;
    drivers.push('Riding exposure increases effective wind chill');
  }

  if (moisture === 'rain_wet') {
    levelScore += 3;
    drivers.push('Wet conditions increase rapid cooling risk');
  } else if (moisture === 'fog_damp') {
    levelScore += 1;
    drivers.push('Damp fog increases moisture chilling');
  }

  if (visibility === 'dense_fog') {
    levelScore += 1;
    drivers.push('Dense fog reduces road and site visibility');
  }

  if (safeOutdoorHours >= 6) {
    levelScore += 2;
    drivers.push(`Extended outdoor exposure (${safeOutdoorHours} hrs)`);
  } else if (safeOutdoorHours >= 3) {
    levelScore += 1;
    drivers.push(`Sustained outdoor exposure (${safeOutdoorHours} hrs)`);
  }

  if (shelterAccess === 'none') {
    levelScore += 2;
    drivers.push('No confirmed warm shelter access nearby');
  } else if (shelterAccess === 'intermittent') {
    levelScore += 1;
    drivers.push('Intermittent warm shelter access');
  }

  if (nightOrDawn) {
    levelScore += 1;
    drivers.push('Shift overlaps night or early-morning cold hours');
  }

  if (!hasBuddy) {
    levelScore += 1;
    drivers.push('No buddy or supervisor assigned for check-ins');
  }

  let exposureLevel = 'low';
  let recommendedCheckInIntervalMin = 120;
  if (levelScore >= 8) {
    exposureLevel = 'high';
    recommendedCheckInIntervalMin = 45;
  } else if (levelScore >= 4) {
    exposureLevel = 'moderate';
    recommendedCheckInIntervalMin = 60;
  }

  const triggeredTopics = ['clothing', 'shelter'];
  if (moisture !== 'dry') triggeredTopics.push('wet_clothing');
  if (nightOrDawn || visibility !== 'clear' || workCategory === 'delivery' || workCategory === 'sanitation') {
    triggeredTopics.push('visibility');
  }
  if (shelterAccess !== 'none' && workCategory === 'security') {
    triggeredTopics.push('ventilation');
  }

  return {
    workCategory,
    shiftDurationHours: durationHours,
    outdoorHours: safeOutdoorHours,
    nightOrDawn,
    perceivedCold,
    windLevel,
    moisture,
    visibility,
    shelterAccess,
    hasBuddy,
    exposureLevel,
    exposureScore: levelScore,
    recommendedCheckInIntervalMin,
    drivers,
    triggeredTopics,
    note: 'Deterministic rule-based assessment from worker-reported conditions. Not a weather forecast or medical assessment.',
  };
}
