import React from 'react';
import {
  ClipboardCheck,
  Clock,
  History,
  ListChecks,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import type { AppLanguage } from '../services/i18n';
import { t } from '../services/i18n';

export type WorkspaceScreen =
  | 'landing'
  | 'roles'
  | 'worker_onboarding'
  | 'shift_setup'
  | 'readiness'
  | 'plan'
  | 'checkin'
  | 'buddy_dashboard'
  | 'followups'
  | 'history';

interface WorkspaceShellProps {
  role: 'worker' | 'buddy';
  screen: WorkspaceScreen;
  language: AppLanguage;
  isOnline: boolean;
  pendingSyncCount: number;
  openFollowupCount: number;
  onNavigate: (screen: WorkspaceScreen) => void;
  onSwitchRole: () => void;
  onGoHome: () => void;
  children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  role,
  screen,
  language,
  isOnline,
  pendingSyncCount,
  openFollowupCount,
  onNavigate,
  onSwitchRole,
  onGoHome,
  children,
}) => {
  const workerTabs: { id: WorkspaceScreen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'plan', label: t(language, 'actionPlan'), icon: ListChecks },
    { id: 'checkin', label: 'Check-in', icon: ClipboardCheck },
    { id: 'shift_setup', label: 'Shift', icon: Clock },
    { id: 'history', label: 'History', icon: History },
  ];

  const buddyTabs: { id: WorkspaceScreen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'buddy_dashboard', label: 'Workers', icon: Users },
    { id: 'followups', label: openFollowupCount > 0 ? `Follow-ups (${openFollowupCount})` : 'Follow-ups', icon: ShieldAlert },
    { id: 'history', label: 'Settings', icon: History },
  ];

  const tabs = role === 'worker' ? workerTabs : buddyTabs;

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      {/* Compact sticky top bar (52px) keeping total mobile chrome well below 15% cap */}
      <header className="sticky top-0 z-30 h-[52px] border-b border-[#D8DFE8] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={onGoHome}
            className="font-display text-base font-bold tracking-tight text-[#132B4C] whitespace-nowrap shrink-0 min-h-[44px] flex items-center"
          >
            ShiftShield
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Workspace navigation">
            {tabs.map((tab) => {
              const active =
                screen === tab.id ||
                (tab.id === 'shift_setup' && (screen === 'readiness' || screen === 'worker_onboarding'));
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 h-[52px] flex items-center ${
                    active
                      ? 'border-[#132B4C] text-[#132B4C]'
                      : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="tel:112"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              aria-label="Call India emergency number 112"
            >
              <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              112
            </a>
            <button
              type="button"
              onClick={onSwitchRole}
              className="text-xs font-medium text-[#475569] hover:text-[#132B4C] underline underline-offset-4 whitespace-nowrap shrink-0 min-h-[36px]"
            >
              {role === 'worker' ? 'Switch to Buddy' : 'Switch to Worker'}
            </button>
          </div>
        </div>
      </header>

      {/* Non-intrusive connectivity notice */}
      {!isOnline && (
        <div
          className="border-b border-[#B45309]/25 bg-[#FFFBEB] px-4 py-2 text-xs text-[#92400E]"
          role="status"
          aria-live="polite"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t(language, 'offlineNote')}
              {pendingSyncCount > 0 ? ` (${pendingSyncCount} awaiting sync)` : ''}
            </span>
          </div>
        </div>
      )}

      {/* Main content area */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 pb-24 md:pb-10">
        {children}
      </main>

      {/* Desktop quiet footer */}
      <footer className="hidden md:block border-t border-[#D8DFE8] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4 text-xs text-[#475569]">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#132B4C]" aria-hidden="true" />
            Deterministic local rules · No GPS, camera, or microphone · Not a medical diagnosis
          </span>
          <span className="font-mono tabular-nums">
            {isOnline ? 'Network online' : 'Offline mode'} · AWS sync: {pendingSyncCount} pending local
          </span>
        </div>
      </footer>

      {/* Mobile bottom thumb-zone tab bar (58px compact) */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#D8DFE8] bg-white/95 backdrop-blur-sm md:hidden pb-safe"
      >
        <div className={`grid h-[58px] items-center ${tabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active =
              screen === tab.id ||
              (tab.id === 'shift_setup' && (screen === 'readiness' || screen === 'worker_onboarding'));
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active ? 'text-[#132B4C]' : 'text-[#64748B]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="text-[11px] font-medium leading-none truncate max-w-full">
                  {tab.id === 'followups' && openFollowupCount > 0 ? `Follow (${openFollowupCount})` : tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
