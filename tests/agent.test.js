import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  acknowledge_followup,
  adapt_plan_from_checkin,
  assess_shift_conditions,
  check_readiness_gaps,
  create_buddy_followup,
  detect_overdue_checkin,
  generate_shift_plan,
  prioritise_safety_actions,
  record_worker_checkin,
  retrieve_winter_playbook,
} from '../src/agent/index.js';
import { validateShiftSetupInput } from '../src/services/shiftValidation.ts';
import { filterFollowupByConsent, filterVisibleFollowups } from '../src/services/consent.ts';

const playbooks = JSON.parse(fs.readFileSync(new URL('../src/data/playbooks.json', import.meta.url), 'utf8'));

const allGear = {
  layeredClothing: true,
  gloves: true,
  headEarCover: true,
  warmSocksFootwear: true,
  warmLiquid: true,
  spareDryLayer: true,
  reflectiveGear: true,
  phoneBatteryReady: true,
};

test('Scenario 1: worker with all required resources has zero gaps', () => {
  const assessment = assess_shift_conditions({
    workCategory: 'security',
    startTime: '22:00',
    endTime: '06:00',
    outdoorHours: 5,
    perceivedCold: 'cold',
    windLevel: 'calm',
    moisture: 'dry',
    visibility: 'clear',
    shelterAccess: 'consistent',
    hasBuddy: true,
  });
  const readiness = check_readiness_gaps(allGear, assessment);
  assert.equal(readiness.gapCount, 0);
  assert.equal(readiness.readinessStatus, 'prepared');
});

test('Scenario 2: worker missing gloves or warm clothing flags critical/high gaps', () => {
  const assessment = assess_shift_conditions({
    workCategory: 'delivery',
    startTime: '20:00',
    endTime: '02:00',
    outdoorHours: 6,
    perceivedCold: 'very_cold',
    windLevel: 'strong',
    moisture: 'fog_damp',
    visibility: 'dense_fog',
    shelterAccess: 'intermittent',
    hasBuddy: true,
  });
  const readiness = check_readiness_gaps(
    { ...allGear, gloves: false, layeredClothing: false },
    assessment
  );
  assert.equal(readiness.readinessStatus, 'gaps_need_attention');
  const glovesGap = readiness.gaps.find((g) => g.key === 'gloves');
  assert.equal(glovesGap.severity, 'critical');
  const pb = retrieve_winter_playbook({ topics: assessment.triggeredTopics, playbooks });
  const plan = generate_shift_plan({ assessment, readiness, playbooks: pb, workerName: 'Test Worker' });
  const sorted = prioritise_safety_actions(plan.actions);
  assert.equal(sorted[0].severity, 'critical');
});

test('Scenario 3: worker reports wet clothing adapts plan immediately (PB-CW-002)', () => {
  const assessment = assess_shift_conditions({ workCategory: 'sanitation', perceivedCold: 'cold', moisture: 'rain_wet', hasBuddy: true });
  const readiness = check_readiness_gaps(allGear, assessment);
  const currentPlan = generate_shift_plan({ assessment, readiness, playbooks });
  const checkin = record_worker_checkin({
    shiftId: 'shf_wet',
    workerId: 'wrk_1',
    feeling: 'chilly',
    clothingCondition: 'wet',
    shelterAvailable: 'yes',
    isOnline: true,
  });
  assert.equal(checkin.reviewStatus, 'attention_needed');
  const adapted = adapt_plan_from_checkin({ currentPlan, checkin, playbooks, updatedAt: '2026-12-19T00:00:00.000Z' });
  assert.equal(adapted.actions[0].sourcePlaybookId, 'PB-CW-002');
  assert.equal(adapted.actions[0].phase, 'immediate');
  assert.ok(adapted.recommendedCheckInIntervalMin <= 30);
});

test('Scenario 4: numbness, persistent shivering, or pale skin produces non-diagnostic medical care guidance', () => {
  const assessment = assess_shift_conditions({ workCategory: 'construction', perceivedCold: 'very_cold', hasBuddy: true });
  const readiness = check_readiness_gaps(allGear, assessment);
  const currentPlan = generate_shift_plan({ assessment, readiness, playbooks });
  const checkin = record_worker_checkin({
    shiftId: 'shf_sym',
    workerId: 'wrk_1',
    feeling: 'very_cold',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
    symptoms: ['numbness', 'persistent_shivering', 'pale_skin'],
  });
  const adapted = adapt_plan_from_checkin({ currentPlan, checkin, playbooks });
  assert.equal(adapted.emergencyBanner.level, 'caution');
  assert.equal(adapted.emergencyBanner.emergencyNumber, '112');
  assert.match(adapted.emergencyBanner.message, /does not diagnose/i);
  assert.match(adapted.emergencyBanner.message, /pale skin/i);
});

test('Scenario 4b: chest_discomfort triggers urgent 112 banner and is never downgraded by later concerning symptom', () => {
  const assessment = assess_shift_conditions({ workCategory: 'delivery', perceivedCold: 'very_cold', hasBuddy: true });
  const readiness = check_readiness_gaps(allGear, assessment);
  const basePlan = generate_shift_plan({ assessment, readiness, playbooks });

  const urgentCheckin = record_worker_checkin({
    shiftId: 'shf_u',
    workerId: 'wrk_1',
    feeling: 'very_cold',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
    symptoms: ['chest_discomfort'],
  });
  const urgentPlan = adapt_plan_from_checkin({ currentPlan: basePlan, checkin: urgentCheckin, playbooks });
  assert.equal(urgentPlan.emergencyBanner.level, 'urgent');
  assert.equal(urgentPlan.recommendedCheckInIntervalMin, 15);

  const followUpConcerning = record_worker_checkin({
    shiftId: 'shf_u',
    workerId: 'wrk_1',
    feeling: 'chilly',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
    symptoms: ['tingling'],
  });
  const adaptedAgain = adapt_plan_from_checkin({ currentPlan: urgentPlan, checkin: followUpConcerning, playbooks });
  assert.equal(adaptedAgain.emergencyBanner.level, 'urgent');
});

test('Scenario 5: normal check-in keeps plan non-emergency and logs disclaimer', () => {
  const checkin = record_worker_checkin({
    shiftId: 'shf_norm',
    workerId: 'wrk_1',
    feeling: 'comfortable',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
  });
  assert.equal(checkin.reviewStatus, 'routine');
  assert.match(checkin.disclaimer, /does not guarantee safety/i);
});

test('Scenario 6: missed check-in transitions across Stages 1, 2, 3 and is NOT auto-emergency', () => {
  const base = Date.parse('2026-12-19T00:00:00.000Z');
  const shift = {
    shiftId: 'shf_late',
    workerId: 'wrk_1',
    workCategory: 'delivery',
    startTime: '20:00',
    endTime: '02:00',
    status: 'active',
    checkInIntervalMin: 60,
    startedAt: new Date(base).toISOString(),
  };

  const s1 = detect_overdue_checkin({ shift, checkins: [], nowMs: base + 70 * 60 * 1000 });
  assert.equal(s1.stage, 'stage_1_wait');
  assert.equal(s1.classification, 'missed_checkin_not_emergency');

  const s2 = detect_overdue_checkin({ shift, checkins: [], nowMs: base + 85 * 60 * 1000 });
  assert.equal(s2.stage, 'stage_2_reach_out');
  assert.equal(s2.classification, 'missed_checkin_not_emergency');

  const s3 = detect_overdue_checkin({ shift, checkins: [], nowMs: base + 100 * 60 * 1000 });
  assert.equal(s3.stage, 'stage_3_escalate_contact');
  assert.equal(s3.classification, 'missed_checkin_not_emergency');
});

test('Scenario 7: buddy acknowledges follow-up with action taken and guards duplicate acknowledgement', () => {
  const updated = acknowledge_followup({
    followup: { followupId: 'fup_1', status: 'open' },
    buddyName: 'Kavita Nair',
    actionTaken: 'spoke_with_worker',
    outcomeNote: 'Taking tea break indoors.',
    isOnline: true,
    acknowledgedAt: '2026-12-19T01:00:00.000Z',
  });
  assert.equal(updated.status, 'acknowledged');
  assert.equal(updated.actionTaken, 'spoke_with_worker');
  assert.equal(updated.acknowledgedAt, '2026-12-19T01:00:00.000Z');
  assert.equal(updated.notificationDeliveredRemote, false);

  assert.throws(
    () =>
      acknowledge_followup({
        followup: updated,
        buddyName: 'Kavita Nair',
        actionTaken: 'called_worker',
      }),
    /already been acknowledged/i
  );
});

test('Scenario 8: offline check-in marks awaiting_sync with deterministic idempotency key', () => {
  const checkin = record_worker_checkin({
    checkinId: 'chk_offline_01',
    shiftId: 'shf_off',
    workerId: 'wrk_1',
    feeling: 'chilly',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
    isOnline: false,
  });
  assert.equal(checkin.recordedOffline, true);
  assert.equal(checkin.syncStatus, 'awaiting_sync');
  assert.equal(checkin.idempotencyKey, 'idem_chk_offline_01');
});

test('Scenario 10a: worker declining shift-status sharing blocks follow-up creation', () => {
  const result = create_buddy_followup({
    worker: {
      workerId: 'wrk_priv',
      displayName: 'Private Worker',
      consent: { shareShiftStatus: false, shareCheckinDetails: false, sharePersonalNotes: false, allowOverdueFollowup: false },
    },
    shift: { shiftId: 'shf_p', workCategory: 'delivery', startTime: '20:00', endTime: '02:00' },
    overdueResult: { isOverdue: true, overdueMinutes: 25, stage: 'stage_2_reach_out', stageLabel: 'Stage 2', lastCheckinAt: null },
  });
  assert.equal(result.created, false);
  assert.equal(result.code, 'consent_shift_status_disabled');
  assert.equal(result.followup, null);
});

test('Scenario 10b: worker allowing shift status but disabling allowOverdueFollowup blocks follow-up without leaking details', () => {
  const result = create_buddy_followup({
    worker: {
      workerId: 'wrk_no_fup',
      displayName: 'No Followup Worker',
      consent: { shareShiftStatus: true, shareCheckinDetails: false, sharePersonalNotes: false, allowOverdueFollowup: false },
    },
    shift: { shiftId: 'shf_nf', workCategory: 'security', startTime: '22:00', endTime: '06:00' },
    overdueResult: { isOverdue: true, overdueMinutes: 25, stage: 'stage_2_reach_out', stageLabel: 'Stage 2', lastCheckinAt: null },
    lastCheckin: { reviewStatus: 'attention_needed', clothingCondition: 'wet', note: 'PRIVATE_NOTE_SECRET' },
  });
  assert.equal(result.created, false);
  assert.equal(result.code, 'consent_overdue_followup_disabled');
  assert.equal(result.followup, null);
  assert.doesNotMatch(result.reason, /wet|PRIVATE_NOTE_SECRET|attention_needed/i);
});

test('Repeated adapt_plan_from_checkin produces no duplicate actions and deterministic ordering', () => {
  const assessment = assess_shift_conditions({ workCategory: 'delivery', perceivedCold: 'cold', moisture: 'dry', hasBuddy: true });
  const readiness = check_readiness_gaps(allGear, assessment);
  const basePlan = generate_shift_plan({ assessment, readiness, playbooks });
  const checkin = record_worker_checkin({
    checkinId: 'chk_repeat',
    shiftId: 'shf_r',
    workerId: 'wrk_1',
    feeling: 'very_cold',
    clothingCondition: 'wet',
    shelterAvailable: 'no',
    missingResources: ['gloves'],
  });

  const once = adapt_plan_from_checkin({ currentPlan: basePlan, checkin, playbooks, updatedAt: '2026-12-19T00:00:00.000Z' });
  const twice = adapt_plan_from_checkin({ currentPlan: once, checkin, playbooks, updatedAt: '2026-12-19T00:00:00.000Z' });
  const ids = twice.actions.map((a) => a.id);
  assert.equal(ids.length, new Set(ids).size);
  assert.deepEqual(once.actions, twice.actions);
});

test('Agent validation rejects malformed times, out-of-range hours, invalid enums, and empty IDs', () => {
  assert.throws(() => assess_shift_conditions({ startTime: '25:99' }), /invalid startTime/i);
  assert.throws(() => assess_shift_conditions({ outdoorHours: 30 }), /0 and 24/i);
  assert.throws(() => assess_shift_conditions({ perceivedCold: 'boiling' }), /invalid perceivedCold/i);
  assert.throws(() => record_worker_checkin({ shiftId: '   ', workerId: 'wrk_1' }), /shiftId/i);
  assert.throws(() => record_worker_checkin({ shiftId: 's1', workerId: 'w1', clothingCondition: 'frozen' }), /invalid clothingCondition/i);
  assert.throws(() => check_readiness_gaps(allGear, 'bad'), /assessment must be an object/i);
  assert.throws(() => detect_overdue_checkin({ shift: { status: 'active', checkInIntervalMin: -10 } }), /positive number/i);
  assert.throws(() => detect_overdue_checkin({ shift: { status: 'active' }, nowMs: Number.NaN }), /nowMs/i);
  assert.throws(() => acknowledge_followup({ followup: { status: 'open' }, buddyName: 'Kavita', actionTaken: 'invalid' }), /valid follow-up action/i);
  assert.throws(() => assess_shift_conditions({ outdoorHours: '' }), /0 and 24/i);
  assert.throws(() => assess_shift_conditions({ outdoorHours: null }), /0 and 24/i);
  assert.throws(() => assess_shift_conditions({ outdoorHours: true }), /0 and 24/i);
});

test('ShiftSetup validation handles empty times and invalid outdoorHours without throwing', () => {
  const base = {
    workCategory: 'delivery',
    startTime: '19:30',
    endTime: '02:30',
    outdoorHours: '6',
    perceivedCold: 'very_cold',
    windLevel: 'breezy',
    moisture: 'fog_damp',
    visibility: 'hazy',
    shelterAccess: 'intermittent',
    hasBuddy: true,
  };

  const emptyStart = validateShiftSetupInput({ ...base, startTime: '' });
  assert.equal(emptyStart.valid, false);
  assert.ok(emptyStart.errors.startTime);
  assert.equal(emptyStart.assessment, null);

  const emptyEnd = validateShiftSetupInput({ ...base, endTime: '   ' });
  assert.equal(emptyEnd.valid, false);
  assert.ok(emptyEnd.errors.endTime);

  const blankHours = validateShiftSetupInput({ ...base, outdoorHours: '' });
  assert.equal(blankHours.valid, false);
  assert.ok(blankHours.errors.outdoorHours);

  const tooHigh = validateShiftSetupInput({ ...base, outdoorHours: '25' });
  assert.equal(tooHigh.valid, false);
  assert.ok(tooHigh.errors.outdoorHours);

  const negative = validateShiftSetupInput({ ...base, outdoorHours: '-1' });
  assert.equal(negative.valid, false);
  assert.ok(negative.errors.outdoorHours);

  const zeroOk = validateShiftSetupInput({ ...base, outdoorHours: '0' });
  assert.equal(zeroOk.valid, true);
  assert.ok(zeroOk.assessment);
});

test('Live consent filtering immediately hides and redacts previously created follow-ups', () => {
  const followup = {
    followupId: 'fup_consent_01',
    shiftId: 'shf_c1',
    workerId: 'wrk_c1',
    buddyId: 'buddy_01',
    status: 'open',
    stage: 'stage_2_reach_out',
    stageLabel: 'Stage 2',
    overdueMinutes: 20,
    createdAt: '2026-12-19T00:00:00.000Z',
    acknowledgedAt: null,
    acknowledgedBy: null,
    actionTaken: '',
    outcomeNote: '',
    classification: 'missed_checkin_not_emergency',
    recommendedSteps: [],
    sharedSummary: {
      workerDisplayName: 'Test Worker',
      workCategory: 'delivery',
      shiftWindow: '19:30–02:30',
      lastCheckinAt: '2026-12-19T00:00:00.000Z',
      overdueMinutes: 20,
      lastCheckinStatus: 'attention_needed',
      lastCheckinNote: 'SENSITIVE_NOTE',
      clothingCondition: 'wet',
    },
    syncStatus: 'pending_aws_setup',
    notificationDeliveredRemote: false,
  };

  const fullWorker = {
    workerId: 'wrk_c1',
    displayName: 'Test Worker',
    consent: {
      shareShiftStatus: true,
      shareCheckinDetails: true,
      sharePersonalNotes: true,
      allowOverdueFollowup: true,
    },
  };

  assert.equal(filterFollowupByConsent(followup, fullWorker).sharedSummary.lastCheckinNote, 'SENSITIVE_NOTE');
  assert.equal(filterFollowupByConsent(followup, undefined), null);

  const noNotes = filterFollowupByConsent(followup, {
    ...fullWorker,
    consent: { ...fullWorker.consent, sharePersonalNotes: false },
  });
  assert.equal(noNotes.sharedSummary.clothingCondition, 'wet');
  assert.equal(noNotes.sharedSummary.lastCheckinNote, null);

  const noDetails = filterFollowupByConsent(followup, {
    ...fullWorker,
    consent: { ...fullWorker.consent, shareCheckinDetails: false },
  });
  assert.equal(noDetails.sharedSummary.clothingCondition, null);
  assert.equal(noDetails.sharedSummary.lastCheckinStatus, 'withheld_by_consent');
  assert.equal(noDetails.sharedSummary.lastCheckinNote, null);

  const noOverdue = filterFollowupByConsent(followup, {
    ...fullWorker,
    consent: { ...fullWorker.consent, allowOverdueFollowup: false },
  });
  assert.equal(noOverdue, null);

  const noStatus = filterVisibleFollowups([followup], [
    { ...fullWorker, consent: { ...fullWorker.consent, shareShiftStatus: false } },
  ]);
  assert.equal(noStatus.length, 0);
});
