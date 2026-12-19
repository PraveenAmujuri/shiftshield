/**
 * Detects overdue scheduled check-ins without auto-classifying them as emergencies.
 */

/**
 * Evaluates whether an active shift has an overdue check-in.
 * @param {object} params
 * @param {object} params.shift
 * @param {Array<object>} [params.checkins]
 * @param {number} [params.nowMs]
 */
export function detect_overdue_checkin({ shift, checkins = [], nowMs = Date.now() }) {
  if (!shift || typeof shift !== 'object') {
    throw new Error('detect_overdue_checkin: shift object is required.');
  }

  if (shift.status !== 'active') {
    return {
      isOverdue: false,
      overdueMinutes: 0,
      stage: 'none',
      stageLabel: 'No active check-in expected',
      lastCheckinAt: null,
      classification: 'not_active',
      message: 'Check-in monitoring applies only while a shift is active.',
    };
  }

  if (!Number.isFinite(nowMs)) {
    throw new Error('detect_overdue_checkin: nowMs must be a valid timestamp number.');
  }

  let intervalMin = 60;
  if (shift.checkInIntervalMin !== undefined) {
    const parsed = Number(shift.checkInIntervalMin);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error('detect_overdue_checkin: checkInIntervalMin must be a positive number.');
    }
    intervalMin = parsed;
  }
  const shiftStartMs = new Date(shift.startedAt || shift.createdAt).getTime();

  const sortedCheckins = [...checkins]
    .filter((c) => c.shiftId === shift.shiftId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const lastCheckin = sortedCheckins[0] || null;
  const referenceMs = lastCheckin ? new Date(lastCheckin.createdAt).getTime() : shiftStartMs;

  if (!Number.isFinite(referenceMs)) {
    return {
      isOverdue: false,
      overdueMinutes: 0,
      stage: 'none',
      stageLabel: 'Check-in schedule pending',
      lastCheckinAt: null,
      classification: 'unknown_time',
      message: 'Shift start time is invalid; please verify shift details.',
    };
  }

  const dueMs = referenceMs + intervalMin * 60 * 1000;
  const overdueMinutes = Math.floor((nowMs - dueMs) / (60 * 1000));

  if (overdueMinutes <= 0) {
    return {
      isOverdue: false,
      overdueMinutes: 0,
      minutesUntilDue: Math.abs(overdueMinutes),
      dueAt: new Date(dueMs).toISOString(),
      stage: 'on_schedule',
      stageLabel: 'On schedule',
      lastCheckinAt: lastCheckin ? lastCheckin.createdAt : null,
      classification: 'on_time',
      message: `Next check-in due in ${Math.abs(overdueMinutes)} min.`,
    };
  }

  let stage = 'stage_1_wait';
  let stageLabel = 'Stage 1 · Gentle buffer (0–15 min overdue)';
  let message =
    'Check-in is slightly overdue. Worker may be in a low-network area or completing a task. Do not classify as an emergency.';

  if (overdueMinutes > 30) {
    stage = 'stage_3_escalate_contact';
    stageLabel = 'Stage 3 · Supervisor contact check (30+ min overdue)';
    message =
      'Check-in is more than 30 minutes overdue. Attempt consented alternate contact or supervisor verification before considering emergency services.';
  } else if (overdueMinutes > 15) {
    stage = 'stage_2_reach_out';
    stageLabel = 'Stage 2 · Direct buddy call or text (15–30 min overdue)';
    message =
      'Check-in is 15–30 minutes overdue. Send a calm message or place a brief check-in call to the worker.';
  }

  return {
    isOverdue: true,
    overdueMinutes,
    dueAt: new Date(dueMs).toISOString(),
    stage,
    stageLabel,
    lastCheckinAt: lastCheckin ? lastCheckin.createdAt : null,
    classification: 'missed_checkin_not_emergency',
    message,
  };
}
