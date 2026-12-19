import type { ShiftAssessment, WorkCategory, PerceivedCold, WindLevel, MoistureLevel, VisibilityLevel, ShelterAccess } from '../agent/index.js';
import { assess_shift_conditions } from '../agent/index.js';

export interface ShiftSetupRawInput {
  workCategory: WorkCategory;
  startTime: string;
  endTime: string;
  outdoorHours: string | number;
  perceivedCold: PerceivedCold;
  windLevel: WindLevel;
  moisture: MoistureLevel;
  visibility: VisibilityLevel;
  shelterAccess: ShelterAccess;
  hasBuddy: boolean;
}

export interface ShiftSetupValidationResult {
  valid: boolean;
  errors: {
    startTime?: string;
    endTime?: string;
    outdoorHours?: string;
    general?: string;
  };
  outdoorHoursNumber: number | null;
  assessment: ShiftAssessment | null;
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validates raw shift-setup form values before invoking the deterministic agent.
 * Ensures empty or out-of-range inputs return inline errors instead of throwing during render.
 */
export function validateShiftSetupInput(input: ShiftSetupRawInput): ShiftSetupValidationResult {
  const errors: ShiftSetupValidationResult['errors'] = {};
  const startTime = typeof input.startTime === 'string' ? input.startTime.trim() : '';
  const endTime = typeof input.endTime === 'string' ? input.endTime.trim() : '';

  if (!startTime) {
    errors.startTime = 'Enter a shift start time (HH:MM).';
  } else if (!HHMM_RE.test(startTime)) {
    errors.startTime = 'Use a valid 24-hour start time (HH:MM).';
  }

  if (!endTime) {
    errors.endTime = 'Enter a shift end time (HH:MM).';
  } else if (!HHMM_RE.test(endTime)) {
    errors.endTime = 'Use a valid 24-hour end time (HH:MM).';
  }

  let outdoorHoursNumber: number | null = null;
  const rawHours = input.outdoorHours;
  if (rawHours === '' || rawHours === null || rawHours === undefined) {
    errors.outdoorHours = 'Enter outdoor hours between 0 and 24.';
  } else {
    const parsed = typeof rawHours === 'string' ? Number(rawHours.trim()) : Number(rawHours);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 24) {
      errors.outdoorHours = 'Outdoor hours must be a number between 0 and 24.';
    } else {
      outdoorHoursNumber = parsed;
    }
  }

  if (Object.keys(errors).length > 0 || outdoorHoursNumber === null) {
    return { valid: false, errors, outdoorHoursNumber, assessment: null };
  }

  try {
    const assessment = assess_shift_conditions({
      workCategory: input.workCategory,
      startTime,
      endTime,
      outdoorHours: outdoorHoursNumber,
      perceivedCold: input.perceivedCold,
      windLevel: input.windLevel,
      moisture: input.moisture,
      visibility: input.visibility,
      shelterAccess: input.shelterAccess,
      hasBuddy: input.hasBuddy,
    });
    return { valid: true, errors: {}, outdoorHoursNumber, assessment };
  } catch (err) {
    return {
      valid: false,
      errors: { general: err instanceof Error ? err.message : 'Unable to assess shift conditions.' },
      outdoorHoursNumber,
      assessment: null,
    };
  }
}
