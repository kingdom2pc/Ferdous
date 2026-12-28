export interface BackupSnapshot {
  id: string;
  timestamp: string;
  type: 'MANUAL' | 'AUTO' | 'SCHEDULED' | 'RESTORE_SAFETY' | 'CLOUD';
  description: string;
  sizeBytes: number;
  ticketsCount: number;
  customersCount: number;
  usersCount: number;
  hasSettings: boolean;
  data: any;
}

const DB_NAME = "repair_pro_snapshots_db";
const STORE_NAME = "snapshots";
const MAX_SNAPSHOTS = 15;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("timestamp", "timestamp", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveSnapshot(
  backupData: any,
  type: 'MANUAL' | 'AUTO' | 'SCHEDULED' | 'RESTORE_SAFETY' | 'CLOUD' = 'MANUAL',
  description: string = 'لقطة سريعة تلقائية'
): Promise<BackupSnapshot> {
  const db = await openDB();
  const jsonStr = JSON.stringify(backupData);
  const sizeBytes = new Blob([jsonStr]).size;

  const snapshot: BackupSnapshot = {
    id: `snap_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    timestamp: new Date().toISOString(),
    type,
    description,
    sizeBytes,
    ticketsCount: Array.isArray(backupData.tickets) ? backupData.tickets.length : 0,
    customersCount: Array.isArray(backupData.customers) ? backupData.customers.length : 0,
    usersCount: Array.isArray(backupData.users) ? backupData.users.length : 0,
    hasSettings: !!backupData.settings,
    data: backupData,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    
    store.put(snapshot);

    tx.oncomplete = async () => {
      // Clean up old snapshots if exceeding MAX_SNAPSHOTS
      try {
        await trimOldSnapshots();
      } catch (e) {
        console.error("Failed trimming old snapshots:", e);
      }
      resolve(snapshot);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSnapshots(): Promise<BackupSnapshot[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const results: BackupSnapshot[] = request.result || [];
      // Sort newest first
      results.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      resolve(results);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function deleteSnapshot(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllSnapshots(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function trimOldSnapshots(): Promise<void> {
  const snapshots = await getSnapshots();
  if (snapshots.length > MAX_SNAPSHOTS) {
    const toDelete = snapshots.slice(MAX_SNAPSHOTS);
    for (const snap of toDelete) {
      await deleteSnapshot(snap.id);
    }
  }
}
