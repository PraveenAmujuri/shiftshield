import type {
  CheckinRecord,
  FollowupRecord,
  ShiftRecord,
  SyncQueueItem,
  WorkerProfile,
} from '../agent/index.js';

const DB_NAME = 'shiftshield_local_db';
const DB_VERSION = 1;

const STORES = {
  workers: 'workerId',
  shifts: 'shiftId',
  checkins: 'checkinId',
  followups: 'followupId',
  syncQueue: 'queueId',
  meta: 'key',
} as const;

type StoreName = keyof typeof STORES;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryFallback = new Map<StoreName, Map<string, unknown>>();

function getMemoryStore(storeName: StoreName): Map<string, unknown> {
  if (!memoryFallback.has(storeName)) {
    memoryFallback.set(storeName, new Map());
  }
  return memoryFallback.get(storeName)!;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        (Object.keys(STORES) as StoreName[]).forEach((name) => {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: STORES[name] });
          }
        });
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function getAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDatabase();
  if (!db) {
    return Array.from(getMemoryStore(storeName).values()) as T[];
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putRecord<T>(storeName: StoreName, record: T): Promise<void> {
  const keyField = STORES[storeName];
  const db = await openDatabase();
  if (!db) {
    const id = String((record as Record<string, unknown>)[keyField]);
    getMemoryStore(storeName).set(id, record);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteRecord(storeName: StoreName, key: string): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    getMemoryStore(storeName).delete(key);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: StoreName): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    getMemoryStore(storeName).clear();
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getById<T>(storeName: StoreName, key: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) {
    return (getMemoryStore(storeName).get(key) as T) ?? null;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export const localDb = {
  getWorkers: () => getAll<WorkerProfile>('workers'),
  getWorkerById: (workerId: string) => getById<WorkerProfile>('workers', workerId),
  saveWorker: (worker: WorkerProfile) => putRecord('workers', worker),

  getShifts: () => getAll<ShiftRecord>('shifts'),
  getShiftById: (shiftId: string) => getById<ShiftRecord>('shifts', shiftId),
  saveShift: (shift: ShiftRecord) => putRecord('shifts', shift),

  getCheckins: () => getAll<CheckinRecord>('checkins'),
  getCheckinById: (checkinId: string) => getById<CheckinRecord>('checkins', checkinId),
  saveCheckin: (checkin: CheckinRecord) => putRecord('checkins', checkin),

  getFollowups: () => getAll<FollowupRecord>('followups'),
  getFollowupById: (followupId: string) => getById<FollowupRecord>('followups', followupId),
  saveFollowup: (followup: FollowupRecord) => putRecord('followups', followup),

  getSyncQueue: () => getAll<SyncQueueItem>('syncQueue'),
  getSyncItemById: (queueId: string) => getById<SyncQueueItem>('syncQueue', queueId),
  enqueueSync: (item: SyncQueueItem) => putRecord('syncQueue', item),
  removeSyncItem: (queueId: string) => deleteRecord('syncQueue', queueId),

  async getMeta(key: string): Promise<string | null> {
    const rows = await getAll<{ key: string; value: string }>('meta');
    return rows.find((r) => r.key === key)?.value ?? null;
  },
  setMeta: (key: string, value: string) => putRecord('meta', { key, value }),

  async clearAll(): Promise<void> {
    await Promise.all([
      clearStore('workers'),
      clearStore('shifts'),
      clearStore('checkins'),
      clearStore('followups'),
      clearStore('syncQueue'),
      clearStore('meta'),
    ]);
  },

  async isIndexedDbActive(): Promise<boolean> {
    const db = await openDatabase();
    return db !== null;
  },
};
