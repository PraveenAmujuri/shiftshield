/**
 * Generates a structured, personalised shift safety plan from assessment, gaps, and playbooks.
 */

/**
 * Generates actionable preparation and during-shift steps.
 * @param {object} params
 * @param {object} params.assessment
 * @param {object} params.readiness
 * @param {Array<object>} params.playbooks
 * @param {string} [params.workerName]
 */
export function generate_shift_plan({ assessment, readiness, playbooks, workerName }) {
  if (!assessment || !readiness) {
    throw new Error('generate_shift_plan: assessment and readiness objects are required.');
  }

  const safePlaybooks = Array.isArray(playbooks) ? playbooks : [];
  const actions = [];

  for (const gap of readiness.gaps || []) {
    actions.push({
      id: `act_${gap.id}`,
      title: `Address gap: ${gap.label}`,
      instruction: gap.recommendedAction,
      phase: 'before_shift',
      severity: gap.severity,
      sourcePlaybookId: gap.key === 'reflectiveGear' ? 'PB-CW-005' : gap.key === 'shelterAccess' ? 'PB-CW-003' : 'PB-CW-001',
      completed: false,
      reason: gap.reason,
    });
  }

  if (assessment.exposureLevel === 'high') {
    actions.push({
      id: 'act_short_exposure',
      title: 'Take short warming breaks every 45–60 minutes',
      instruction: 'Pause inside a draft-free warm space before feeling chilled. Avoid waiting until shivering begins.',
      phase: 'during_shift',
      severity: 'high',
      sourcePlaybookId: 'PB-CW-003',
      completed: false,
      reason: 'High cold exposure profile from shift assessment.',
    });
  } else {
    actions.push({
      id: 'act_regular_breaks',
      title: `Plan a warming break every ${assessment.recommendedCheckInIntervalMin} minutes`,
      instruction: 'Step out of wind into shelter periodically and sip a warm non-alcoholic drink.',
      phase: 'during_shift',
      severity: 'medium',
      sourcePlaybookId: 'PB-CW-003',
      completed: false,
      reason: 'Routine cold-shift pacing guidance.',
    });
  }

  if (assessment.moisture === 'rain_wet' || assessment.moisture === 'fog_damp') {
    actions.push({
      id: 'act_moisture_watch',
      title: 'Keep outer and inner layers dry',
      instruction: 'If gloves, socks, or jacket become damp, replace them promptly during a sheltered break.',
      phase: 'during_shift',
      severity: assessment.moisture === 'rain_wet' ? 'critical' : 'high',
      sourcePlaybookId: 'PB-CW-002',
      completed: false,
      reason: `Reported moisture condition: ${assessment.moisture}.`,
    });
  }

  if (assessment.nightOrDawn || assessment.visibility === 'dense_fog') {
    actions.push({
      id: 'act_visibility_fog',
      title: 'Check visibility and phone battery before departing',
      instruction: 'Wear reflective strips over outer layers, check lights if riding, and keep your phone in an inner pocket.',
      phase: 'before_shift',
      severity: assessment.visibility === 'dense_fog' ? 'high' : 'medium',
      sourcePlaybookId: 'PB-CW-005',
      completed: false,
      reason: 'Low-light or foggy shift conditions.',
    });
  }

  if (assessment.workCategory === 'security' && assessment.shelterAccess !== 'none') {
    actions.push({
      id: 'act_ventilation',
      title: 'Keep indoor heating spaces ventilated',
      instruction: 'If using a heater or brazier inside a guard cabin, maintain fresh airflow and keep clothing clear of heat sources.',
      phase: 'during_shift',
      severity: 'medium',
      sourcePlaybookId: 'PB-CW-006',
      completed: false,
      reason: 'Indoor break-room heating safety precaution.',
    });
  }

  const summary =
    readiness.gapCount === 0
      ? `Baseline kit confirmed for ${workerName || 'this shift'}. Follow scheduled ${assessment.recommendedCheckInIntervalMin}-minute check-ins and warming breaks.`
      : `${readiness.gapCount} preparation gap${readiness.gapCount === 1 ? '' : 's'} flagged for ${workerName || 'this shift'}. Complete priority actions before or early in the shift.`;

  return {
    planId: `plan_${Date.now()}`,
    generatedAt: new Date().toISOString(),
    exposureLevel: assessment.exposureLevel,
    recommendedCheckInIntervalMin: assessment.recommendedCheckInIntervalMin,
    summary,
    actions,
    referencedPlaybooks: safePlaybooks.map((pb) => ({
      playbookId: pb.playbookId,
      topic: pb.topic,
      officialSource: pb.officialSource,
      sourceUrl: pb.sourceUrl,
      version: pb.version,
    })),
    emergencyBanner: null,
    nonDiagnosticNotice: 'Guidance is informational and rule-based. ShiftShield never diagnoses medical conditions or guarantees safety.',
  };
}
