import playbooksRaw from '../data/playbooks.json';
import {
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
  type Playbook,
  type ShiftRecord,
  type WorkerProfile,
} from '../agent/index.js';

export const BUNDLED_PLAYBOOKS = playbooksRaw as Playbook[];

export function buildSampleDataset(): {
  workers: WorkerProfile[];
  shifts: ShiftRecord[];
  checkins: CheckinRecord[];
  followups: FollowupRecord[];
} {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60 * 1000).toISOString();

  const worker1: WorkerProfile = {
    workerId: 'wrk_sample_ramesh',
    displayName: 'Ramesh Kumar',
    workCategory: 'delivery',
    typicalStartTime: '19:30',
    typicalEndTime: '02:30',
    typicalOutdoorHours: 6,
    availableGear: {
      layeredClothing: true,
      gloves: false,
      headEarCover: true,
      warmSocksFootwear: true,
      warmLiquid: false,
      spareDryLayer: false,
      reflectiveGear: true,
      phoneBatteryReady: true,
    },
    shelterAccess: 'intermittent',
    buddyName: 'Kavita Nair',
    buddyContactLabel: 'Shift lead · North Zone Hub',
    buddyId: 'buddy_sample_01',
    preferredLanguage: 'en',
    consent: {
      shareShiftStatus: true,
      shareCheckinDetails: true,
      sharePersonalNotes: true,
      allowOverdueFollowup: true,
    },
    isSample: true,
    updatedAt: minAgo(180),
  };

  const worker2: WorkerProfile = {
    workerId: 'wrk_sample_sunita',
    displayName: 'Sunita Devi',
    workCategory: 'sanitation',
    typicalStartTime: '05:00',
    typicalEndTime: '10:30',
    typicalOutdoorHours: 5,
    availableGear: {
      layeredClothing: true,
      gloves: true,
      headEarCover: true,
      warmSocksFootwear: true,
      warmLiquid: true,
      spareDryLayer: true,
      reflectiveGear: true,
      phoneBatteryReady: true,
    },
    shelterAccess: 'consistent',
    buddyName: 'Kavita Nair',
    buddyContactLabel: 'Shift lead · North Zone Hub',
    buddyId: 'buddy_sample_01',
    preferredLanguage: 'hi',
    consent: {
      shareShiftStatus: true,
      shareCheckinDetails: false,
      sharePersonalNotes: false,
      allowOverdueFollowup: true,
    },
    isSample: true,
    updatedAt: minAgo(120),
  };

  const worker3: WorkerProfile = {
    workerId: 'wrk_sample_imran',
    displayName: 'Imran Khan',
    workCategory: 'security',
    typicalStartTime: '22:00',
    typicalEndTime: '06:00',
    typicalOutdoorHours: 5,
    availableGear: {
      layeredClothing: true,
      gloves: true,
      headEarCover: true,
      warmSocksFootwear: true,
      warmLiquid: true,
      spareDryLayer: false,
      reflectiveGear: true,
      phoneBatteryReady: true,
    },
    shelterAccess: 'consistent',
    buddyName: 'Kavita Nair',
    buddyContactLabel: 'Shift lead · North Zone Hub',
    buddyId: 'buddy_sample_01',
    preferredLanguage: 'en',
    consent: {
      shareShiftStatus: true,
      shareCheckinDetails: true,
      sharePersonalNotes: false,
      allowOverdueFollowup: true,
    },
    isSample: true,
    updatedAt: minAgo(90),
  };

  // Shift 1 (Ramesh): Active, overdue check-in by ~24 minutes (Stage 2)
  const assess1 = assess_shift_conditions({
    workCategory: 'delivery',
    startTime: '19:30',
    endTime: '02:30',
    outdoorHours: 6,
    perceivedCold: 'very_cold',
    windLevel: 'strong',
    moisture: 'fog_damp',
    visibility: 'dense_fog',
    shelterAccess: 'intermittent',
    hasBuddy: true,
  });
  const read1 = check_readiness_gaps(worker1.availableGear, assess1);
  const pb1 = retrieve_winter_playbook({ topics: assess1.triggeredTopics, playbooks: BUNDLED_PLAYBOOKS });
  const plan1 = generate_shift_plan({ assessment: assess1, readiness: read1, playbooks: pb1, workerName: worker1.displayName });
  plan1.actions = prioritise_safety_actions(plan1.actions);

  const shift1: ShiftRecord = {
    shiftId: 'shf_sample_ramesh_01',
    workerId: worker1.workerId,
    workerName: worker1.displayName,
    workCategory: 'delivery',
    startTime: '19:30',
    endTime: '02:30',
    outdoorHours: 6,
    perceivedCold: 'very_cold',
    windLevel: 'strong',
    moisture: 'fog_damp',
    visibility: 'dense_fog',
    shelterAccess: 'intermittent',
    hasBuddy: true,
    checkInIntervalMin: 45,
    gearState: worker1.availableGear,
    status: 'active',
    createdAt: minAgo(150),
    startedAt: minAgo(140),
    endedAt: null,
    assessment: assess1,
    readiness: read1,
    plan: plan1,
    syncStatus: 'pending_aws_setup',
    isSample: true,
  };

  const chk1 = record_worker_checkin({
    checkinId: 'chk_sample_ramesh_01',
    shiftId: shift1.shiftId,
    workerId: worker1.workerId,
    createdAt: minAgo(69),
    feeling: 'chilly',
    clothingCondition: 'damp',
    shelterAvailable: 'temporary',
    symptoms: [],
    missingResources: ['gloves'],
    note: 'Fog picked up near sector 4; gloves are still missing.',
    isOnline: false,
    syncStatus: 'awaiting_sync',
  });

  // Shift 2 (Sunita): Active, on schedule, check-in details withheld by consent
  const assess2 = assess_shift_conditions({
    workCategory: 'sanitation',
    startTime: '05:00',
    endTime: '10:30',
    outdoorHours: 5,
    perceivedCold: 'cold',
    windLevel: 'breezy',
    moisture: 'dry',
    visibility: 'hazy',
    shelterAccess: 'consistent',
    hasBuddy: true,
  });
  const read2 = check_readiness_gaps(worker2.availableGear, assess2);
  const pb2 = retrieve_winter_playbook({ topics: assess2.triggeredTopics, playbooks: BUNDLED_PLAYBOOKS });
  const plan2 = generate_shift_plan({ assessment: assess2, readiness: read2, playbooks: pb2, workerName: worker2.displayName });

  const shift2: ShiftRecord = {
    shiftId: 'shf_sample_sunita_01',
    workerId: worker2.workerId,
    workerName: worker2.displayName,
    workCategory: 'sanitation',
    startTime: '05:00',
    endTime: '10:30',
    outdoorHours: 5,
    perceivedCold: 'cold',
    windLevel: 'breezy',
    moisture: 'dry',
    visibility: 'hazy',
    shelterAccess: 'consistent',
    hasBuddy: true,
    checkInIntervalMin: 60,
    gearState: worker2.availableGear,
    status: 'active',
    createdAt: minAgo(95),
    startedAt: minAgo(90),
    endedAt: null,
    assessment: assess2,
    readiness: read2,
    plan: plan2,
    syncStatus: 'pending_aws_setup',
    isSample: true,
  };

  const chk2 = record_worker_checkin({
    checkinId: 'chk_sample_sunita_01',
    shiftId: shift2.shiftId,
    workerId: worker2.workerId,
    createdAt: minAgo(22),
    feeling: 'comfortable',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
    symptoms: [],
    missingResources: [],
    note: 'Private note hidden unless consented.',
    isOnline: true,
    syncStatus: 'pending_aws_setup',
  });

  // Shift 3 (Imran): Active, on schedule
  const assess3 = assess_shift_conditions({
    workCategory: 'security',
    startTime: '22:00',
    endTime: '06:00',
    outdoorHours: 5,
    perceivedCold: 'cold',
    windLevel: 'calm',
    moisture: 'dry',
    visibility: 'hazy',
    shelterAccess: 'consistent',
    hasBuddy: true,
  });
  const read3 = check_readiness_gaps(worker3.availableGear, assess3);
  const pb3 = retrieve_winter_playbook({ topics: assess3.triggeredTopics, playbooks: BUNDLED_PLAYBOOKS });
  const plan3 = generate_shift_plan({ assessment: assess3, readiness: read3, playbooks: pb3, workerName: worker3.displayName });

  const shift3: ShiftRecord = {
    shiftId: 'shf_sample_imran_01',
    workerId: worker3.workerId,
    workerName: worker3.displayName,
    workCategory: 'security',
    startTime: '22:00',
    endTime: '06:00',
    outdoorHours: 5,
    perceivedCold: 'cold',
    windLevel: 'calm',
    moisture: 'dry',
    visibility: 'hazy',
    shelterAccess: 'consistent',
    hasBuddy: true,
    checkInIntervalMin: 60,
    gearState: worker3.availableGear,
    status: 'active',
    createdAt: minAgo(110),
    startedAt: minAgo(105),
    endedAt: null,
    assessment: assess3,
    readiness: read3,
    plan: plan3,
    syncStatus: 'pending_aws_setup',
    isSample: true,
  };

  const chk3 = record_worker_checkin({
    checkinId: 'chk_sample_imran_01',
    shiftId: shift3.shiftId,
    workerId: worker3.workerId,
    createdAt: minAgo(18),
    feeling: 'comfortable',
    clothingCondition: 'dry',
    shelterAvailable: 'yes',
    symptoms: [],
    missingResources: [],
    note: '',
    isOnline: true,
    syncStatus: 'pending_aws_setup',
  });

  // Historical completed shift
  const shiftHistory: ShiftRecord = {
    ...shift3,
    shiftId: 'shf_sample_history_01',
    createdAt: minAgo(1600),
    startedAt: minAgo(1590),
    endedAt: minAgo(1140),
    status: 'completed',
    syncStatus: 'pending_aws_setup',
    isSample: true,
  };

  const overdue1 = detect_overdue_checkin({ shift: shift1, checkins: [chk1], nowMs: now });
  const fupResult = create_buddy_followup({
    worker: worker1,
    shift: shift1,
    overdueResult: overdue1,
    lastCheckin: chk1,
  });

  const followups: FollowupRecord[] = fupResult.followup
    ? [{ ...fupResult.followup, isSample: true }]
    : [];

  return {
    workers: [worker1, worker2, worker3],
    shifts: [shift1, shift2, shift3, shiftHistory],
    checkins: [chk1, chk2, chk3],
    followups,
  };
}
