/**
 * Orders safety actions deterministically by severity and operational phase.
 */

const SEVERITY_RANK = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const PHASE_RANK = {
  immediate: 0,
  before_shift: 1,
  during_shift: 2,
  post_shift: 3,
};

/**
 * Returns a new sorted array of safety actions without mutating the input.
 * @param {Array<object>} actions
 * @returns {Array<object>}
 */
export function prioritise_safety_actions(actions) {
  if (!Array.isArray(actions)) {
    throw new Error('prioritise_safety_actions: actions array is required.');
  }

  return [...actions].sort((a, b) => {
    const aDone = a.completed ? 1 : 0;
    const bDone = b.completed ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const sevDiff = (SEVERITY_RANK[a.severity] ?? 3) - (SEVERITY_RANK[b.severity] ?? 3);
    if (sevDiff !== 0) return sevDiff;

    const phaseDiff = (PHASE_RANK[a.phase] ?? 2) - (PHASE_RANK[b.phase] ?? 2);
    if (phaseDiff !== 0) return phaseDiff;

    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}
