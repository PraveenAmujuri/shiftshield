import type { FollowupRecord, WorkerProfile } from '../agent/index.js';

/**
 * Re-applies current worker consent preferences to an existing follow-up record.
 * Returns null if the worker has revoked shift-status sharing or overdue follow-up permission.
 */
export function filterFollowupByConsent(
  followup: FollowupRecord,
  worker: WorkerProfile | undefined | null
): FollowupRecord | null {
  if (!worker) {
    return null;
  }

  const consent = worker.consent;
  if (!consent?.shareShiftStatus || consent.allowOverdueFollowup === false) {
    return null;
  }

  const allowDetails = Boolean(consent.shareCheckinDetails);
  const allowNotes = Boolean(allowDetails && consent.sharePersonalNotes);

  return {
    ...followup,
    sharedSummary: {
      ...followup.sharedSummary,
      workerDisplayName: worker.displayName || followup.sharedSummary.workerDisplayName,
      clothingCondition: allowDetails ? followup.sharedSummary.clothingCondition : null,
      lastCheckinStatus: allowDetails ? followup.sharedSummary.lastCheckinStatus : 'withheld_by_consent',
      lastCheckinNote: allowNotes ? followup.sharedSummary.lastCheckinNote : null,
    },
  };
}

/**
 * Filters and redacts all follow-ups against the latest worker consent records.
 */
export function filterVisibleFollowups(
  followups: FollowupRecord[],
  workers: WorkerProfile[]
): FollowupRecord[] {
  const byWorker = new Map<string, WorkerProfile>();
  for (const w of workers) {
    byWorker.set(w.workerId, w);
  }

  const visible: FollowupRecord[] = [];
  for (const fup of followups) {
    const filtered = filterFollowupByConsent(fup, byWorker.get(fup.workerId));
    if (filtered) {
      visible.push(filtered);
    }
  }
  return visible;
}
