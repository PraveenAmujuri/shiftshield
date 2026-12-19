import React, { useState } from 'react';
import { ExternalLink, RefreshCw, RotateCcw, WifiOff } from 'lucide-react';
import type { CheckinRecord, Playbook, ShiftRecord, SyncQueueItem, WorkerProfile } from '../agent/index.js';
import { CATEGORY_LABELS, LANGUAGE_LABELS, type AppLanguage } from '../services/i18n';
import { getAwsEndpointLabel, isAwsBackendConfigured, validateApiBaseUrl } from '../services/syncClient';
import { PWAInstallButton } from './PWAInstallButton';

interface HistorySettingsScreenProps {
  worker: WorkerProfile | null;
  shifts: ShiftRecord[];
  checkins: CheckinRecord[];
  playbooks: Playbook[];
  language: AppLanguage;
  simulatedOffline: boolean;
  isOnline: boolean;
  pendingSyncCount: number;
  conflictSyncCount?: number;
  failedSyncCount?: number;
  syncQueueItems?: SyncQueueItem[];
  lastSyncNotice: string;
  onChangeLanguage: (lang: AppLanguage) => void;
  onUpdateConsent: (consent: WorkerProfile['consent']) => void;
  onToggleSimulatedOffline: () => void;
  onManualSync: () => void;
  onRetrySyncItem?: (queueId: string, usePendingPayload: boolean) => void;
  onDiscardSyncItem?: (queueId: string) => void;
  onResetSampleData: () => void;
}

export const HistorySettingsScreen: React.FC<HistorySettingsScreenProps> = ({
  worker,
  shifts,
  checkins,
  playbooks,
  language,
  simulatedOffline,
  isOnline,
  pendingSyncCount,
  conflictSyncCount = 0,
  failedSyncCount = 0,
  syncQueueItems = [],
  lastSyncNotice,
  onChangeLanguage,
  onUpdateConsent,
  onToggleSimulatedOffline,
  onManualSync,
  onRetrySyncItem,
  onDiscardSyncItem,
  onResetSampleData,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const urlStatus = validateApiBaseUrl();
  const attentionItems = syncQueueItems.filter(
    (item) => item.status === 'conflict' || item.status === 'failed'
  );

  const sortedShifts = [...shifts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <div className="space-y-10">
      <div className="border-b border-[#D8DFE8] pb-6">
        <p className="text-xs font-medium text-[#475569]">Local IndexedDB records &amp; preferences</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          History &amp; settings
        </h1>
      </div>

      {/* Sync & offline controls */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D8DFE8] bg-white p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">Offline &amp; AWS sync status</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Connection</dt>
              <dd className="font-medium text-[#0F172A]">
                {isOnline ? 'Online' : simulatedOffline ? 'Offline (test mode)' : 'Offline'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Backend endpoint</dt>
              <dd
                className={`font-mono text-xs text-right break-all ${
                  urlStatus.configured && !urlStatus.valid ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                }`}
              >
                {getAwsEndpointLabel()}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Pending local records</dt>
              <dd className="font-mono tabular-nums text-[#0F172A]">{pendingSyncCount}</dd>
            </div>
            {conflictSyncCount > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#B45309]">Sync conflicts held locally</dt>
                <dd className="font-mono tabular-nums text-[#B45309]">{conflictSyncCount}</dd>
              </div>
            )}
            {failedSyncCount > 0 && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#B91C1C]">Permanent sync errors</dt>
                <dd className="font-mono tabular-nums text-[#B91C1C]">{failedSyncCount}</dd>
              </div>
            )}
          </dl>

          {urlStatus.configured && !urlStatus.valid && (
            <p role="alert" className="rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
              {urlStatus.error}
            </p>
          )}

          {lastSyncNotice && (
            <p className="text-xs text-[#475569] border-t border-[#D8DFE8] pt-3">{lastSyncNotice}</p>
          )}

          {attentionItems.length > 0 && (
            <div className="space-y-2 border-t border-[#D8DFE8] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">Items requiring review</p>
              <ul className="space-y-2">
                {attentionItems.map((item) => (
                  <li
                    key={item.queueId}
                    className={`rounded-lg border p-3 text-xs ${
                      item.status === 'conflict'
                        ? 'border-[#B45309]/40 bg-[#FFFBEB] text-[#78350F]'
                        : 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#7F1D1D]'
                    }`}
                  >
                    <p className="font-medium">
                      {item.status === 'conflict' ? 'Conflict' : 'Permanent error'} · {item.entityType} ({item.endpoint})
                    </p>
                    {item.lastError && <p className="mt-0.5">{item.lastError}</p>}
                    <p className="mt-0.5 font-mono text-[11px] opacity-80">
                      Attempts: {item.attempts || 0}
                      {item.pendingPayload !== undefined ? ' · Newer local update preserved' : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {onRetrySyncItem && (
                        <button
                          type="button"
                          onClick={() => onRetrySyncItem(item.queueId, item.pendingPayload !== undefined)}
                          className="rounded border border-current px-2.5 py-1 font-medium hover:bg-white/60 min-h-[32px]"
                        >
                          {item.pendingPayload !== undefined ? 'Retry with latest' : 'Retry'}
                        </button>
                      )}
                      {onDiscardSyncItem && (
                        <button
                          type="button"
                          onClick={() => onDiscardSyncItem(item.queueId)}
                          className="rounded border border-current/40 px-2.5 py-1 font-medium hover:bg-white/60 min-h-[32px]"
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onManualSync}
              className="inline-flex items-center gap-2 rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0E203A] min-h-[44px]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {isAwsBackendConfigured() ? 'Sync now' : 'Check sync queue'}
            </button>
            <button
              type="button"
              onClick={onToggleSimulatedOffline}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium min-h-[44px] ${
                simulatedOffline
                  ? 'border-[#B45309] bg-[#FFFBEB] text-[#92400E]'
                  : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:bg-[#EDF0F5]'
              }`}
            >
              <WifiOff className="h-4 w-4" aria-hidden="true" />
              {simulatedOffline ? 'Exit offline test' : 'Test offline mode'}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#D8DFE8] bg-white p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">Language &amp; app controls</h2>

          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Preferred language</span>
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as AppLanguage)}
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
            >
              {(['en', 'hi', 'te'] as AppLanguage[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton variant="outline" />

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#D8DFE8] bg-white px-4 py-2.5 text-sm font-medium text-[#475569] hover:text-[#B91C1C] hover:border-[#B91C1C]/40 min-h-[44px]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset sample data
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetSampleData();
                    setConfirmReset(false);
                  }}
                  className="rounded-lg bg-[#B91C1C] px-4 py-2.5 text-sm font-medium text-white min-h-[44px]"
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-[#D8DFE8] px-3 py-2.5 text-sm min-h-[44px]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Live consent editor */}
      {worker && (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Sharing consent ({worker.displayName})
          </h2>
          <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
            {[
              { key: 'shareShiftStatus' as const, title: 'Share shift status with buddy/supervisor', disabled: false },
              { key: 'shareCheckinDetails' as const, title: 'Share clothing & check-in summary details', disabled: !worker.consent.shareShiftStatus },
              { key: 'sharePersonalNotes' as const, title: 'Share optional typed check-in notes', disabled: !worker.consent.shareShiftStatus || !worker.consent.shareCheckinDetails },
              { key: 'allowOverdueFollowup' as const, title: 'Allow staged follow-up on overdue check-ins', disabled: !worker.consent.shareShiftStatus },
            ].map((item) => (
              <label
                key={item.key}
                className={`flex items-center justify-between gap-4 px-5 py-3.5 ${
                  item.disabled ? 'opacity-50' : 'cursor-pointer hover:bg-[#F7F8FA]'
                }`}
              >
                <span className="text-sm font-medium text-[#0F172A]">{item.title}</span>
                <input
                  type="checkbox"
                  checked={worker.consent[item.key]}
                  disabled={item.disabled}
                  onChange={() => {
                    const next = { ...worker.consent, [item.key]: !worker.consent[item.key] };
                    if (!next.shareShiftStatus) {
                      next.shareCheckinDetails = false;
                      next.sharePersonalNotes = false;
                      next.allowOverdueFollowup = false;
                    }
                    if (!next.shareCheckinDetails) {
                      next.sharePersonalNotes = false;
                    }
                    onUpdateConsent(next);
                  }}
                  className="h-5 w-5 shrink-0 accent-[#132B4C]"
                />
              </label>
            ))}
          </div>
        </section>
      )}

      {/* Shift history */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#0F172A]">Shift history</h2>
        <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
          {sortedShifts.map((s) => {
            const count = checkins.filter((c) => c.shiftId === s.shiftId).length;
            return (
              <div key={s.shiftId} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {s.workerName} · {CATEGORY_LABELS[s.workCategory]}
                    {s.isSample ? ' · Sample data' : ''}
                  </p>
                  <p className="text-xs text-[#475569] font-mono tabular-nums">
                    {s.startTime}–{s.endTime} · {s.outdoorHours}h outdoor · {count} check-in{count === 1 ? '' : 's'} · {s.status}
                  </p>
                </div>
                <span className="text-xs text-[#475569]">
                  {s.syncStatus === 'awaiting_sync'
                    ? 'Awaiting sync'
                    : s.syncStatus === 'pending_aws_setup'
                      ? 'Local (AWS pending)'
                      : 'Synced'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bundled playbooks reference */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#0F172A]">Offline bundled safety playbooks</h2>
        <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
          {playbooks.map((pb) => (
            <details key={pb.playbookId} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#0F172A]">
                <span>
                  <span className="font-mono text-xs text-[#132B4C] mr-2">{pb.playbookId}</span>
                  {pb.topic}
                </span>
                <span className="text-xs font-normal text-[#475569] group-open:hidden">Read</span>
                <span className="text-xs font-normal text-[#475569] hidden group-open:inline">Hide</span>
              </summary>
              <div className="mt-3 space-y-2 text-xs text-[#475569]">
                <p><strong>Applies to:</strong> {pb.applicableSituation}</p>
                <ul className="list-disc pl-5 space-y-1">
                  {pb.recommendedActions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
                <p><strong>Escalation:</strong> {pb.escalationGuidance}</p>
                <a
                  href={pb.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#132B4C] underline underline-offset-2"
                >
                  {pb.officialSource} ({pb.version}, reviewed {pb.lastReviewedDate})
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
};
