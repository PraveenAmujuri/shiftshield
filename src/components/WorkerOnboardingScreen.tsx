import React, { useState } from 'react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import type { GearState, ShelterAccess, WorkCategory, WorkerProfile } from '../agent/index.js';
import { LANGUAGE_LABELS, type AppLanguage } from '../services/i18n';

interface WorkerOnboardingScreenProps {
  existingWorker: WorkerProfile | null;
  onSave: (profile: WorkerProfile) => void;
}

const GEAR_OPTIONS: { key: keyof GearState; label: string }[] = [
  { key: 'layeredClothing', label: 'Loose layered warm clothing' },
  { key: 'gloves', label: 'Insulated dry gloves' },
  { key: 'headEarCover', label: 'Cap, muffler, or ear cover' },
  { key: 'warmSocksFootwear', label: 'Thick dry socks & closed footwear' },
  { key: 'warmLiquid', label: 'Warm drink / insulated flask' },
  { key: 'spareDryLayer', label: 'Spare dry gloves or inner layer' },
  { key: 'reflectiveGear', label: 'Reflective strip or high-vis vest' },
  { key: 'phoneBatteryReady', label: 'Charged phone (kept warm inside pocket)' },
];

export const WorkerOnboardingScreen: React.FC<WorkerOnboardingScreenProps> = ({
  existingWorker,
  onSave,
}) => {
  const [displayName, setDisplayName] = useState(existingWorker?.displayName || '');
  const [workCategory, setWorkCategory] = useState<WorkCategory>(existingWorker?.workCategory || 'delivery');
  const [startTime, setStartTime] = useState(existingWorker?.typicalStartTime || '19:30');
  const [endTime, setEndTime] = useState(existingWorker?.typicalEndTime || '02:30');
  const [outdoorHours, setOutdoorHours] = useState(existingWorker?.typicalOutdoorHours ?? 5);
  const [shelterAccess, setShelterAccess] = useState<ShelterAccess>(existingWorker?.shelterAccess || 'intermittent');
  const [buddyName, setBuddyName] = useState(existingWorker?.buddyName || 'Kavita Nair');
  const [buddyContactLabel, setBuddyContactLabel] = useState(existingWorker?.buddyContactLabel || 'Shift lead · North Zone Hub');
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>(existingWorker?.preferredLanguage || 'en');
  const [gear, setGear] = useState<GearState>(
    existingWorker?.availableGear || {
      layeredClothing: true,
      gloves: true,
      headEarCover: true,
      warmSocksFootwear: true,
      warmLiquid: false,
      spareDryLayer: false,
      reflectiveGear: true,
      phoneBatteryReady: true,
    }
  );
  const [shareShiftStatus, setShareShiftStatus] = useState(existingWorker?.consent.shareShiftStatus ?? true);
  const [shareCheckinDetails, setShareCheckinDetails] = useState(existingWorker?.consent.shareCheckinDetails ?? false);
  const [sharePersonalNotes, setSharePersonalNotes] = useState(existingWorker?.consent.sharePersonalNotes ?? false);
  const [allowOverdueFollowup, setAllowOverdueFollowup] = useState(existingWorker?.consent.allowOverdueFollowup ?? true);
  const [error, setError] = useState('');

  const toggleGear = (key: keyof GearState) => {
    setGear((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Enter a name or shift nickname to continue.');
      return;
    }
    if (outdoorHours < 0 || outdoorHours > 24) {
      setError('Outdoor hours must be between 0 and 24.');
      return;
    }
    setError('');

    const profile: WorkerProfile = {
      workerId: existingWorker?.workerId || `wrk_${Date.now()}`,
      displayName: displayName.trim(),
      workCategory,
      typicalStartTime: startTime,
      typicalEndTime: endTime,
      typicalOutdoorHours: Number(outdoorHours),
      availableGear: gear,
      shelterAccess,
      buddyName: buddyName.trim(),
      buddyContactLabel: buddyContactLabel.trim(),
      buddyId: 'buddy_sample_01',
      preferredLanguage,
      consent: {
        shareShiftStatus,
        shareCheckinDetails: shareShiftStatus ? shareCheckinDetails : false,
        sharePersonalNotes: shareShiftStatus && shareCheckinDetails ? sharePersonalNotes : false,
        allowOverdueFollowup: shareShiftStatus ? allowOverdueFollowup : false,
      },
      isSample: false,
      updatedAt: new Date().toISOString(),
    };

    onSave(profile);
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-8">
      <div>
        <p className="text-xs font-medium text-[#475569]">Worker onboarding · Saved locally first</p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
          Set up your winter shift profile
        </h1>
        <p className="mt-2 text-sm text-[#475569]">
          We collect only what is needed for cold-shift planning. No precise location, GPS, camera, microphone, or medical history is requested.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* Basic shift details */}
      <section className="space-y-5 border-t border-[#D8DFE8] pt-6">
        <h2 className="font-display text-lg font-semibold text-[#0F172A]">01. Role and typical hours</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Display name or nickname</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Arjun Verma"
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
              required
            />
          </label>

          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Work category</span>
            <select
              value={workCategory}
              onChange={(e) => setWorkCategory(e.target.value as WorkCategory)}
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
            >
              <option value="delivery">Delivery rider</option>
              <option value="security">Security guard</option>
              <option value="construction">Construction worker</option>
              <option value="sanitation">Sanitation worker</option>
              <option value="other_outdoor">Other outdoor work</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Shift start</span>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Shift end</span>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Hours outdoors (approx.)</span>
            <input
              type="number"
              min={0}
              max={24}
              step={0.5}
              value={outdoorHours}
              onChange={(e) => setOutdoorHours(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums min-h-[44px]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Warm shelter access</span>
            <select
              value={shelterAccess}
              onChange={(e) => setShelterAccess(e.target.value as ShelterAccess)}
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
            >
              <option value="consistent">Consistent indoor break room nearby</option>
              <option value="intermittent">Intermittent / occasional shelter</option>
              <option value="none">No confirmed warm shelter</option>
            </select>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Preferred language</span>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
            >
              {(['en', 'hi', 'te'] as AppLanguage[]).map((code) => (
                <option key={code} value={code}>
                  {LANGUAGE_LABELS[code]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Warm clothing availability */}
      <section className="space-y-4 border-t border-[#D8DFE8] pt-6">
        <h2 className="font-display text-lg font-semibold text-[#0F172A]">02. Available warm clothing &amp; essentials</h2>
        <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
          {GEAR_OPTIONS.map((item) => {
            const checked = gear[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleGear(item.key)}
                className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-[#F7F8FA] min-h-[52px]"
                aria-pressed={checked}
              >
                <span className="text-sm font-medium text-[#0F172A]">{item.label}</span>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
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
      </section>

      {/* Buddy & consent preferences */}
      <section className="space-y-5 border-t border-[#D8DFE8] pt-6">
        <h2 className="font-display text-lg font-semibold text-[#0F172A]">03. Buddy and sharing consent</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Buddy or supervisor name (optional)</span>
            <input
              type="text"
              value={buddyName}
              onChange={(e) => setBuddyName(e.target.value)}
              placeholder="Leave blank if working solo"
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-[#0F172A]">Role or hub note</span>
            <input
              type="text"
              value={buddyContactLabel}
              onChange={(e) => setBuddyContactLabel(e.target.value)}
              placeholder="e.g. Depot coordinator"
              className="mt-1.5 w-full rounded-lg border border-[#D8DFE8] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] min-h-[44px]"
            />
          </label>
        </div>

        <div className="divide-y divide-[#D8DFE8] rounded-xl border border-[#D8DFE8] bg-white">
          {[
            {
              checked: shareShiftStatus,
              onChange: () => setShareShiftStatus((v) => !v),
              title: 'Share shift status with buddy/supervisor',
              desc: 'Lets your assigned buddy see whether your shift is active and when the last check-in occurred.',
              disabled: false,
            },
            {
              checked: shareShiftStatus && shareCheckinDetails,
              onChange: () => setShareCheckinDetails((v) => !v),
              title: 'Share check-in details (optional)',
              desc: 'Allows buddy to see clothing state (dry/damp/wet) and summary level. Leave off to keep answers private.',
              disabled: !shareShiftStatus,
            },
            {
              checked: shareShiftStatus && shareCheckinDetails && sharePersonalNotes,
              onChange: () => setSharePersonalNotes((v) => !v),
              title: 'Share optional personal notes',
              desc: 'Permits typed check-in comments to appear during buddy follow-up.',
              disabled: !shareShiftStatus || !shareCheckinDetails,
            },
            {
              checked: shareShiftStatus && allowOverdueFollowup,
              onChange: () => setAllowOverdueFollowup((v) => !v),
              title: 'Allow staged follow-up on overdue check-ins',
              desc: 'Creates a calm Stage 1–3 follow-up task if a scheduled check-in passes its window.',
              disabled: !shareShiftStatus,
            },
          ].map((item) => (
            <label
              key={item.title}
              className={`flex items-start justify-between gap-4 px-4 py-4 ${
                item.disabled ? 'opacity-50' : 'cursor-pointer hover:bg-[#F7F8FA]'
              }`}
            >
              <div>
                <p className="text-sm font-medium text-[#0F172A]">{item.title}</p>
                <p className="mt-0.5 text-xs text-[#475569]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={item.checked}
                disabled={item.disabled}
                onChange={item.onChange}
                className="mt-1 h-5 w-5 shrink-0 accent-[#132B4C]"
              />
            </label>
          ))}
        </div>

        <p className="flex items-start gap-2 text-xs text-[#475569]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#132B4C]" aria-hidden="true" />
          You can change or revoke sharing anytime in History &amp; settings. Declining optional sharing still gives you full offline preparation and check-ins.
        </p>
      </section>

      <div className="pt-2">
        <button
          type="submit"
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#132B4C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0E203A] min-h-[48px]"
        >
          Save profile &amp; set up shift
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
};
