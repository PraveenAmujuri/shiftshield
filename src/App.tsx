import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  acknowledge_followup,
  adapt_plan_from_checkin,
  assess_shift_conditions,
  check_readiness_gaps,
  create_buddy_followup,
  detect_overdue_checkin,
  generate_shift_plan,
  prioritise_safety_actions,
  record_worker_checkin,
  retrieve_winter_playbook,
  type CheckinRecord,
  type FollowupRecord,
  type GearState,
  type MoistureLevel,
  type PerceivedCold,
  type ShiftAssessment,
  type ShiftRecord,
  type ShelterAccess,
  type SyncQueueItem,
  type VisibilityLevel,
  type WindLevel,
  type WorkerProfile,
} from './agent/index.js';
import { ActionPlanScreen } from './components/ActionPlanScreen';
import { BuddyDashboardScreen } from './components/BuddyDashboardScreen';
import { HistorySettingsScreen } from './components/HistorySettingsScreen';
import { LandingPage } from './components/LandingPage';
import { OverdueFollowupScreen } from './components/OverdueFollowupScreen';
import { ReadinessChecklistScreen } from './components/ReadinessChecklistScreen';
import { RoleSelectionScreen } from './components/RoleSelectionScreen';
import { ShiftSetupScreen } from './components/ShiftSetupScreen';
import { WorkerCheckinScreen } from './components/WorkerCheckinScreen';
import { WorkerOnboardingScreen } from './components/WorkerOnboardingScreen';
import { WorkspaceShell, type WorkspaceScreen } from './components/WorkspaceShell';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { filterVisibleFollowups } from './services/consent';
import { localDb } from './services/db';
import type { AppLanguage } from './services/i18n';
import { BUNDLED_PLAYBOOKS, buildSampleDataset } from './services/seedData';
import {
  buildAcknowledgeFollowupPayload,
  discardSyncItem,
  flushSyncQueue,
  queueRecordForSync,
  retrySyncItem,
} from './services/syncClient';

interface PendingShiftDraft {
  startTime: string;
  endTime: string;
  outdoorHours: number;
  perceivedCold: PerceivedCold;
  windLevel: WindLevel;
  moisture: MoistureLevel;
  visibility: VisibilityLevel;
  shelterAccess: ShelterAccess;
  hasBuddy: boolean;
  assessment: ShiftAssessment;
}

export default function App() {
  const { isOnline, simulatedOffline, setSimulatedOffline } = useOnlineStatus();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [screen, setScreen] = useState<WorkspaceScreen>('landing');
  const [role, setRole] = useState<'worker' | 'buddy'>('worker');
  const [language, setLanguage] = useState<AppLanguage>('en');

  const [workers, setWorkers] = useState<WorkerProfile[]>([]);
  const [activeWorkerId, setActiveWorkerId] = useState<string>('wrk_sample_ramesh');
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [followups, setFollowups] = useState<FollowupRecord[]>([]);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [conflictSyncCount, setConflictSyncCount] = useState(0);
  const [failedSyncCount, setFailedSyncCount] = useState(0);
  const [syncQueueItems, setSyncQueueItems] = useState<SyncQueueItem[]>([]);
  const [lastSyncNotice, setLastSyncNotice] = useState('');
  const [toast, setToast] = useState('');
  const [pendingDraft, setPendingDraft] = useState<PendingShiftDraft | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3400);
  }, []);

  const refreshAllFromDb = useCallback(async () => {
    const [w, s, c, f, q] = await Promise.all([
      localDb.getWorkers(),
      localDb.getShifts(),
      localDb.getCheckins(),
      localDb.getFollowups(),
      localDb.getSyncQueue(),
    ]);
    setWorkers(w);
    setShifts(s);
    setCheckins(c);
    setFollowups(f);
    setSyncQueueItems(q);
    setPendingSyncCount(q.length);
    setConflictSyncCount(q.filter((item) => item.status === 'conflict').length);
    setFailedSyncCount(q.filter((item) => item.status === 'failed').length);
  }, []);

  const hydrateStore = useCallback(async () => {
    try {
      setLoadError('');
      const seeded = await localDb.getMeta('seeded_v1');
      if (!seeded) {
        const sample = buildSampleDataset();
        for (const w of sample.workers) await localDb.saveWorker(w);
        for (const s of sample.shifts) await localDb.saveShift(s);
        for (const c of sample.checkins) await localDb.saveCheckin(c);
        for (const f of sample.followups) await localDb.saveFollowup(f);
        await localDb.setMeta('seeded_v1', 'true');
        await localDb.setMeta('activeWorkerId', sample.workers[0].workerId);
      }

      const storedWorkerId = await localDb.getMeta('activeWorkerId');
      const storedLang = (await localDb.getMeta('language')) as AppLanguage | null;
      if (storedWorkerId) setActiveWorkerId(storedWorkerId);
      if (storedLang === 'en' || storedLang === 'hi' || storedLang === 'te') {
        setLanguage(storedLang);
      }
      await refreshAllFromDb();
    } catch {
      setLoadError('Unable to load local storage. Check browser storage settings and try again.');
    } finally {
      setLoading(false);
    }
  }, [refreshAllFromDb]);

  useEffect(() => {
    void hydrateStore();
  }, [hydrateStore]);

  // Attempt sync automatically when reconnecting (honestly skips if AWS isn't deployed)
  useEffect(() => {
    if (!isOnline || loading) return;
    void (async () => {
      const result = await flushSyncQueue(isOnline);
      await refreshAllFromDb();
      if (result.mode === 'api_misconfigured') {
        setLastSyncNotice(result.errorMessage || 'Backend API URL is misconfigured.');
      } else if (result.syncedCount > 0) {
        showToast(`Synchronised ${result.syncedCount} queued record(s).`);
        setLastSyncNotice(`Synced ${result.syncedCount} record(s) to AWS API Gateway.`);
      } else if (result.conflictCount > 0) {
        setLastSyncNotice(
          result.errorMessage ||
            `${result.conflictCount} queued record(s) hit a server conflict and were preserved locally.`
        );
      } else if (result.failedCount > 0) {
        setLastSyncNotice(
          result.errorMessage ||
            `${result.failedCount} queued record(s) hit permanent server errors and require review.`
        );
      } else if (result.mode === 'offline' && result.errorMessage) {
        setLastSyncNotice(result.errorMessage);
      }
    })();
  }, [isOnline, loading, refreshAllFromDb, showToast]);

  const activeWorker = useMemo(
    () => workers.find((w) => w.workerId === activeWorkerId) || workers[0] || null,
    [workers, activeWorkerId]
  );

  const activeWorkerShift = useMemo(() => {
    if (!activeWorker) return null;
    const workerShifts = shifts
      .filter((s) => s.workerId === activeWorker.workerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return workerShifts.find((s) => s.status === 'active') || workerShifts[0] || null;
  }, [shifts, activeWorker]);

  const visibleFollowups = useMemo(
    () => filterVisibleFollowups(followups, workers),
    [followups, workers]
  );

  const openFollowupCount = useMemo(
    () => visibleFollowups.filter((f) => f.status === 'open').length,
    [visibleFollowups]
  );

  const handleOpenRole = (nextRole: 'worker' | 'buddy') => {
    setRole(nextRole);
    if (nextRole === 'buddy') {
      setScreen('buddy_dashboard');
    } else if (activeWorker) {
      setScreen(activeWorkerShift?.status === 'active' ? 'plan' : 'shift_setup');
    } else {
      setScreen('worker_onboarding');
    }
  };

  const handleSaveWorkerProfile = async (profile: WorkerProfile) => {
    await localDb.saveWorker(profile);
    await localDb.setMeta('activeWorkerId', profile.workerId);
    await localDb.setMeta('language', profile.preferredLanguage);
    setLanguage(profile.preferredLanguage);
    setActiveWorkerId(profile.workerId);
    await queueRecordForSync({
      entityType: 'worker',
      entityId: profile.workerId,
      endpoint: '/workers',
      payload: profile,
      idempotencyKey: `wrk_${profile.workerId}_${profile.updatedAt}`,
      isOnline,
    });
    await refreshAllFromDb();
    setScreen('shift_setup');
    showToast('Profile saved locally on this device.');
  };

  const handleProceedToReadiness = (config: Omit<PendingShiftDraft, 'assessment'>) => {
    if (!activeWorker) {
      setScreen('worker_onboarding');
      return;
    }
    const assessment = assess_shift_conditions({
      workCategory: activeWorker.workCategory,
      ...config,
    });
    setPendingDraft({ ...config, assessment });
    setScreen('readiness');
  };

  const handleStartShift = async (gearState: GearState) => {
    if (!activeWorker || !pendingDraft) return;
    const readiness = check_readiness_gaps(gearState, pendingDraft.assessment);
    const playbooks = retrieve_winter_playbook({
      topics: pendingDraft.assessment.triggeredTopics,
      playbooks: BUNDLED_PLAYBOOKS,
    });
    const plan = generate_shift_plan({
      assessment: pendingDraft.assessment,
      readiness,
      playbooks,
      workerName: activeWorker.displayName,
    });
    plan.actions = prioritise_safety_actions(plan.actions);

    const shiftId = `shf_${Date.now()}`;
    const newShift: ShiftRecord = {
      shiftId,
      workerId: activeWorker.workerId,
      workerName: activeWorker.displayName,
      workCategory: activeWorker.workCategory,
      startTime: pendingDraft.startTime,
      endTime: pendingDraft.endTime,
      outdoorHours: pendingDraft.outdoorHours,
      perceivedCold: pendingDraft.perceivedCold,
      windLevel: pendingDraft.windLevel,
      moisture: pendingDraft.moisture,
      visibility: pendingDraft.visibility,
      shelterAccess: pendingDraft.shelterAccess,
      hasBuddy: pendingDraft.hasBuddy,
      checkInIntervalMin: pendingDraft.assessment.recommendedCheckInIntervalMin,
      gearState,
      status: 'active',
      createdAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      endedAt: null,
      assessment: pendingDraft.assessment,
      readiness,
      plan,
      syncStatus: isOnline ? 'pending_aws_setup' : 'awaiting_sync',
      isSample: false,
    };

    const nowIso = new Date().toISOString();
    const priorActiveShifts = shifts.filter(
      (s) => s.workerId === activeWorker.workerId && s.status === 'active'
    );
    for (const prior of priorActiveShifts) {
      const closedShift: ShiftRecord = {
        ...prior,
        status: 'completed',
        endedAt: nowIso,
        syncStatus: isOnline ? 'pending_aws_setup' : 'awaiting_sync',
      };
      await localDb.saveShift(closedShift);
      await queueRecordForSync({
        entityType: 'shift',
        entityId: closedShift.shiftId,
        endpoint: '/shifts',
        payload: closedShift,
        idempotencyKey: `shf_${closedShift.shiftId}_completed_${nowIso}`,
        isOnline,
      });
    }

    const updatedWorker: WorkerProfile = {
      ...activeWorker,
      availableGear: gearState,
      updatedAt: nowIso,
    };

    await localDb.saveShift(newShift);
    await localDb.saveWorker(updatedWorker);
    await queueRecordForSync({
      entityType: 'shift',
      entityId: newShift.shiftId,
      endpoint: '/shifts',
      payload: newShift,
      idempotencyKey: `shf_${newShift.shiftId}`,
      isOnline,
    });
    await queueRecordForSync({
      entityType: 'worker',
      entityId: updatedWorker.workerId,
      endpoint: '/workers',
      payload: updatedWorker,
      idempotencyKey: `wrk_${updatedWorker.workerId}_gear_${nowIso}`,
      isOnline,
    });

    setPendingDraft(null);
    await refreshAllFromDb();
    setScreen('plan');
    showToast(isOnline ? 'Shift started and saved locally.' : 'Shift started offline — queued for sync.');
  };

  const handleToggleAction = async (actionId: string) => {
    if (!activeWorkerShift) return;
    const updatedActions = prioritise_safety_actions(
      activeWorkerShift.plan.actions.map((a) =>
        a.id === actionId ? { ...a, completed: !a.completed } : a
      )
    );
    const updatedShift: ShiftRecord = {
      ...activeWorkerShift,
      plan: { ...activeWorkerShift.plan, actions: updatedActions },
      syncStatus: isOnline ? 'pending_aws_setup' : 'awaiting_sync',
    };
    await localDb.saveShift(updatedShift);
    await queueRecordForSync({
      entityType: 'shift',
      entityId: updatedShift.shiftId,
      endpoint: '/shifts',
      payload: updatedShift,
      idempotencyKey: `shf_${updatedShift.shiftId}_actions_${actionId}_${Date.now()}`,
      isOnline,
    });
    await refreshAllFromDb();
  };

  const handleSubmitCheckin = async (payload: {
    feeling: 'comfortable' | 'chilly' | 'very_cold';
    clothingCondition: 'dry' | 'damp' | 'wet';
    shelterAvailable: 'yes' | 'no' | 'temporary';
    missingResources: string[];
    symptoms: string[];
    note: string;
  }) => {
    if (!activeWorker || !activeWorkerShift) return;
    const checkin = record_worker_checkin({
      shiftId: activeWorkerShift.shiftId,
      workerId: activeWorker.workerId,
      ...payload,
      isOnline,
    });

    const adaptedPlan = adapt_plan_from_checkin({
      currentPlan: activeWorkerShift.plan,
      checkin,
      playbooks: BUNDLED_PLAYBOOKS,
    });

    const updatedShift: ShiftRecord = {
      ...activeWorkerShift,
      checkInIntervalMin: adaptedPlan.recommendedCheckInIntervalMin,
      plan: adaptedPlan,
      syncStatus: isOnline ? 'pending_aws_setup' : 'awaiting_sync',
    };

    await localDb.saveCheckin(checkin);
    await localDb.saveShift(updatedShift);
    await queueRecordForSync({
      entityType: 'checkin',
      entityId: checkin.checkinId,
      endpoint: `/shifts/${activeWorkerShift.shiftId}/checkins`,
      payload: checkin,
      idempotencyKey: checkin.idempotencyKey,
      isOnline,
    });

    await refreshAllFromDb();
    setScreen('plan');
    showToast(
      isOnline
        ? 'Check-in saved locally and safety plan adapted.'
        : 'Offline check-in saved — marked awaiting sync.'
    );
  };

  const handleFinishShift = async () => {
    if (!activeWorkerShift) return;
    const completed: ShiftRecord = {
      ...activeWorkerShift,
      status: 'completed',
      endedAt: new Date().toISOString(),
      syncStatus: isOnline ? 'pending_aws_setup' : 'awaiting_sync',
    };
    await localDb.saveShift(completed);
    await queueRecordForSync({
      entityType: 'shift',
      entityId: completed.shiftId,
      endpoint: '/shifts',
      payload: completed,
      idempotencyKey: `shf_${completed.shiftId}_completed`,
      isOnline,
    });
    await refreshAllFromDb();
    showToast('Shift marked completed and saved to history.');
  };

  const handleSimulateOverdue = async (shiftId: string) => {
    const shift = shifts.find((s) => s.shiftId === shiftId);
    if (!shift) return;
    const worker = workers.find((w) => w.workerId === shift.workerId);
    if (!worker) return;

    const shiftCheckins = checkins.filter((c) => c.shiftId === shiftId);
    const simulatedNowMs = Date.now() + (shift.checkInIntervalMin + 24) * 60 * 1000;
    const overdue = detect_overdue_checkin({ shift, checkins: shiftCheckins, nowMs: simulatedNowMs });
    const latest = [...shiftCheckins].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )[0] || null;

    const result = create_buddy_followup({
      worker,
      shift,
      overdueResult: overdue,
      lastCheckin: latest,
    });

    if (!result.created || !result.followup) {
      showToast(result.reason);
      return;
    }

    await localDb.saveFollowup({ ...result.followup, isSample: true });
    await refreshAllFromDb();
    setScreen('followups');
    showToast('Created simulated Stage 2 overdue follow-up.');
  };

  const handleAcknowledgeFollowup = async (params: {
    followupId: string;
    buddyName: string;
    actionTaken: string;
    outcomeNote: string;
  }) => {
    const target = followups.find((f) => f.followupId === params.followupId);
    if (!target) return;
    const updated = acknowledge_followup({
      followup: target,
      buddyName: params.buddyName,
      actionTaken: params.actionTaken,
      outcomeNote: params.outcomeNote,
      isOnline,
    });
    await localDb.saveFollowup(updated);
    await queueRecordForSync({
      entityType: 'followup',
      entityId: updated.followupId,
      endpoint: `/followups/${updated.followupId}/acknowledge`,
      payload: buildAcknowledgeFollowupPayload({
        buddyName: params.buddyName,
        actionTaken: params.actionTaken,
        outcomeNote: params.outcomeNote,
        acknowledgedAt: updated.acknowledgedAt,
      }),
      idempotencyKey: `ack_${updated.followupId}_${updated.acknowledgedAt}`,
      isOnline,
    });
    await refreshAllFromDb();
    showToast('Follow-up acknowledged locally. Remote delivery pending AWS setup.');
  };

  const handleUpdateConsent = async (consent: WorkerProfile['consent']) => {
    if (!activeWorker) return;
    const updated = { ...activeWorker, consent, updatedAt: new Date().toISOString() };
    await localDb.saveWorker(updated);
    await queueRecordForSync({
      entityType: 'worker',
      entityId: updated.workerId,
      endpoint: '/workers',
      payload: updated,
      idempotencyKey: `wrk_${updated.workerId}_consent_${updated.updatedAt}`,
      isOnline,
    });
    await refreshAllFromDb();
    showToast('Sharing preferences updated.');
  };

  const handleChangeLanguage = async (lang: AppLanguage) => {
    setLanguage(lang);
    await localDb.setMeta('language', lang);
    if (activeWorker) {
      const updated = { ...activeWorker, preferredLanguage: lang, updatedAt: new Date().toISOString() };
      await localDb.saveWorker(updated);
      await queueRecordForSync({
        entityType: 'worker',
        entityId: updated.workerId,
        endpoint: '/workers',
        payload: updated,
        idempotencyKey: `wrk_${updated.workerId}_lang_${updated.updatedAt}`,
        isOnline,
      });
      await refreshAllFromDb();
    }
  };

  const handleManualSync = async () => {
    const result = await flushSyncQueue(isOnline);
    await refreshAllFromDb();
    if (result.mode === 'aws_not_configured') {
      setLastSyncNotice(
        `AWS API Gateway URL is not configured in this preview. ${result.pendingCount} record(s) stay safely stored in IndexedDB.`
      );
      showToast('Local mode: AWS backend not deployed yet.');
    } else if (result.mode === 'api_misconfigured') {
      setLastSyncNotice(result.errorMessage || 'Backend API URL is invalid. Records stay safely stored in IndexedDB.');
      showToast('Sync configuration error — check settings.');
    } else if (result.mode === 'conflict') {
      setLastSyncNotice(
        result.errorMessage ||
          `${result.conflictCount} record(s) have unresolved server conflicts and remain queued locally.`
      );
      showToast('Sync conflict kept locally for review.');
    } else if (result.mode === 'permanent_error') {
      setLastSyncNotice(
        result.errorMessage ||
          `${result.failedCount} record(s) failed with a permanent server error and require review.`
      );
      showToast('Permanent sync error — review in settings.');
    } else if (result.mode === 'offline') {
      setLastSyncNotice(result.errorMessage || `Offline — ${result.pendingCount} record(s) remain queued locally.`);
      showToast('Offline: queued records preserved.');
    } else {
      setLastSyncNotice(`All queued records synced (${result.syncedCount} sent).`);
      showToast('Sync complete.');
    }
  };

  const handleRetrySyncItem = async (queueId: string, usePendingPayload: boolean) => {
    await retrySyncItem(queueId, { usePendingPayload });
    await refreshAllFromDb();
    showToast('Item marked ready to retry on next sync.');
  };

  const handleDiscardSyncItem = async (queueId: string) => {
    await discardSyncItem(queueId);
    await refreshAllFromDb();
    showToast('Dismissed queued item.');
  };

  const handleResetSampleData = async () => {
    await localDb.clearAll();
    setLoading(true);
    await hydrateStore();
    setScreen('roles');
    showToast('Sample dataset restored.');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <p className="font-display text-sm font-medium text-[#475569]">Loading ShiftShield offline workspace…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-[#D8DFE8] bg-white p-6 text-center">
          <h1 className="font-display text-lg font-semibold text-[#0F172A]">Storage unavailable</h1>
          <p className="mt-2 text-sm text-[#475569]">{loadError}</p>
          <button
            type="button"
            onClick={() => void hydrateStore()}
            className="mt-4 rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-medium text-white min-h-[44px]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'landing') {
    return (
      <LandingPage
        playbooks={BUNDLED_PLAYBOOKS}
        isOnline={isOnline}
        onStart={() => setScreen('roles')}
        onOpenRole={handleOpenRole}
      />
    );
  }

  if (screen === 'roles') {
    return (
      <RoleSelectionScreen
        onSelectRole={handleOpenRole}
        onBack={() => setScreen('landing')}
      />
    );
  }

  return (
    <>
      <WorkspaceShell
        role={role}
        screen={screen}
        language={language}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        openFollowupCount={openFollowupCount}
        onNavigate={(next) => {
          if (next === 'shift_setup' && !activeWorker) {
            setScreen('worker_onboarding');
            return;
          }
          setScreen(next);
        }}
        onSwitchRole={() => handleOpenRole(role === 'worker' ? 'buddy' : 'worker')}
        onGoHome={() => setScreen('landing')}
      >
        {screen === 'worker_onboarding' && (
          <WorkerOnboardingScreen
            existingWorker={activeWorker}
            onSave={handleSaveWorkerProfile}
          />
        )}

        {screen === 'shift_setup' && activeWorker && (
          <ShiftSetupScreen
            worker={activeWorker}
            onProceedToReadiness={handleProceedToReadiness}
            onEditProfile={() => setScreen('worker_onboarding')}
          />
        )}

        {screen === 'readiness' && activeWorker && pendingDraft && (
          <ReadinessChecklistScreen
            initialGear={activeWorker.availableGear}
            assessment={pendingDraft.assessment}
            onBack={() => setScreen('shift_setup')}
            onStartShift={handleStartShift}
          />
        )}

        {screen === 'plan' && (
          <ActionPlanScreen
            shift={activeWorkerShift}
            checkins={checkins}
            onToggleAction={handleToggleAction}
            onOpenCheckin={() => setScreen('checkin')}
            onFinishShift={handleFinishShift}
            onStartNewShift={() => setScreen(activeWorker ? 'shift_setup' : 'worker_onboarding')}
          />
        )}

        {screen === 'checkin' && (
          <WorkerCheckinScreen
            shift={activeWorkerShift?.status === 'active' ? activeWorkerShift : null}
            isOnline={isOnline}
            onSubmitCheckin={handleSubmitCheckin}
            onGoSetup={() => setScreen(activeWorker ? 'shift_setup' : 'worker_onboarding')}
          />
        )}

        {screen === 'buddy_dashboard' && (
          <BuddyDashboardScreen
            workers={workers}
            shifts={shifts}
            checkins={checkins}
            followups={visibleFollowups}
            isOnline={isOnline}
            onRefresh={() => void refreshAllFromDb()}
            onOpenFollowups={() => setScreen('followups')}
            onSimulateOverdue={handleSimulateOverdue}
          />
        )}

        {screen === 'followups' && (
          <OverdueFollowupScreen
            followups={visibleFollowups}
            onAcknowledge={handleAcknowledgeFollowup}
          />
        )}

        {screen === 'history' && (
          <HistorySettingsScreen
            worker={activeWorker}
            shifts={shifts}
            checkins={checkins}
            playbooks={BUNDLED_PLAYBOOKS}
            language={language}
            simulatedOffline={simulatedOffline}
            isOnline={isOnline}
            pendingSyncCount={pendingSyncCount}
            conflictSyncCount={conflictSyncCount}
            failedSyncCount={failedSyncCount}
            syncQueueItems={syncQueueItems}
            lastSyncNotice={lastSyncNotice}
            onChangeLanguage={handleChangeLanguage}
            onUpdateConsent={handleUpdateConsent}
            onToggleSimulatedOffline={() => {
              setSimulatedOffline((v) => !v);
              showToast(!simulatedOffline ? 'Offline test mode enabled.' : 'Returned to live network status.');
            }}
            onManualSync={() => void handleManualSync()}
            onRetrySyncItem={(queueId, usePending) => void handleRetrySyncItem(queueId, usePending)}
            onDiscardSyncItem={(queueId) => void handleDiscardSyncItem(queueId)}
            onResetSampleData={() => void handleResetSampleData()}
          />
        )}
      </WorkspaceShell>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-md md:bottom-6 whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </>
  );
}
