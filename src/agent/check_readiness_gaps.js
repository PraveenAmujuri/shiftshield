/**
 * Checks worker preparation against cold-shift requirements and identifies gaps.
 */

const GEAR_REQUIREMENTS = [
  { key: 'layeredClothing', label: 'Loose layered warm clothing', severity: 'high', gapId: 'gap_layers', action: 'Add at least two loose insulating layers under a wind-resistant outer layer before starting.' },
  { key: 'gloves', label: 'Insulated dry gloves', severity: 'high', gapId: 'gap_gloves', action: 'Carry insulated gloves to protect fingers from wind and cold surfaces; keep a dry spare pair if possible.' },
  { key: 'headEarCover', label: 'Cap or ear/neck cover', severity: 'high', gapId: 'gap_head', action: 'Wear a wool cap or muffler covering ears and neck to cut rapid heat loss.' },
  { key: 'warmSocksFootwear', label: 'Dry thick socks and closed footwear', severity: 'medium', gapId: 'gap_footwear', action: 'Switch to dry thick socks and non-tight closed footwear that preserves circulation.' },
  { key: 'warmLiquid', label: 'Warm drink / insulated flask', severity: 'medium', gapId: 'gap_hydration', action: 'Pack warm water or tea in an insulated flask, or locate a safe place to obtain warm drinks.' },
  { key: 'spareDryLayer', label: 'Spare dry gloves or inner layer', severity: 'medium', gapId: 'gap_dry_spare', action: 'Carry one dry spare item (gloves, cap, or socks) in a sealed bag if dampness or rain is possible.' },
  { key: 'reflectiveGear', label: 'Reflective strip or high-visibility vest', severity: 'high', gapId: 'gap_visibility', action: 'Wear reflective tape or a high-visibility vest over outer layers for road and dawn/night safety.' },
  { key: 'phoneBatteryReady', label: 'Charged phone (kept warm inside pocket)', severity: 'medium', gapId: 'gap_phone', action: 'Charge phone above 70% before shift and store it inside an inner jacket pocket to slow cold drain.' },
];

/**
 * Evaluates readiness checklist answers and flags prioritized preparation gaps.
 * @param {object} gearState - boolean map of prepared items
 * @param {object} assessment - output of assess_shift_conditions
 */
export function check_readiness_gaps(gearState, assessment) {
  if (!gearState || typeof gearState !== 'object' || Array.isArray(gearState)) {
    throw new Error('check_readiness_gaps: gearState object is required.');
  }
  if (assessment !== undefined && (assessment === null || typeof assessment !== 'object' || Array.isArray(assessment))) {
    throw new Error('check_readiness_gaps: assessment must be an object when provided.');
  }

  const nightOrDawn = Boolean(assessment?.nightOrDawn);
  const moisture = assessment?.moisture || 'dry';
  const workCategory = assessment?.workCategory || 'other_outdoor';
  const shelterAccess = assessment?.shelterAccess || 'intermittent';
  const hasBuddy = Boolean(assessment?.hasBuddy);

  const gaps = [];
  const confirmed = [];

  for (const req of GEAR_REQUIREMENTS) {
    const isApplicable =
      req.key === 'reflectiveGear'
        ? nightOrDawn || workCategory === 'delivery' || workCategory === 'sanitation' || workCategory === 'construction'
        : req.key === 'spareDryLayer'
          ? moisture !== 'dry' || (assessment?.outdoorHours || 0) >= 4
          : true;

    if (!isApplicable) continue;

    if (gearState[req.key]) {
      confirmed.push({ key: req.key, label: req.label });
    } else {
      let severity = req.severity;
      if (req.key === 'gloves' && (assessment?.perceivedCold === 'very_cold' || assessment?.perceivedCold === 'extreme_cold')) {
        severity = 'critical';
      }
      if (req.key === 'spareDryLayer' && moisture === 'rain_wet') {
        severity = 'high';
      }
      gaps.push({
        id: req.gapId,
        key: req.key,
        label: req.label,
        severity,
        reason: `Missing or unconfirmed before shift: ${req.label}.`,
        recommendedAction: req.action,
      });
    }
  }

  if (shelterAccess === 'none') {
    gaps.push({
      id: 'gap_shelter',
      key: 'shelterAccess',
      label: 'Confirmed warm shelter access',
      severity: 'high',
      reason: 'No warm shelter break spot identified for this shift.',
      recommendedAction: 'Identify the nearest draft-free indoor space (depot, corridor, station hall, or shelter) for short warming breaks.',
    });
  }

  if (!hasBuddy) {
    gaps.push({
      id: 'gap_buddy',
      key: 'hasBuddy',
      label: 'Assigned buddy or supervisor',
      severity: 'medium',
      reason: 'No buddy or supervisor assigned for check-in coordination.',
      recommendedAction: 'Designate one trusted co-worker or shift lead so overdue check-ins can follow the staged follow-up process.',
    });
  }

  const readinessStatus =
    gaps.some((g) => g.severity === 'critical' || g.severity === 'high')
      ? 'gaps_need_attention'
      : gaps.length > 0
        ? 'minor_gaps'
        : 'prepared';

  return {
    readinessStatus,
    confirmedCount: confirmed.length,
    gapCount: gaps.length,
    confirmed,
    gaps,
    disclaimer: 'Completing this checklist supports preparation only. It does not guarantee safety against cold conditions.',
  };
}
