import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import {
  check_readiness_gaps,
  type GearState,
  type ShiftAssessment,
} from '../agent/index.js';

interface ReadinessChecklistScreenProps {
  initialGear: GearState;
  assessment: ShiftAssessment;
  onBack: () => void;
  onStartShift: (gearState: GearState) => void;
}

const ITEMS: { key: keyof GearState; label: string; hint: string }[] = [
  { key: 'layeredClothing', label: 'Loose layered warm clothing', hint: 'Two or more insulating layers under a wind-resistant coat.' },
  { key: 'gloves', label: 'Insulated dry gloves', hint: 'Covers fingers fully; avoid damp thin cotton gloves.' },
  { key: 'headEarCover', label: 'Cap, muffler, or ear cover', hint: 'Protects head, ears, and neck from wind chill.' },
  { key: 'warmSocksFootwear', label: 'Dry thick socks & closed footwear', hint: 'Non-tight shoes that preserve circulation.' },
  { key: 'warmLiquid', label: 'Warm drink or insulated flask', hint: 'Warm water, tea, or soup (no alcohol).' },
  { key: 'spareDryLayer', label: 'Spare dry gloves or inner layer', hint: 'Useful if fog, sweat, or rain dampens gear.' },
  { key: 'reflectiveGear', label: 'Reflective strip or high-vis vest', hint: 'Worn over outer winter layers in dusk, fog, or night shifts.' },
  { key: 'phoneBatteryReady', label: 'Charged phone in inner pocket', hint: 'Cold drains batteries faster when exposed outside.' },
];

export const ReadinessChecklistScreen: React.FC<ReadinessChecklistScreenProps> = ({
  initialGear,
  assessment,
  onBack,
  onStartShift,
}) => {
  const [gear, setGear] = useState<GearState>(initialGear);

  const readiness = useMemo(
    () => check_readiness_gaps(gear, assessment),
    [gear, assessment]
  );

  const toggle = (key: keyof GearState) => {
    setGear((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] mb-2 min-h-[36px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to shift setup
          </button>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Personalised readiness checklist
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Confirm what you actually have right now. Missing items are added to your safety plan automatically.
          </p>
        </div>
        <p className="font-mono text-sm font-medium text-[#0F172A] tabular-nums">
          {readiness.confirmedCount} confirmed · {readiness.gapCount} gap{readiness.gapCount === 1 ? '' : 's'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
            {ITEMS.map((item) => {
              const checked = gear[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggle(item.key)}
                  className="flex w-full items-start justify-between gap-4 px-4 py-4 text-left hover:bg-[#F7F8FA] min-h-[60px]"
                  aria-pressed={checked}
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">{item.label}</p>
                    <p className="mt-0.5 text-xs text-[#475569]">{item.hint}</p>
                  </div>
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      checked
                        ? 'border-[#132B4C] bg-[#132B4C] text-white'
                        : 'border-[#94A3B8] bg-white text-transparent'
                    }`}
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-xl border border-[#D8DFE8] bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              {readiness.gapCount === 0
                ? 'Baseline items confirmed'
                : `${readiness.gapCount} preparation gap${readiness.gapCount === 1 ? '' : 's'} flagged`}
            </h2>

            {readiness.gaps.length > 0 ? (
              <ul className="mt-4 divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
                {readiness.gaps.map((gap) => (
                  <li key={gap.id} className="py-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          gap.severity === 'critical' || gap.severity === 'high'
                            ? 'text-[#B45309]'
                            : 'text-[#64748B]'
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">{gap.label}</p>
                        <p className="mt-0.5 text-xs text-[#475569]">{gap.recommendedAction}</p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-[#475569]">
                All applicable preparation items are checked. Keep warm breaks scheduled every {assessment.recommendedCheckInIntervalMin} minutes.
              </p>
            )}

            <p className="mt-4 text-xs text-[#475569]">{readiness.disclaimer}</p>

            <button
              type="button"
              onClick={() => onStartShift(gear)}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#132B4C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[48px]"
            >
              Start shift &amp; generate safety plan
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
