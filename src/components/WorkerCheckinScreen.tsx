import React, { useState } from 'react';
import { PhoneCall, WifiOff } from 'lucide-react';
import type { ShiftRecord } from '../agent/index.js';

interface WorkerCheckinScreenProps {
  shift: ShiftRecord | null;
  isOnline: boolean;
  onSubmitCheckin: (payload: {
    feeling: 'comfortable' | 'chilly' | 'very_cold';
    clothingCondition: 'dry' | 'damp' | 'wet';
    shelterAvailable: 'yes' | 'no' | 'temporary';
    missingResources: string[];
    symptoms: string[];
    note: string;
  }) => void;
  onGoSetup: () => void;
}

const SYMPTOM_OPTIONS = [
  { key: 'numbness', label: 'Numbness in fingers, toes, or ears', urgent: false },
  { key: 'persistent_shivering', label: 'Persistent shivering', urgent: false },
  { key: 'tingling', label: 'Tingling or stiff skin', urgent: false },
  { key: 'dizziness', label: 'Dizziness or light-headedness', urgent: false },
  { key: 'pale_skin', label: 'Pale, grey, or waxy cold skin', urgent: false },
  { key: 'confusion', label: 'Confusion or slurred speech', urgent: true },
  { key: 'severe_drowsiness', label: 'Severe drowsiness / hard to stay alert', urgent: true },
  { key: 'chest_discomfort', label: 'Chest discomfort or difficulty breathing', urgent: true },
];

const RESOURCE_OPTIONS = [
  { key: 'gloves', label: 'Missing gloves' },
  { key: 'dry_layers', label: 'Missing warm/dry layer' },
  { key: 'warm_drink', label: 'No warm drink available' },
];

export const WorkerCheckinScreen: React.FC<WorkerCheckinScreenProps> = ({
  shift,
  isOnline,
  onSubmitCheckin,
  onGoSetup,
}) => {
  const [feeling, setFeeling] = useState<'comfortable' | 'chilly' | 'very_cold'>('chilly');
  const [clothingCondition, setClothingCondition] = useState<'dry' | 'damp' | 'wet'>('dry');
  const [shelterAvailable, setShelterAvailable] = useState<'yes' | 'no' | 'temporary'>('yes');
  const [missingResources, setMissingResources] = useState<string[]>([]);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!shift) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-[#D8DFE8] bg-white p-8 text-center">
        <h1 className="font-display text-xl font-semibold text-[#0F172A]">No active shift</h1>
        <p className="mt-2 text-sm text-[#475569]">
          Start a shift first so your check-in can update your safety plan and schedule.
        </p>
        <button
          type="button"
          onClick={onGoSetup}
          className="mt-6 rounded-lg bg-[#132B4C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[48px]"
        >
          Set up shift
        </button>
      </div>
    );
  }

  const toggleItem = (list: string[], setList: (v: string[]) => void, key: string) => {
    setList(list.includes(key) ? list.filter((i) => i !== key) : [...list, key]);
  };

  const hasUrgent = symptoms.some(
    (s) => s === 'confusion' || s === 'severe_drowsiness' || s === 'chest_discomfort'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    onSubmitCheckin({
      feeling,
      clothingCondition,
      shelterAvailable,
      missingResources,
      symptoms,
      note,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-7">
      <div>
        <p className="text-xs font-medium text-[#475569]">
          {shift.startTime}–{shift.endTime} · {isOnline ? 'Saves locally (AWS setup pending)' : 'Offline check-in queued locally'}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Short shift check-in
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Takes under 20 seconds. Your answers adapt your action plan immediately on this device.
        </p>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2 rounded-lg border border-[#B45309]/30 bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          You are offline. This check-in will save to IndexedDB and stay marked awaiting sync until connected.
        </div>
      )}

      <fieldset>
        <legend className="text-sm font-semibold text-[#0F172A]">How warm do you feel right now?</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {([
            ['comfortable', 'Comfortable'],
            ['chilly', 'Chilly'],
            ['very_cold', 'Very cold'],
          ] as ['comfortable' | 'chilly' | 'very_cold', string][]).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFeeling(val)}
              className={`rounded-lg border px-3 py-3.5 text-sm font-medium transition-colors min-h-[52px] ${
                feeling === val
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
        <legend className="text-sm font-semibold text-[#0F172A]">Clothing condition</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {([
            ['dry', 'Dry'],
            ['damp', 'Damp'],
            ['wet', 'Wet'],
          ] as ['dry' | 'damp' | 'wet', string][]).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setClothingCondition(val)}
              className={`rounded-lg border px-3 py-3.5 text-sm font-medium transition-colors min-h-[52px] ${
                clothingCondition === val
                  ? val === 'wet'
                    ? 'border-[#B45309] bg-[#B45309] text-white'
                    : 'border-[#132B4C] bg-[#132B4C] text-white'
                  : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:bg-[#EDF0F5]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-[#0F172A]">Warm shelter available nearby?</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {([
            ['yes', 'Yes'],
            ['temporary', 'Temporary'],
            ['no', 'No shelter'],
          ] as ['yes' | 'no' | 'temporary', string][]).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setShelterAvailable(val)}
              className={`rounded-lg border px-3 py-3.5 text-sm font-medium transition-colors min-h-[52px] ${
                shelterAvailable === val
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
        <legend className="text-sm font-semibold text-[#0F172A]">Any missing resources right now? (optional)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {RESOURCE_OPTIONS.map((res) => {
            const active = missingResources.includes(res.key);
            return (
              <button
                key={res.key}
                type="button"
                onClick={() => toggleItem(missingResources, setMissingResources, res.key)}
                className={`rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors min-h-[44px] ${
                  active
                    ? 'border-[#132B4C] bg-[#132B4C] text-white'
                    : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:bg-[#EDF0F5]'
                }`}
                aria-pressed={active}
              >
                {res.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-[#0F172A]">
          Experiencing any concerning signs? (non-diagnostic)
        </legend>
        <p className="mt-0.5 text-xs text-[#475569]">
          ShiftShield never diagnoses medical conditions. Selecting a symptom displays cautious safety steps and medical-care guidance.
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SYMPTOM_OPTIONS.map((sym) => {
            const active = symptoms.includes(sym.key);
            return (
              <button
                key={sym.key}
                type="button"
                onClick={() => toggleItem(symptoms, setSymptoms, sym.key)}
                className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors min-h-[48px] ${
                  active
                    ? sym.urgent
                      ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#B45309] bg-[#FFFBEB] text-[#92400E]'
                    : 'border-[#D8DFE8] bg-white text-[#0F172A] hover:bg-[#EDF0F5]'
                }`}
                aria-pressed={active}
              >
                {sym.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      {hasUrgent && (
        <div className="rounded-xl border border-[#B91C1C] bg-[#FEF2F2] p-4" role="alert">
          <p className="font-display text-sm font-bold text-[#B91C1C]">
            Urgent symptoms selected — seek immediate medical attention
          </p>
          <p className="mt-1 text-xs text-[#7F1D1D]">
            Stop outdoor work, move into dry warmth with another person if possible, and call India's emergency number 112 right away.
          </p>
          <a
            href="tel:112"
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-[#B91C1C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] min-h-[44px]"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Call 112 now
          </a>
        </div>
      )}

      <label className="block">
        <span className="text-sm font-semibold text-[#0F172A]">Short note (optional)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={280}
          rows={2}
          placeholder="e.g. Fog thick near flyover, pausing at tea shelter"
          className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A]"
        />
      </label>

      <div className="space-y-2 pt-1">
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-[#132B4C] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#0E203A] disabled:opacity-60 min-h-[50px]"
        >
          {isSubmitting ? 'Saving check-in…' : 'Save check-in & update safety plan'}
        </button>
        <p className="text-center text-xs text-[#475569]">
          A logged check-in records your reported status only and does not guarantee safety.
        </p>
      </div>
    </form>
  );
};
