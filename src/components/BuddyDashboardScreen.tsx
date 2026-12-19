import React from 'react';
import { AlertTriangle, Clock, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  detect_overdue_checkin,
  type CheckinRecord,
  type FollowupRecord,
  type ShiftRecord,
  type WorkerProfile,
} from '../agent/index.js';
import { CATEGORY_LABELS } from '../services/i18n';

interface BuddyDashboardScreenProps {
  workers: WorkerProfile[];
  shifts: ShiftRecord[];
  checkins: CheckinRecord[];
  followups: FollowupRecord[];
  isOnline: boolean;
  onRefresh: () => void;
  onOpenFollowups: () => void;
  onSimulateOverdue: (shiftId: string) => void;
}

export const BuddyDashboardScreen: React.FC<BuddyDashboardScreenProps> = ({
  workers,
  shifts,
  checkins,
  followups,
  isOnline,
  onRefresh,
  onOpenFollowups,
  onSimulateOverdue,
}) => {
  const consentedWorkers = workers.filter((w) => w.consent.shareShiftStatus);
  const withheldCount = workers.length - consentedWorkers.length;

  const rows = consentedWorkers.map((worker) => {
    const activeShift =
      shifts
        .filter((s) => s.workerId === worker.workerId && s.status === 'active')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] || null;
    const workerCheckins = activeShift
      ? checkins
          .filter((c) => c.shiftId === activeShift.shiftId)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      : [];
    const lastCheckin = workerCheckins[0] || null;
    const overdue = activeShift
      ? detect_overdue_checkin({ shift: activeShift, checkins: workerCheckins })
      : null;
    const openFollowup = followups.find(
      (f) => f.workerId === worker.workerId && f.status === 'open'
    );
    return { worker, activeShift, lastCheckin, overdue, openFollowup };
  });

  const overdueCount = rows.filter((r) => r.overdue?.isOverdue).length;
  const openFollowupCount = followups.filter((f) => f.status === 'open').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#D8DFE8] pb-6">
        <div>
          <p className="text-xs font-medium text-[#475569]">
            Buddy / supervisor workspace · {isOnline ? 'Local IndexedDB view (AWS not deployed)' : 'Offline mode'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Consented worker shifts
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Shows only workers who opted in to shift-status sharing. Sample entries are labeled below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 rounded-lg border border-[#D8DFE8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#EDF0F5] min-h-[44px]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={onOpenFollowups}
            className="inline-flex items-center gap-2 rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[44px]"
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            Follow-ups ({openFollowupCount})
          </button>
        </div>
      </div>

      {/* Quiet numeric overview strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#D8DFE8] bg-[#D8DFE8] sm:grid-cols-4">
        {[
          { label: 'Consented workers', value: consentedWorkers.length },
          { label: 'Active shifts', value: rows.filter((r) => r.activeShift).length },
          { label: 'Overdue check-ins', value: overdueCount },
          { label: 'Open follow-ups', value: openFollowupCount },
        ].map((item) => (
          <div key={item.label} className="bg-white p-5">
            <p className="text-xs font-medium text-[#475569]">{item.label}</p>
            <p className="mt-1 font-mono text-2xl font-medium text-[#0F172A] tabular-nums">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {withheldCount > 0 && (
        <p className="flex items-center gap-2 text-xs text-[#475569]">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {withheldCount} worker profile{withheldCount === 1 ? ' is' : 's are'} hidden because shift-status sharing is turned off.
        </p>
      )}

      {/* Worker status rows */}
      {rows.length === 0 ? (
        <div className="rounded-xl border border-[#D8DFE8] bg-white p-8 text-center">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">No consented workers to display</h2>
          <p className="mt-1 text-sm text-[#475569]">
            Workers appear here only after enabling shift-status sharing in onboarding or settings.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
          {rows.map(({ worker, activeShift, lastCheckin, overdue, openFollowup }) => {
            const followupDisabled = worker.consent.allowOverdueFollowup === false;
            const canShowDetails = !followupDisabled && Boolean(worker.consent.shareCheckinDetails);
            const canShowNotes = canShowDetails && Boolean(worker.consent.sharePersonalNotes);

            return (
              <article key={worker.workerId} className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-medium text-[#475569]">
                      {CATEGORY_LABELS[worker.workCategory]}
                      {activeShift ? ` · Shift ${activeShift.startTime}–${activeShift.endTime}` : ' · No active shift'}
                      {worker.isSample ? ' · Sample data' : ''}
                    </p>
                    <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                      {worker.displayName}
                    </h2>

                    {activeShift && overdue && (
                      <div className="flex items-center gap-2 text-sm">
                        {overdue.isOverdue ? (
                          <>
                            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                            <span className="font-medium text-[#92400E]">
                              Overdue by {overdue.overdueMinutes} min · Not classified as an emergency
                            </span>
                          </>
                        ) : (
                          <>
                            <Clock className="h-4 w-4 shrink-0 text-[#475569]" aria-hidden="true" />
                            <span className="text-[#475569]">{overdue.message}</span>
                          </>
                        )}
                      </div>
                    )}

                    {/* Consent-filtered check-in details aligned with docs/API_CONTRACT.md */}
                    <div className="pt-2 text-xs text-[#475569] space-y-1">
                      <p>
                        <span className="font-medium text-[#0F172A]">Last check-in:</span>{' '}
                        {lastCheckin ? (
                          <span className="font-mono tabular-nums">
                            {new Date(lastCheckin.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            (
                            {lastCheckin.syncStatus === 'synced'
                              ? 'synced'
                              : lastCheckin.recordedOffline
                                ? 'recorded offline · awaiting sync'
                                : 'saved locally'}
                            )
                          </span>
                        ) : (
                          'None logged yet'
                        )}
                      </p>

                      <p>
                        <span className="font-medium text-[#0F172A]">Details:</span>{' '}
                        {canShowDetails && lastCheckin ? (
                          <span className="capitalize">
                            {lastCheckin.clothingCondition} clothing · {lastCheckin.reviewStatus.replace(/_/g, ' ')}
                          </span>
                        ) : canShowDetails ? (
                          <span className="italic">No check-in logged yet</span>
                        ) : (
                          <span className="italic">Withheld by worker consent</span>
                        )}
                      </p>

                      <p>
                        <span className="font-medium text-[#0F172A]">Personal note:</span>{' '}
                        {canShowNotes ? (
                          lastCheckin?.note ? (
                            lastCheckin.note
                          ) : (
                            <span className="italic">No note provided</span>
                          )
                        ) : (
                          <span className="italic">Withheld by worker consent</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {followupDisabled ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569]">
                        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Overdue follow-up disabled by worker preference
                      </span>
                    ) : openFollowup ? (
                      <button
                        type="button"
                        onClick={onOpenFollowups}
                        className="inline-flex items-center rounded-lg border border-[#B45309]/40 bg-[#FFFBEB] px-4 py-2 text-sm font-semibold text-[#92400E] hover:bg-[#FEF3C7] min-h-[44px]"
                      >
                        Open follow-up task
                      </button>
                    ) : activeShift && !overdue?.isOverdue ? (
                      <button
                        type="button"
                        onClick={() => onSimulateOverdue(activeShift.shiftId)}
                        className="inline-flex items-center rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2 text-xs font-medium text-[#475569] hover:bg-[#EDF0F5] min-h-[40px]"
                      >
                        Simulate missed check-in
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs text-[#475569]">
        Note: Remote push notifications are not marked as delivered until AWS API Gateway &amp; backend services are deployed.
      </p>
    </div>
  );
};
