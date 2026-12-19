export interface Playbook {
  playbookId: string;
  topic: string;
  applicableSituation: string;
  recommendedActions: string[];
  warningSigns: string[];
  escalationGuidance: string;
  officialSource: string;
  sourceUrl: string;
  version: string;
  lastReviewedDate: string;
}

export type WorkCategory = 'delivery' | 'security' | 'construction' | 'sanitation' | 'other_outdoor';
export type PerceivedCold = 'cool' | 'cold' | 'very_cold' | 'extreme_cold';
export type WindLevel = 'calm' | 'breezy' | 'strong';
export type MoistureLevel = 'dry' | 'fog_damp' | 'rain_wet';
export type VisibilityLevel = 'clear' | 'hazy' | 'dense_fog';
export type ShelterAccess = 'consistent' | 'intermittent' | 'none';
export type Severity = 'critical' | 'high' | 'medium' | 'low';

export interface ShiftAssessment {
  workCategory: WorkCategory;
  shiftDurationHours: number;
  outdoorHours: number;
  nightOrDawn: boolean;
  perceivedCold: PerceivedCold;
  windLevel: WindLevel;
  moisture: MoistureLevel;
  visibility: VisibilityLevel;
  shelterAccess: ShelterAccess;
  hasBuddy: boolean;
  exposureLevel: 'low' | 'moderate' | 'high';
  exposureScore: number;
  recommendedCheckInIntervalMin: number;
  drivers: string[];
  triggeredTopics: string[];
  note: string;
}

export interface GearState {
  layeredClothing: boolean;
  gloves: boolean;
  headEarCover: boolean;
  warmSocksFootwear: boolean;
  warmLiquid: boolean;
  spareDryLayer: boolean;
  reflectiveGear: boolean;
  phoneBatteryReady: boolean;
}

export interface ReadinessGap {
  id: string;
  key: string;
  label: string;
  severity: Severity;
  reason: string;
  recommendedAction: string;
}

export interface ReadinessResult {
  readinessStatus: 'prepared' | 'minor_gaps' | 'gaps_need_attention';
  confirmedCount: number;
  gapCount: number;
  confirmed: { key: string; label: string }[];
  gaps: ReadinessGap[];
  disclaimer: string;
}

export interface SafetyAction {
  id: string;
  title: string;
  instruction: string;
  phase: 'immediate' | 'before_shift' | 'during_shift' | 'post_shift';
  severity: Severity;
  sourcePlaybookId: string;
  completed: boolean;
  reason: string;
}

export interface EmergencyBanner {
  level: 'urgent' | 'caution';
  title: string;
  message: string;
  emergencyNumber: string;
}

export interface ShiftPlan {
  planId: string;
  generatedAt: string;
  updatedAt?: string;
  exposureLevel: 'low' | 'moderate' | 'high';
  recommendedCheckInIntervalMin: number;
  summary: string;
  actions: SafetyAction[];
  referencedPlaybooks: Pick<Playbook, 'playbookId' | 'topic' | 'officialSource' | 'sourceUrl' | 'version'>[];
  emergencyBanner: EmergencyBanner | null;
  adaptationNotes?: string[];
  nonDiagnosticNotice: string;
}

export interface CheckinRecord {
  checkinId: string;
  idempotencyKey: string;
  shiftId: string;
  workerId: string;
  createdAt: string;
  feeling: 'comfortable' | 'chilly' | 'very_cold';
  clothingCondition: 'dry' | 'damp' | 'wet';
  shelterAvailable: 'yes' | 'no' | 'temporary';
  symptoms: string[];
  missingResources: string[];
  note: string;
  reviewStatus: 'routine' | 'plan_adapted' | 'attention_needed' | 'urgent_medical_attention';
  syncStatus: 'awaiting_sync' | 'pending_aws_setup' | 'synced';
  recordedOffline: boolean;
  disclaimer: string;
}

export interface OverdueResult {
  isOverdue: boolean;
  overdueMinutes: number;
  minutesUntilDue?: number;
  dueAt?: string;
  stage: 'none' | 'on_schedule' | 'stage_1_wait' | 'stage_2_reach_out' | 'stage_3_escalate_contact';
  stageLabel: string;
  lastCheckinAt: string | null;
  classification: string;
  message: string;
}

export interface WorkerConsent {
  shareShiftStatus: boolean;
  shareCheckinDetails: boolean;
  sharePersonalNotes: boolean;
  allowOverdueFollowup: boolean;
}

export interface WorkerProfile {
  workerId: string;
  displayName: string;
  workCategory: WorkCategory;
  typicalStartTime: string;
  typicalEndTime: string;
  typicalOutdoorHours: number;
  availableGear: GearState;
  shelterAccess: ShelterAccess;
  buddyName: string;
  buddyContactLabel: string;
  buddyId: string;
  preferredLanguage: 'en' | 'hi' | 'te';
  consent: WorkerConsent;
  isSample?: boolean;
  updatedAt: string;
}

export interface ShiftRecord {
  shiftId: string;
  workerId: string;
  workerName: string;
  workCategory: WorkCategory;
  startTime: string;
  endTime: string;
  outdoorHours: number;
  perceivedCold: PerceivedCold;
  windLevel: WindLevel;
  moisture: MoistureLevel;
  visibility: VisibilityLevel;
  shelterAccess: ShelterAccess;
  hasBuddy: boolean;
  checkInIntervalMin: number;
  gearState: GearState;
  status: 'planned' | 'active' | 'completed';
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  assessment: ShiftAssessment;
  readiness: ReadinessResult;
  plan: ShiftPlan;
  syncStatus: 'awaiting_sync' | 'pending_aws_setup' | 'synced';
  isSample?: boolean;
}

export interface FollowupRecord {
  followupId: string;
  shiftId: string;
  workerId: string;
  buddyId: string;
  status: 'open' | 'acknowledged';
  stage: string;
  stageLabel: string;
  overdueMinutes: number;
  createdAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  actionTaken: string;
  outcomeNote: string;
  classification: string;
  recommendedSteps: string[];
  sharedSummary: {
    workerDisplayName: string;
    workCategory: WorkCategory;
    shiftWindow: string;
    lastCheckinAt: string | null;
    overdueMinutes: number;
    lastCheckinStatus: string;
    lastCheckinNote: string | null;
    clothingCondition: string | null;
  };
  syncStatus: 'awaiting_sync' | 'pending_aws_setup' | 'synced';
  notificationDeliveredRemote: boolean;
  isSample?: boolean;
}

export interface SyncQueueItem {
  queueId: string;
  entityType: 'worker' | 'shift' | 'checkin' | 'followup';
  entityId: string;
  endpoint: string;
  method: 'POST' | 'PUT';
  payload: unknown;
  pendingPayload?: unknown;
  idempotencyKey: string;
  status: 'awaiting_sync' | 'pending_aws_setup' | 'conflict' | 'failed' | 'synced';
  errorKind?: 'retryable' | 'permanent_http' | 'conflict' | 'config';
  httpStatus?: number;
  conflictDetectedAt?: string;
  attempts?: number;
  lastError?: string;
  lastAttemptAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export function assess_shift_conditions(input: Partial<ShiftRecord>): ShiftAssessment;
export function retrieve_winter_playbook(params: { topics: string[]; playbooks: Playbook[] }): Playbook[];
export function check_readiness_gaps(gearState: GearState, assessment?: ShiftAssessment): ReadinessResult;
export function generate_shift_plan(params: { assessment: ShiftAssessment; readiness: ReadinessResult; playbooks: Playbook[]; workerName?: string }): ShiftPlan;
export function prioritise_safety_actions(actions: SafetyAction[]): SafetyAction[];
export function adapt_plan_from_checkin(params: { currentPlan: ShiftPlan; checkin: CheckinRecord; playbooks: Playbook[]; updatedAt?: string }): ShiftPlan;
export function record_worker_checkin(input: Record<string, unknown>): CheckinRecord;
export function detect_overdue_checkin(params: { shift: ShiftRecord; checkins?: CheckinRecord[]; nowMs?: number }): OverdueResult;
export function create_buddy_followup(params: { worker: WorkerProfile; shift: ShiftRecord; overdueResult: OverdueResult; lastCheckin?: CheckinRecord | null }): { created: boolean; code?: string; reason: string; followup: FollowupRecord | null };
export function acknowledge_followup(params: { followup: FollowupRecord; buddyName: string; actionTaken: string; outcomeNote?: string; isOnline?: boolean; acknowledgedAt?: string; allowUpdate?: boolean }): FollowupRecord;
