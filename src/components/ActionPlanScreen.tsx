import React from 'react';
import { AlertTriangle, Check, ClipboardCheck, ExternalLink, PhoneCall } from 'lucide-react';
import { detect_overdue_checkin, type CheckinRecord, type ShiftRecord } from '../agent/index.js';
import { CATEGORY_LABELS } from '../services/i18n';

interface ActionPlanScreenProps {
  shift: ShiftRecord | null;
  checkins: CheckinRecord[];
  onToggleAction: (actionId: string) => void;
  onOpenCheckin: () => void;
  onFinishShift: () => void;
  onStartNewShift: () => void;
}

export const ActionPlanScreen: React.FC<ActionPlanScreenProps> = ({
  shift,
  checkins,
  onToggleAction,
  onOpenCheckin,
  onFinishShift,
  onStartNewShift,
}) => {
  if (!shift) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-[#D8DFE8] bg-white p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Ready for your winter shift</h1>
        <p className="mt-2 text-sm text-[#475569]">
          Set up your shift conditions and clothing checklist to generate a personalised offline safety plan.
        </p>
        <button
          type="button"
          onClick={onStartNewShift}
          className="mt-6 rounded-lg bg-[#132B4C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[48px]"
        >
          Start shift setup
        </button>
      </div>
    );
  }

  const shiftCheckins = checkins
    .filter((c) => c.shiftId === shift.shiftId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const overdue = detect_overdue_checkin({ shift, checkins: shiftCheckins });
  const banner = shift.plan.emergencyBanner;
  const remainingCount = shift.plan.actions.filter((a) => !a.completed).length;

  return (
    <div className="space-y-8">
      {/* Header summary */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#D8DFE8] pb-6">
        <div>
          <p className="text-xs font-medium text-[#475569]">
            {CATEGORY_LABELS[shift.workCategory]} · {shift.startTime}–{shift.endTime} ·{' '}
            {shift.plan.exposureLevel} exposure · Every {shift.plan.recommendedCheckInIntervalMin} min
            {shift.isSample ? ' · Sample data' : ''}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Shift safety plan
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#475569]">{shift.plan.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {shift.status === 'active' && (
            <>
              <button
                type="button"
                onClick={onOpenCheckin}
                className="inline-flex items-center gap-2 rounded-lg bg-[#132B4C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[44px]"
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                Complete check-in
              </button>
              <button
                type="button"
                onClick={onFinishShift}
                className="inline-flex items-center rounded-lg border border-[#D8DFE8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#EDF0F5] min-h-[44px]"
              >
                Finish shift
              </button>
            </>
          )}
          {shift.status === 'completed' && (
            <button
              type="button"
              onClick={onStartNewShift}
              className="inline-flex items-center rounded-lg bg-[#132B4C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[44px]"
            >
              Start new shift
            </button>
          )}
        </div>
      </div>

      {/* Symptom caution / urgent medical directive (never a diagnosis) */}
      {banner && (
        <section
          role="alert"
          className={`rounded-xl border p-5 ${
            banner.level === 'urgent'
              ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#7F1D1D]'
              : 'border-[#B45309] bg-[#FFFBEB] text-[#78350F]'
          }`}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base font-bold">{banner.title}</h2>
                <p className="mt-1 text-sm leading-relaxed">{banner.message}</p>
              </div>
            </div>
            <a
              href={`tel:${banner.emergencyNumber}`}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] min-h-[44px] whitespace-nowrap"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              Call {banner.emergencyNumber}
            </a>
          </div>
        </section>
      )}

      {/* Check-in cadence bar */}
      {shift.status === 'active' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            overdue.isOverdue
              ? 'border-[#B45309]/40 bg-[#FFFBEB] text-[#92400E]'
              : 'border-[#D8DFE8] bg-white text-[#0F172A]'
          }`}
        >
          <span>
            <strong>{overdue.stageLabel}.</strong> {overdue.message}
          </span>
          <span className="font-mono text-xs tabular-nums">
            {shiftCheckins.length} check-in{shiftCheckins.length === 1 ? '' : 's'} logged
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Prioritised action checklist */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Prioritised safety actions
            </h2>
            <span className="font-mono text-xs text-[#475569] tabular-nums">
              {remainingCount} remaining
            </span>
          </div>

          <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
            {shift.plan.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => onToggleAction(action.id)}
                className={`flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F7F8FA] min-h-[68px] ${
                  action.completed ? 'opacity-65' : ''
                }`}
                aria-pressed={action.completed}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#475569]">
                    {action.severity === 'critical'
                      ? 'Immediate priority'
                      : action.severity === 'high'
                        ? 'High priority'
                        : 'Routine step'}{' '}
                    · {action.phase.replace('_', ' ')} · {action.sourcePlaybookId}
                  </p>
                  <p
                    className={`mt-1 text-sm font-semibold text-[#0F172A] ${
                      action.completed ? 'line-through' : ''
                    }`}
                  >
                    {action.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">{action.instruction}</p>
                </div>

                <span
                  className={`mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    action.completed
                      ? 'border-[#132B4C] bg-[#132B4C] text-white'
                      : 'border-[#94A3B8] bg-white text-transparent'
                  }`}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>

          <p className="text-xs text-[#475569]">{shift.plan.nonDiagnosticNotice}</p>
        </section>

        {/* Right column: Playbooks + Recent check-ins */}
        <aside className="lg:col-span-4 space-y-6">
          <section className="rounded-xl border border-[#D8DFE8] bg-white p-5">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Referenced playbooks
            </h2>
            <ul className="mt-3 divide-y divide-[#D8DFE8]">
              {shift.plan.referencedPlaybooks.map((pb) => (
                <li key={pb.playbookId} className="py-3 text-xs">
                  <p className="font-mono font-medium text-[#132B4C]">{pb.playbookId}</p>
                  <p className="mt-0.5 font-medium text-[#0F172A]">{pb.topic}</p>
                  <a
                    href={pb.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[#475569] hover:text-[#132B4C] underline underline-offset-2"
                  >
                    {pb.officialSource}
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-[#D8DFE8] bg-white p-5">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Recent check-ins
            </h2>
            {shiftCheckins.length === 0 ? (
              <p className="mt-2 text-xs text-[#475569]">No check-ins logged yet for this shift.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#D8DFE8]">
                {shiftCheckins.slice(0, 4).map((c) => (
                  <li key={c.checkinId} className="py-3 text-xs">
                    <p className="font-mono text-[#475569] tabular-nums">
                      {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ·{' '}
                      {c.syncStatus === 'awaiting_sync'
                        ? 'Awaiting sync (offline)'
                        : c.syncStatus === 'pending_aws_setup'
                          ? 'Saved locally'
                          : 'Synced'}
                    </p>
                    <p className="mt-0.5 font-medium text-[#0F172A] capitalize">
                      {c.feeling.replace('_', ' ')} · {c.clothingCondition} clothing · Shelter: {c.shelterAvailable}
                    </p>
                    {c.note && <p className="mt-0.5 text-[#475569]">{c.note}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
