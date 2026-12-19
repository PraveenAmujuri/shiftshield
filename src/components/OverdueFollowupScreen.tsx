import React, { useState } from 'react';
import { CheckCircle2, Info, PhoneCall } from 'lucide-react';
import type { FollowupRecord } from '../agent/index.js';
import { ACTION_TAKEN_LABELS, CATEGORY_LABELS } from '../services/i18n';

interface OverdueFollowupScreenProps {
  followups: FollowupRecord[];
  onAcknowledge: (params: {
    followupId: string;
    buddyName: string;
    actionTaken: string;
    outcomeNote: string;
  }) => void;
}

export const OverdueFollowupScreen: React.FC<OverdueFollowupScreenProps> = ({
  followups,
  onAcknowledge,
}) => {
  const [buddyName, setBuddyName] = useState('Kavita Nair');
  const [actionByFollowup, setActionByFollowup] = useState<Record<string, string>>({});
  const [noteByFollowup, setNoteByFollowup] = useState<Record<string, string>>({});
  const [errorByFollowup, setErrorByFollowup] = useState<Record<string, string>>({});

  const handleSubmit = (fup: FollowupRecord) => {
    const actionTaken = actionByFollowup[fup.followupId] || 'called_worker';
    if (!buddyName.trim()) {
      setErrorByFollowup((p) => ({ ...p, [fup.followupId]: 'Enter your name to log acknowledgement.' }));
      return;
    }
    setErrorByFollowup((p) => ({ ...p, [fup.followupId]: '' }));
    onAcknowledge({
      followupId: fup.followupId,
      buddyName: buddyName.trim(),
      actionTaken,
      outcomeNote: noteByFollowup[fup.followupId] || '',
    });
  };

  const openList = followups.filter((f) => f.status === 'open');
  const doneList = followups.filter((f) => f.status === 'acknowledged');

  return (
    <div className="space-y-8">
      <div className="border-b border-[#D8DFE8] pb-6">
        <p className="text-xs font-medium text-[#475569]">Staged coordination protocol · PB-CW-007</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Overdue check-ins &amp; follow-up
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#475569]">
          A missed check-in is not automatically classified as an emergency. Use calm, staged outreach and respect each worker's sharing preferences.
        </p>
      </div>

      {/* 3-stage calm guide */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { step: 'Stage 1 · 0–15 min', text: 'Allow a short buffer. Worker may be riding or inside a low-signal area.' },
          { step: 'Stage 2 · 15–30 min', text: 'Send a calm message or place a brief check-in call to the worker.' },
          { step: 'Stage 3 · 30+ min', text: 'Contact the shift supervisor. Only call 112 if credible distress exists.' },
        ].map((item) => (
          <div key={item.step} className="rounded-lg border border-[#D8DFE8] bg-white p-4">
            <p className="font-mono text-xs font-medium text-[#132B4C]">{item.step}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">{item.text}</p>
          </div>
        ))}
      </div>

      <label className="block max-w-sm">
        <span className="text-sm font-medium text-[#0F172A]">Buddy / supervisor name logging actions</span>
        <input
          type="text"
          value={buddyName}
          onChange={(e) => setBuddyName(e.target.value)}
          className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
        />
      </label>

      {openList.length === 0 ? (
        <div className="rounded-xl border border-[#D8DFE8] bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-6 w-6 text-[#166534]" aria-hidden="true" />
          <h2 className="mt-2 font-display text-lg font-semibold text-[#0F172A]">No open follow-ups</h2>
          <p className="mt-1 text-sm text-[#475569]">
            All overdue tasks have been acknowledged locally.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {openList.map((fup) => (
            <article key={fup.followupId} className="rounded-xl border border-[#B45309]/40 bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[#D8DFE8] pb-4">
                <div>
                  <p className="text-xs font-medium text-[#92400E]">
                    {fup.stageLabel} · Missed check-in (not auto-emergency)
                    {fup.isSample ? ' · Sample data' : ''}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#0F172A]">
                    {fup.sharedSummary.workerDisplayName}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#475569]">
                    {CATEGORY_LABELS[fup.sharedSummary.workCategory]} · Shift {fup.sharedSummary.shiftWindow} ·{' '}
                    <span className="font-mono tabular-nums">{fup.overdueMinutes} min overdue</span>
                  </p>
                </div>

                <a
                  href="tel:112"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] min-h-[40px] self-start"
                >
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  112 (only if urgent)
                </a>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-[#0F172A]">Permitted context shared by worker</p>
                  <ul className="space-y-1 text-xs text-[#475569]">
                    <li>
                      Clothing:{' '}
                      <span className="text-[#0F172A]">
                        {fup.sharedSummary.clothingCondition || 'Withheld by worker consent'}
                      </span>
                    </li>
                    <li>
                      Check-in summary:{' '}
                      <span className="text-[#0F172A]">
                        {fup.sharedSummary.lastCheckinStatus === 'withheld_by_consent'
                          ? 'Withheld by worker consent'
                          : fup.sharedSummary.lastCheckinStatus.replace(/_/g, ' ')}
                      </span>
                    </li>
                    <li>
                      Note:{' '}
                      <span className="text-[#0F172A]">
                        {fup.sharedSummary.lastCheckinNote === null
                          ? 'Withheld by worker consent'
                          : fup.sharedSummary.lastCheckinNote || 'None'}
                      </span>
                    </li>
                  </ul>

                  <p className="pt-2 text-xs font-semibold text-[#0F172A]">Recommended steps</p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-[#475569]">
                    {fup.recommendedSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-4">
                  <label className="block">
                    <span className="text-sm font-medium text-[#0F172A]">Action taken</span>
                    <select
                      value={actionByFollowup[fup.followupId] || 'called_worker'}
                      onChange={(e) =>
                        setActionByFollowup((p) => ({ ...p, [fup.followupId]: e.target.value }))
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm min-h-[44px]"
                    >
                      {Object.entries(ACTION_TAKEN_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0F172A]">Outcome note</span>
                    <textarea
                      rows={2}
                      maxLength={280}
                      value={noteByFollowup[fup.followupId] || ''}
                      onChange={(e) =>
                        setNoteByFollowup((p) => ({ ...p, [fup.followupId]: e.target.value }))
                      }
                      placeholder="e.g. Worker replied from indoor shelter break; resuming in 10 min."
                      className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm"
                    />
                  </label>

                  {errorByFollowup[fup.followupId] && (
                    <p className="text-xs text-[#B91C1C]" role="alert">
                      {errorByFollowup[fup.followupId]}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSubmit(fup)}
                    className="w-full rounded-lg bg-[#132B4C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[48px]"
                  >
                    Acknowledge &amp; log follow-up
                  </button>

                  <p className="flex items-start gap-1.5 text-xs text-[#475569]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Remote delivery status:{' '}
                    {fup.syncStatus === 'synced'
                      ? 'Synced.'
                      : fup.syncStatus === 'awaiting_sync'
                        ? 'Awaiting sync. Logged safely in IndexedDB.'
                        : 'Not sent (AWS deployment pending). Logged safely in IndexedDB.'}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {doneList.length > 0 && (
        <section className="space-y-3 border-t border-[#D8DFE8] pt-6">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">Acknowledged follow-ups</h2>
          <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
            {doneList.map((fup) => (
              <div key={fup.followupId} className="p-4 text-sm">
                <p className="font-semibold text-[#0F172A]">
                  {fup.sharedSummary.workerDisplayName} — {ACTION_TAKEN_LABELS[fup.actionTaken] || fup.actionTaken}
                </p>
                <p className="mt-0.5 text-xs text-[#475569]">
                  By {fup.acknowledgedBy} ·{' '}
                  {fup.acknowledgedAt
                    ? new Date(fup.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : ''}{' '}
                  ·{' '}
                  {fup.syncStatus === 'synced'
                    ? 'Synced'
                    : fup.syncStatus === 'awaiting_sync'
                      ? 'Awaiting sync'
                      : 'Saved locally (AWS pending)'}
                </p>
                {fup.outcomeNote && <p className="mt-1 text-xs text-[#0F172A]">{fup.outcomeNote}</p>}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
