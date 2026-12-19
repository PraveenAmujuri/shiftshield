import React from 'react';
import { ArrowLeft, ArrowRight, HardHat, Users } from 'lucide-react';

interface RoleSelectionScreenProps {
  onSelectRole: (role: 'worker' | 'buddy') => void;
  onBack: () => void;
}

export const RoleSelectionScreen: React.FC<RoleSelectionScreenProps> = ({
  onSelectRole,
  onBack,
}) => {
  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      <header className="border-b border-[#D8DFE8] bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] min-h-[44px]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>
          <span className="font-display text-base font-bold text-[#132B4C]">ShiftShield</span>
          <span className="w-12" aria-hidden="true" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="max-w-xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
            Choose your workspace
          </h1>
          <p className="mt-2 text-base text-[#475569]">
            You can switch roles anytime. All local records stay saved on this device inside IndexedDB.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <button
            type="button"
            onClick={() => onSelectRole('worker')}
            className="group flex flex-col rounded-xl border border-[#D8DFE8] bg-white p-6 text-left transition-colors hover:border-[#132B4C] focus-visible:border-[#132B4C] min-h-[220px]"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#EDF0F5] text-[#132B4C]">
              <HardHat className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-xl font-semibold text-[#0F172A]">
              Outdoor worker
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              Set up your shift, check clothing and shelter gaps, log short offline check-ins, view adapted safety steps, and control what is shared.
            </p>
            <div className="mt-auto pt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#132B4C]">
              Continue as worker
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectRole('buddy')}
            className="group flex flex-col rounded-xl border border-[#D8DFE8] bg-white p-6 text-left transition-colors hover:border-[#132B4C] focus-visible:border-[#132B4C] min-h-[220px]"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#EDF0F5] text-[#132B4C]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-5 font-display text-xl font-semibold text-[#0F172A]">
              Buddy or supervisor
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              Review consented shift status, identify overdue check-ins, follow calm Stage 1–3 contact steps, and log follow-up actions taken.
            </p>
            <div className="mt-auto pt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#132B4C]">
              Continue as buddy
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>
        </div>

        <p className="mt-8 text-xs text-[#475569]">
          Seeded example workers and shifts are clearly labeled as sample data. No continuous GPS, camera, or microphone access is ever requested.
        </p>
      </main>
    </div>
  );
};
