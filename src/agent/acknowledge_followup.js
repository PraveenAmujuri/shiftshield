/**
 * Records buddy/supervisor acknowledgement and concrete action taken on a follow-up.
 */

const VALID_ACTIONS = new Set([
  'sent_message',
  'called_worker',
  'spoke_with_worker',
  'contacted_supervisor',
  'checked_shelter_break',
  'called_emergency_112',
]);

/**
 * Validates and marks a follow-up task acknowledged.
 * @param {object} params
 * @param {object} params.followup
 * @param {string} params.buddyName
 * @param {string} params.actionTaken
 * @param {string} [params.outcomeNote]
 * @param {boolean} [params.isOnline]
 */
export function acknowledge_followup({
  followup,
  buddyName,
  actionTaken,
  outcomeNote = '',
  isOnline = true,
  acknowledgedAt,
  allowUpdate = false,
}) {
  if (!followup || typeof followup !== 'object') {
    throw new Error('acknowledge_followup: followup record is required.');
  }
  if (followup.status === 'acknowledged' && !allowUpdate) {
    throw new Error('acknowledge_followup: follow-up has already been acknowledged.');
  }
  if (!buddyName || typeof buddyName !== 'string' || !buddyName.trim()) {
    throw new Error('acknowledge_followup: buddyName is required.');
  }
  if (!VALID_ACTIONS.has(actionTaken)) {
    throw new Error('acknowledge_followup: select a valid follow-up action.');
  }
  if (outcomeNote !== undefined && typeof outcomeNote !== 'string') {
    throw new Error('acknowledge_followup: outcomeNote must be a string.');
  }

  const timestamp =
    typeof acknowledgedAt === 'string' && acknowledgedAt.trim()
      ? acknowledgedAt.trim()
      : new Date().toISOString();

  return {
    ...followup,
    status: 'acknowledged',
    acknowledgedAt: timestamp,
    acknowledgedBy: buddyName.trim(),
    actionTaken,
    outcomeNote: outcomeNote.trim().slice(0, 280),
    syncStatus: isOnline ? 'pending_aws_setup' : 'awaiting_sync',
    notificationDeliveredRemote: false,
  };
}
