/**
 * Adapts an active shift safety plan deterministically when a check-in arrives.
 * Never diagnoses medical conditions or declares a worker safe.
 */

import { prioritise_safety_actions } from './prioritise_safety_actions.js';
import { retrieve_winter_playbook } from './retrieve_winter_playbook.js';

const URGENT_SYMPTOMS = new Set([
  'confusion',
  'slurred_speech',
  'severe_drowsiness',
  'chest_discomfort',
]);

const CONCERNING_SYMPTOMS = new Set([
  'numbness',
  'persistent_shivering',
  'tingling',
  'dizziness',
  'pale_skin',
]);

/**
 * Updates a shift plan based on newly reported worker check-in data.
 * @param {object} params
 * @param {object} params.currentPlan
 * @param {object} params.checkin
 * @param {Array<object>} params.playbooks
 */
export function adapt_plan_from_checkin({ currentPlan, checkin, playbooks, updatedAt }) {
  if (!currentPlan || typeof currentPlan !== 'object' || !checkin || typeof checkin !== 'object') {
    throw new Error('adapt_plan_from_checkin: currentPlan and checkin objects are required.');
  }

  const existingActions = [];
  const existingIds = new Set();
  if (Array.isArray(currentPlan.actions)) {
    for (const action of currentPlan.actions) {
      if (action && typeof action === 'object' && action.id && !existingIds.has(action.id)) {
        existingActions.push(action);
        existingIds.add(action.id);
      }
    }
  }
  const symptoms = Array.isArray(checkin.symptoms) ? checkin.symptoms : [];
  const missingResources = Array.isArray(checkin.missingResources) ? checkin.missingResources : [];
  const extraTopics = [];

  let emergencyBanner = currentPlan.emergencyBanner || null;
  let newIntervalMin = Number(currentPlan.recommendedCheckInIntervalMin) > 0
    ? Number(currentPlan.recommendedCheckInIntervalMin)
    : 60;
  const adaptationNotes = [];

  const addAction = (action) => {
    if (!existingIds.has(action.id)) {
      existingActions.push(action);
      existingIds.add(action.id);
    }
  };

  if (checkin.clothingCondition === 'wet' || checkin.clothingCondition === 'damp') {
    const isWet = checkin.clothingCondition === 'wet';
    extraTopics.push('wet_clothing');
    addAction({
      id: `act_checkin_wet_${checkin.clothingCondition}`,
      title: isWet ? 'Stop and change wet clothing immediately' : 'Dry damp layers at next shelter break',
      instruction: isWet
        ? 'Move out of wind into a warm enclosed area, remove soaked gloves, socks, or outer layers, and switch to dry clothing before resuming outdoor work.'
        : 'Step indoors briefly to shake off moisture and swap damp gloves or socks for dry spares if available.',
      phase: isWet ? 'immediate' : 'during_shift',
      severity: isWet ? 'critical' : 'high',
      sourcePlaybookId: 'PB-CW-002',
      completed: false,
      reason: `Worker reported ${checkin.clothingCondition} clothing during check-in.`,
    });
    if (isWet) newIntervalMin = Math.min(newIntervalMin, 30);
    adaptationNotes.push(`Adapted for ${checkin.clothingCondition} clothing (PB-CW-002).`);
  }

  if (checkin.feeling === 'very_cold') {
    extraTopics.push('shelter');
    addAction({
      id: 'act_checkin_very_cold_break',
      title: 'Take a 15-minute warm shelter break now',
      instruction: 'Pause outdoor tasks inside a draft-free warm room, loosen tight cuffs, and drink warm non-alcoholic fluids.',
      phase: 'immediate',
      severity: 'high',
      sourcePlaybookId: 'PB-CW-003',
      completed: false,
      reason: 'Worker reported feeling very cold.',
    });
    newIntervalMin = Math.min(newIntervalMin, 30);
    adaptationNotes.push('Shortened check-in cadence to 30 min because worker reported feeling very cold.');
  }

  if (checkin.shelterAvailable === 'no') {
    extraTopics.push('shelter');
    addAction({
      id: 'act_checkin_no_shelter',
      title: 'Locate nearest enclosed warm break spot',
      instruction: 'Identify an accessible indoor corridor, depot, or community night shelter nearby and inform your buddy if moving off-route.',
      phase: 'immediate',
      severity: 'high',
      sourcePlaybookId: 'PB-CW-003',
      completed: false,
      reason: 'Worker reported no warm shelter available at current post.',
    });
    adaptationNotes.push('Added immediate shelter-location action (PB-CW-003).');
  }

  if (missingResources.includes('gloves')) {
    extraTopics.push('clothing');
    addAction({
      id: 'act_checkin_missing_gloves',
      title: 'Protect bare hands from wind chill',
      instruction: 'Request spare insulated gloves from your depot or buddy. Until then, limit bare-hand contact with cold metal and take more frequent hand-warming breaks.',
      phase: 'immediate',
      severity: 'high',
      sourcePlaybookId: 'PB-CW-001',
      completed: false,
      reason: 'Worker reported missing gloves during check-in.',
    });
    adaptationNotes.push('Added hand-protection guidance for missing gloves (PB-CW-001).');
  }

  if (missingResources.includes('warm_drink')) {
    addAction({
      id: 'act_checkin_missing_drink',
      title: 'Source a warm non-alcoholic drink at next break',
      instruction: 'Drink warm water, tea, or soup to maintain comfort and hydration during the shift.',
      phase: 'during_shift',
      severity: 'medium',
      sourcePlaybookId: 'PB-CW-003',
      completed: false,
      reason: 'Worker reported no warm drink available.',
    });
  }

  if (missingResources.includes('dry_layers')) {
    addAction({
      id: 'act_checkin_missing_layers',
      title: 'Limit continuous wind exposure until warm layer is added',
      instruction: 'Shorten time spent exposed to direct wind and request an extra insulating layer from your supervisor or depot.',
      phase: 'immediate',
      severity: 'high',
      sourcePlaybookId: 'PB-CW-001',
      completed: false,
      reason: 'Worker reported missing warm clothing layer.',
    });
  }

  const hasUrgent = symptoms.some((s) => URGENT_SYMPTOMS.has(s));
  const hasConcerning = symptoms.some((s) => CONCERNING_SYMPTOMS.has(s));

  if (hasUrgent) {
    extraTopics.push('symptoms');
    emergencyBanner = {
      level: 'urgent',
      title: 'Seek immediate medical attention — call 112',
      message:
        'You reported symptoms that require urgent medical care. Stop outdoor work, move to a warm dry shelter with another person if possible, and call India\'s emergency number 112 right away. ShiftShield does not diagnose medical conditions.',
      emergencyNumber: '112',
    };
    addAction({
      id: 'act_checkin_urgent_care',
      title: 'Stop work and call 112 for urgent medical evaluation',
      instruction:
        'Move indoors to dry warmth, ask someone nearby to stay with you, avoid rubbing cold skin or applying direct high heat, and call 112 immediately.',
      phase: 'immediate',
      severity: 'critical',
      sourcePlaybookId: 'PB-CW-004',
      completed: false,
      reason: 'Urgent symptom option selected during check-in (non-diagnostic alert).',
    });
    newIntervalMin = 15;
    adaptationNotes.push('Displayed urgent 112 medical-care directive without diagnosing.');
  } else if (hasConcerning) {
    extraTopics.push('symptoms');
    if (emergencyBanner?.level !== 'urgent') {
      emergencyBanner = {
        level: 'caution',
        title: 'Pause outdoor work and seek medical evaluation',
        message:
          'Numbness, persistent shivering, tingling, dizziness, or pale skin should not be ignored. Move to a warm dry shelter, do not rub numb skin or apply direct high heat, and seek medical attention. Call 112 if symptoms worsen. ShiftShield does not diagnose medical conditions.',
        emergencyNumber: '112',
      };
    }
    addAction({
      id: 'act_checkin_symptom_caution',
      title: 'Warm up gently in shelter and seek medical care',
      instruction:
        'Stop outdoor exposure now. Loosen tight clothing, put on dry warm layers, do not massage numb skin or apply hot water/open flame, and get checked by a healthcare worker. Call 112 if confusion or worsening symptoms appear.',
      phase: 'immediate',
      severity: 'critical',
      sourcePlaybookId: 'PB-CW-004',
      completed: false,
      reason: 'Concerning symptom option selected during check-in (non-diagnostic alert).',
    });
    newIntervalMin = Math.min(newIntervalMin, 20);
    adaptationNotes.push('Activated cautious medical-care guidance (PB-CW-004).');
  }

  const extraPlaybooks =
    extraTopics.length > 0 && Array.isArray(playbooks)
      ? retrieve_winter_playbook({ topics: extraTopics, playbooks })
      : [];

  const seenPb = new Set((currentPlan.referencedPlaybooks || []).map((p) => p.playbookId));
  const referencedPlaybooks = [...(currentPlan.referencedPlaybooks || [])];
  for (const pb of extraPlaybooks) {
    if (!seenPb.has(pb.playbookId)) {
      referencedPlaybooks.push({
        playbookId: pb.playbookId,
        topic: pb.topic,
        officialSource: pb.officialSource,
        sourceUrl: pb.sourceUrl,
        version: pb.version,
      });
      seenPb.add(pb.playbookId);
    }
  }

  const prioritised = prioritise_safety_actions(existingActions);

  const summary =
    adaptationNotes.length > 0
      ? `Plan updated after check-in: ${adaptationNotes.join(' ')}`
      : 'Check-in logged. Continue scheduled warming breaks and next check-in. Remember: a logged check-in does not guarantee safety.';

  return {
    ...currentPlan,
    updatedAt: typeof updatedAt === 'string' && updatedAt.trim() ? updatedAt : new Date().toISOString(),
    recommendedCheckInIntervalMin: newIntervalMin,
    summary,
    actions: prioritised,
    referencedPlaybooks,
    emergencyBanner,
    adaptationNotes,
    nonDiagnosticNotice: 'Guidance is informational and rule-based. ShiftShield never diagnoses medical conditions or guarantees safety.',
  };
}
