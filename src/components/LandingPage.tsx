import React from 'react';
import { ArrowRight, ExternalLink, PhoneCall, ShieldCheck, WifiOff } from 'lucide-react';
import type { Playbook } from '../agent/index.js';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  playbooks: Playbook[];
  isOnline: boolean;
  onStart: () => void;
  onOpenRole: (role: 'worker' | 'buddy') => void;
}

const HERO_IMG = '/src/assets/images/hero_winter_shift_1797678739515.jpg';
const GEAR_IMG = '/src/assets/images/winter_gear_kit_1797678739689.jpg';
const BUDDY_IMG = '/src/assets/images/buddy_coordination_1797678738701.jpg';

export const LandingPage: React.FC<LandingPageProps> = ({
  playbooks,
  isOnline,
  onStart,
  onOpenRole,
}) => {
  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#D8DFE8] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#132B4C] whitespace-nowrap shrink-0"
          >
            ShiftShield
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]" aria-label="Primary">
            <a href="#workflow" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#offline" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Offline first
            </a>
            <a href="#playbooks" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Playbooks
            </a>
            <a href="#architecture" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Architecture
            </a>
          </nav>

          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center justify-center rounded-lg bg-[#132B4C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0E203A] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            Start shift
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero section with editorial photograph and measured dark-navy scrim */}
        <section className="relative overflow-hidden bg-[#132B4C]">
          <div className="absolute inset-0">
            <img
              src={HERO_IMG}
              alt="Outdoor winter delivery rider beside a scooter on a foggy northern Indian morning"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B1B31]/95 via-[#0B1B31]/82 to-[#0B1B31]/30"
              aria-hidden="true"
            />
          </div>

          <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
            <div className="max-w-xl">
              <p className="text-xs font-medium tracking-wide text-[#CBD5E1]">
                Offline-first safety agent · India winter shifts · No GPS tracking
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-white"
                style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.5rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Your winter shift safety agent.
              </h1>
              <p className="mt-5 text-base leading-relaxed text-[#E2E8F0] sm:text-lg">
                Deterministic cold-shift preparation, adaptive check-ins, and consented buddy follow-ups for delivery riders, guards, construction teams, and sanitation crews — even with zero mobile signal.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onStart}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#132B4C] hover:bg-[#EDF0F5] transition-colors min-h-[48px] whitespace-nowrap"
                >
                  Open ShiftShield
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <a
                  href="#playbooks"
                  className="inline-flex items-center text-sm font-medium text-[#E2E8F0] underline underline-offset-4 hover:text-white min-h-[44px]"
                >
                  Read official playbooks
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#CBD5E1]">
                <span>Works offline in IndexedDB</span>
                <span aria-hidden="true">·</span>
                <span>NDMA &amp; IMD guidance</span>
                <span aria-hidden="true">·</span>
                <span>Emergency line 112 accessible</span>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet 4-column principle strip */}
        <section className="border-b border-[#D8DFE8] bg-white">
          <div className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-[#D8DFE8] sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
            <div className="px-6 py-6">
              <p className="font-mono text-lg font-medium text-[#132B4C] tabular-nums">10 tools</p>
              <p className="mt-1 text-sm text-[#475569]">Rule-based agent functions testable without an LLM or internet.</p>
            </div>
            <div className="px-6 py-6">
              <p className="font-mono text-lg font-medium text-[#132B4C] tabular-nums">7 playbooks</p>
              <p className="mt-1 text-sm text-[#475569]">Bundled Indian government cold-wave guidance stored offline.</p>
            </div>
            <div className="px-6 py-6">
              <p className="font-mono text-lg font-medium text-[#132B4C] tabular-nums">3 stages</p>
              <p className="mt-1 text-sm text-[#475569]">Calm buddy follow-up — missed check-ins are never auto-emergencies.</p>
            </div>
            <div className="px-6 py-6">
              <p className="font-mono text-lg font-medium text-[#132B4C] tabular-nums">Zero tracking</p>
              <p className="mt-1 text-sm text-[#475569]">No continuous GPS, camera, microphone, or medical history stored.</p>
            </div>
          </div>
        </section>

        {/* Two-sided workflow section */}
        <section id="workflow" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl" style={{ textWrap: 'balance' }}>
              Built for both sides of a cold outdoor shift
            </h2>
            <p className="mt-3 text-base text-[#475569]">
              Workers stay in control of what they share. Buddies and supervisors see only consented shift status and staged follow-up actions.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-stretch">
            {/* Worker card */}
            <article className="flex flex-col overflow-hidden rounded-xl border border-[#D8DFE8] bg-white">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EDF0F5]">
                <img
                  src={GEAR_IMG}
                  alt="Essential winter shift gear arranged neatly: insulated gloves, thermal cap, reflective band, thermos, and wool socks"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-medium text-[#475569]">01 · Worker workspace</p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#0F172A]">
                  Prepare, check in, and adapt in seconds
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-[#475569]">
                  <li>Flag missing gloves, dry spare layers, or warm shelter before stepping out.</li>
                  <li>Log short check-ins offline; wet clothing or cold symptoms immediately adapt your plan.</li>
                  <li>Choose exactly whether shift status, check-in details, or notes are shared.</li>
                </ul>
                <div className="mt-auto pt-6">
                  <button
                    type="button"
                    onClick={() => onOpenRole('worker')}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#132B4C] hover:underline underline-offset-4 min-h-[44px]"
                  >
                    Enter Worker view
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>

            {/* Buddy card */}
            <article className="flex flex-col overflow-hidden rounded-xl border border-[#D8DFE8] bg-white">
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EDF0F5]">
                <img
                  src={BUDDY_IMG}
                  alt="Night-shift supervisor speaking with an outdoor worker outside a warm lit guard shelter"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs font-medium text-[#475569]">02 · Buddy &amp; supervisor workspace</p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#0F172A]">
                  Staged follow-up without intrusive surveillance
                </h3>
                <ul className="mt-4 space-y-2 text-sm text-[#475569]">
                  <li>See only workers who opted in to shift-status sharing.</li>
                  <li>Follow calm Stage 1–3 steps when a check-in passes its scheduled window.</li>
                  <li>Record the concrete action taken without exposing private wellness notes.</li>
                </ul>
                <div className="mt-auto pt-6">
                  <button
                    type="button"
                    onClick={() => onOpenRole('buddy')}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#132B4C] hover:underline underline-offset-4 min-h-[44px]"
                  >
                    Enter Buddy view
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Offline & safety rules band */}
        <section id="offline" className="border-y border-[#D8DFE8] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#132B4C]">
                  <WifiOff className="h-4 w-4" aria-hidden="true" />
                  Offline-first by design
                </div>
                <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                  Essential safety works with no signal
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                  Every playbook, readiness rule, and check-in form runs locally in your browser using IndexedDB and a cached service worker shell. Records saved offline are marked awaiting sync rather than falsely shown as delivered.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <PWAInstallButton variant="solid" />
                  <a
                    href="tel:112"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-2.5 text-sm font-medium text-[#B91C1C] hover:bg-[#FEE2E2] min-h-[44px]"
                  >
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    Emergency 112
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">Never diagnoses medical conditions</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    Concerning symptoms like numbness or persistent shivering trigger cautious warm-shelter steps and medical-care guidance — never a diagnosis of hypothermia or frostbite.
                  </p>
                </div>
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">Never guarantees safety from a check-in</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    A completed check-in simply records the worker's reported state at that moment and updates priorities accordingly.
                  </p>
                </div>
                <div className="py-4">
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">Consent before sharing</h3>
                  <p className="mt-1 text-sm text-[#475569]">
                    Workers independently toggle shift status, check-in details, personal notes, and overdue follow-up permissions.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bundled Playbooks list */}
        <section id="playbooks" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                Bundled cold-wave playbooks
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Grounded in official Indian public-safety guidance and stored locally for offline lookup.
              </p>
            </div>
            <p className="font-mono text-xs text-[#475569] tabular-nums">
              {playbooks.length} playbooks · v1.0.0
            </p>
          </div>

          <div className="mt-8 divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8] bg-white">
            {playbooks.map((pb) => (
              <div key={pb.playbookId} className="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-12 md:items-center">
                <div className="md:col-span-2 font-mono text-xs font-medium text-[#132B4C] tabular-nums">
                  {pb.playbookId}
                </div>
                <div className="md:col-span-6">
                  <p className="font-medium text-[#0F172A]">{pb.topic}</p>
                  <p className="mt-0.5 text-xs text-[#475569]">{pb.applicableSituation}</p>
                </div>
                <div className="md:col-span-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569] md:justify-end">
                  <a
                    href={pb.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-[#132B4C] underline underline-offset-2"
                  >
                    Official source
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Reviewed {pb.lastReviewedDate}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Architecture & honest deployment status */}
        <section id="architecture" className="border-t border-[#D8DFE8] bg-[#EDF0F5]/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
                AWS SAM backend architecture
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                ShiftShield runs 100% locally in this preview using IndexedDB and deterministic JavaScript agent modules. The repository also includes deployable AWS SAM infrastructure templates under <span className="font-mono text-[#0F172A]">/aws</span>.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { name: 'AWS Amplify', role: 'Static PWA hosting & HTTPS' },
                { name: 'API Gateway', role: 'REST endpoints + CORS' },
                { name: 'AWS Lambda', role: 'Shared deterministic agent' },
                { name: 'DynamoDB', role: 'Workers, shifts, check-ins' },
                { name: 'Amazon S3', role: 'Versioned JSON playbooks' },
              ].map((svc) => (
                <div key={svc.name} className="rounded-lg border border-[#D8DFE8] bg-white p-4">
                  <p className="font-display text-sm font-semibold text-[#0F172A]">{svc.name}</p>
                  <p className="mt-1 text-xs text-[#475569]">{svc.role}</p>
                </div>
              ))}
            </div>

            <p className="mt-6 flex items-center gap-2 text-xs text-[#475569]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#132B4C]" aria-hidden="true" />
              Current preview status: Local-first mode ({isOnline ? 'browser online' : 'offline'}) · AWS backend is provided as an undeployed SAM template until you deploy it to your own AWS account.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D8DFE8] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-[#475569] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <span className="font-display font-semibold text-[#132B4C]">ShiftShield</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Your Winter Shift Safety Agent</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span>Demo entries clearly labeled as sample data</span>
            <span aria-hidden="true">·</span>
            <span>Emergency India: 112</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
