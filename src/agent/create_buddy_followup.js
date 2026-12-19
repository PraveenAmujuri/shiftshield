/**
 * Creates a privacy-respecting staged buddy follow-up task when a check-in is overdue.
 * Filters out private wellness notes unless worker explicitly consented to share details.
 */

/**
 * Generates a staged follow-up record scoped strictly by worker consent.
 * @param {object} params
 * @param {object} params.worker
 * @param {object} params.shift
 * @param {object} params.overdueResult
 * @param {object} [params.lastCheckin]
 */
export function create_buddy_followup({ worker, shift, overdueResult, lastCheckin = null }) {
  if (!worker || !shift || !overdueResult) {
    throw new Error('create_buddy_followup: worker, shift, and overdueResult are required.');
  }

  const consent = worker.consent || {};
  if (!consent.shareShiftStatus) {
    return {
      created: false,
      code: 'consent_shift_status_disabled',
      reason: 'Follow-up is unavailable because shift-status sharing is turned off by worker preference.',
      followup: null,
    };
  }

  if (consent.allowOverdueFollowup === false) {
    return {
      created: false,
      code: 'consent_overdue_followup_disabled',
      reason: 'Overdue follow-up is turned off by worker preference. No private shift or check-in details were shared.',
      followup: null,
    };
  }

  if (!overdueResult.isOverdue) {
    return {
      created: false,
      reason: 'Check-in is not overdue; no follow-up needed.',
      followup: null,
    };
  }

  const stageSteps = {
    stage_1_wait: [
      'Wait briefly (0–15 min) in case the worker is riding or offline.',
      'Confirm no routine break alert was expected.',
    ],
    stage_2_reach_out: [
      'Send a calm SMS or message to confirm the worker is okay to pause and reply.',
      'Place a brief phone call to the worker\'s primary contact number.',
    ],
    stage_3_escalate_contact: [
      'Retry direct call once if earlier message received no reply.',
      'Contact the assigned shift supervisor or depot lead to check shift status.',
      'Only call 112 if there is a credible distress sign or inability to verify worker wellbeing through staged steps.',
    ],
  };

  const sharedSummary = {
    workerDisplayName: worker.displayName || 'Assigned worker',
    workCategory: shift.workCategory,
    shiftWindow: `${shift.startTime}–${shift.endTime}`,
    lastCheckinAt: overdueResult.lastCheckinAt,
    overdueMinutes: overdueResult.overdueMinutes,
    lastCheckinStatus:
      consent.shareCheckinDetails && lastCheckin ? lastCheckin.reviewStatus : 'withheld_by_consent',
    lastCheckinNote:
      consent.shareCheckinDetails && lastCheckin && consent.sharePersonalNotes
        ? lastCheckin.note || ''
        : null,
    clothingCondition:
      consent.shareCheckinDetails && lastCheckin ? lastCheckin.clothingCondition : null,
  };

  const followupId = `fup_${shift.shiftId}_${overdueResult.stage}`;

  return {
    created: true,
    reason: `Created staged follow-up (${overdueResult.stage}) respecting worker sharing preferences.`,
    followup: {
      followupId,
      shiftId: shift.shiftId,
      workerId: worker.workerId,
      buddyId: worker.buddyId || 'buddy_sample_01',
      status: 'open',
      stage: overdueResult.stage,
      stageLabel: overdueResult.stageLabel,
      overdueMinutes: overdueResult.overdueMinutes,
      createdAt: new Date().toISOString(),
      acknowledgedAt: null,
      acknowledgedBy: null,
      actionTaken: '',
      outcomeNote: '',
      classification: 'missed_checkin_not_emergency',
      recommendedSteps: stageSteps[overdueResult.stage] || stageSteps.stage_2_reach_out,
      sharedSummary,
      syncStatus: 'pending_aws_setup',
      notificationDeliveredRemote: false,
    },
  };
}
