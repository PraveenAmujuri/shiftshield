import React, { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type {
  MoistureLevel,
  PerceivedCold,
  ShelterAccess,
  VisibilityLevel,
  WindLevel,
  WorkerProfile,
} from '../agent/index.js';
import { CATEGORY_LABELS } from '../services/i18n';
import { validateShiftSetupInput } from '../services/shiftValidation';

interface ShiftSetupScreenProps {
  worker: WorkerProfile;
  onProceedToReadiness: (config: {
    startTime: string;
    endTime: string;
    outdoorHours: number;
    perceivedCold: PerceivedCold;
    windLevel: WindLevel;
    moisture: MoistureLevel;
    visibility: VisibilityLevel;
    shelterAccess: ShelterAccess;
    hasBuddy: boolean;
  }) => void;
  onEditProfile: () => void;
}

export const ShiftSetupScreen: React.FC<ShiftSetupScreenProps> = ({
  worker,
  onProceedToReadiness,
  onEditProfile,
}) => {
  const [startTime, setStartTime] = useState(worker.typicalStartTime);
  const [endTime, setEndTime] = useState(worker.typicalEndTime);
  const [outdoorHoursInput, setOutdoorHoursInput] = useState(String(worker.typicalOutdoorHours));
  const [perceivedCold, setPerceivedCold] = useState<PerceivedCold>('very_cold');
  const [windLevel, setWindLevel] = useState<WindLevel>('breezy');
  const [moisture, setMoisture] = useState<MoistureLevel>('fog_damp');
  const [visibility, setVisibility] = useState<VisibilityLevel>('hazy');
  const [shelterAccess, setShelterAccess] = useState<ShelterAccess>(worker.shelterAccess);
  const hasBuddy = Boolean(worker.buddyName.trim());

  const validation = useMemo(
    () =>
      validateShiftSetupInput({
        workCategory: worker.workCategory,
        startTime,
        endTime,
        outdoorHours: outdoorHoursInput,
        perceivedCold,
        windLevel,
        moisture,
        visibility,
        shelterAccess,
        hasBuddy,
      }),
    [worker.workCategory, startTime, endTime, outdoorHoursInput, perceivedCold, windLevel, moisture, visibility, shelterAccess, hasBuddy]
  );

  const liveAssessment = validation.assessment;

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid || validation.outdoorHoursNumber === null) {
      return;
    }
    onProceedToReadiness({
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      outdoorHours: validation.outdoorHoursNumber,
      perceivedCold,
      windLevel,
      moisture,
      visibility,
      shelterAccess,
      hasBuddy,
    });
  };

  return (
    <form onSubmit={handleContinue} noValidate className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#475569]">
            {worker.displayName} · {CATEGORY_LABELS[worker.workCategory]} · Offline assessment
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Set up today's shift
          </h1>
        </div>
        <button
          type="button"
          onClick={onEditProfile}
          className="text-sm font-medium text-[#132B4C] underline underline-offset-4 self-start sm:self-auto min-h-[44px]"
        >
          Edit profile &amp; consent
        </button>
      </div>

      {validation.errors.general && (
        <div role="alert" className="rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
          {validation.errors.general}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Form column */}
        <div className="lg:col-span-7 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-sm font-medium text-[#0F172A]">Start time</span>
              <input
                type="time"
                value={startTime}
                aria-invalid={Boolean(validation.errors.startTime)}
                onChange={(e) => setStartTime(e.target.value)}
                className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px] ${
                  validation.errors.startTime ? 'border-[#B91C1C]' : 'border-[#D8DFE8]'
                }`}
              />
              {validation.errors.startTime && (
                <span role="alert" className="mt-1 block text-xs text-[#B91C1C]">
                  {validation.errors.startTime}
                </span>
              )}
            </label>
            <label className="block">
              <span className="text-sm font-medium text-[#0F172A]">End time</span>
              <input
                type="time"
                value={endTime}
                aria-invalid={Boolean(validation.errors.endTime)}
                onChange={(e) => setEndTime(e.target.value)}
                className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px] ${
                  validation.errors.endTime ? 'border-[#B91C1C]' : 'border-[#D8DFE8]'
                }`}
              />
              {validation.errors.endTime && (
                <span role="alert" className="mt-1 block text-xs text-[#B91C1C]">
                  {validation.errors.endTime}
                </span>
              )}
            </label>
            <label className="block">
              <span className="text-sm font-medium text-[#0F172A]">Outdoor hours</span>
              <input
                type="number"
                min={0}
                max={24}
                step={0.5}
                value={outdoorHoursInput}
                aria-invalid={Boolean(validation.errors.outdoorHours)}
                onChange={(e) => setOutdoorHoursInput(e.target.value)}
                className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px] ${
                  validation.errors.outdoorHours ? 'border-[#B91C1C]' : 'border-[#D8DFE8]'
                }`}
              />
              {validation.errors.outdoorHours && (
                <span role="alert" className="mt-1 block text-xs text-[#B91C1C]">
                  {validation.errors.outdoorHours}
                </span>
              )}
            </label>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-[#0F172A]">How cold does it feel outside right now?</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([
                ['cool', 'Cool'],
                ['cold', 'Cold'],
                ['very_cold', 'Very cold'],
                ['extreme_cold', 'Extreme'],
              ] as [PerceivedCold, string][]).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPerceivedCold(val)}
                  className={`rounded-lg border px-3 py-3 text-sm font-medium transition-colors min-h-[48px] ${
                    perceivedCold === val
                      ? 'border-[#132B4C] bg-[#132B4C] text-white'
                      : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:bg-[#EDF0F5]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="text-sm font-medium text-[#0F172A]">Wind exposure</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([
                  ['calm', 'Calm'],
                  ['breezy', 'Breezy'],
                  ['strong', 'Strong'],
                ] as [WindLevel, string][]).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setWindLevel(val)}
                    className={`rounded-lg border px-2 py-2.5 text-sm font-medium transition-colors min-h-[44px] ${
                      windLevel === val
                        ? 'border-[#132B4C] bg-[#132B4C] text-white'
                        : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:bg-[#EDF0F5]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-medium text-[#0F172A]">Moisture / dampness</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([
                  ['dry', 'Dry'],
                  ['fog_damp', 'Fog/damp'],
                  ['rain_wet', 'Rain/wet'],
                ] as [MoistureLevel, string][]).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMoisture(val)}
                    className={`rounded-lg border px-2 py-2.5 text-sm font-medium transition-colors min-h-[44px] ${
                      moisture === val
                        ? 'border-[#132B4C] bg-[#132B4C] text-white'
                        : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:bg-[#EDF0F5]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium text-[#0F172A]">Visibility</span>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as VisibilityLevel)}
                className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
              >
                <option value="clear">Clear</option>
                <option value="hazy">Hazy / mist</option>
                <option value="dense_fog">Dense fog</option>
              </select>
            </label>

            <label className="block">
              <span className="text-sm font-medium text-[#0F172A]">Warm shelter access on this shift</span>
              <select
                value={shelterAccess}
                onChange={(e) => setShelterAccess(e.target.value as ShelterAccess)}
                className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
              >
                <option value="consistent">Consistent indoor break room</option>
                <option value="intermittent">Intermittent shelter</option>
                <option value="none">No warm shelter nearby</option>
              </select>
            </label>
          </div>
        </div>

        {/* Live deterministic assessment summary */}
        <aside className="lg:col-span-5">
          <div className="rounded-xl border border-[#D8DFE8] bg-white p-6">
            <p className="text-xs font-medium text-[#475569]">Deterministic condition preview</p>
            {liveAssessment ? (
              <>
                <div className="mt-3 flex items-baseline justify-between gap-4 border-b border-[#D8DFE8] pb-4">
                  <p className="font-display text-2xl font-bold capitalize text-[#0F172A]">
                    {liveAssessment.exposureLevel} exposure
                  </p>
                  <span className="font-mono text-sm font-medium text-[#132B4C] tabular-nums">
                    Check-in: {liveAssessment.recommendedCheckInIntervalMin}m
                  </span>
                </div>

                <div className="mt-4 space-y-2 text-sm text-[#475569]">
                  <p className="font-medium text-[#0F172A]">Factors included in this rule-based plan:</p>
                  <ul className="space-y-1.5 list-disc pl-5">
                    {liveAssessment.drivers.map((driver) => (
                      <li key={driver}>{driver}</li>
                    ))}
                  </ul>
                </div>

                <p className="mt-5 border-t border-[#D8DFE8] pt-4 text-xs text-[#475569]">
                  {liveAssessment.note}
                </p>
              </>
            ) : (
              <div className="mt-3 rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
                Enter valid shift start/end times and outdoor hours (0–24) to preview your rule-based assessment.
              </div>
            )}

            <button
              type="submit"
              disabled={!validation.valid}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#132B4C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0E203A] disabled:cursor-not-allowed disabled:opacity-50 min-h-[48px]"
            >
              Check readiness &amp; gear
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>
    </form>
  );
};
