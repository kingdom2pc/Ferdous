import { useState, useEffect, useRef } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

// Active authenticated Google UID tracker for scoped cache helpers across components
let activeAccountUid: string | null = null;

// Guard counter to prevent onSnapshot from overwriting state with stale/partial data during bulk restore
let activeBulkRestoreCount = 0;

export const isBulkRestoreInProgress = (): boolean => activeBulkRestoreCount > 0;

export const setActiveAccountUid = (uid: string | null) => {
  activeAccountUid = uid;
};

export const getActiveAccountUid = (): string | null => activeAccountUid || auth?.currentUser?.uid || null;

export const getScopedCacheKey = (uid: string | null, collectionName: string, docId?: string): string => {
  const safeUid = uid ? sanitizeDocId(uid) : 'guest';
  return docId
    ? `firestore_cache_${safeUid}_${collectionName}_${docId}`
    : `firestore_cache_${safeUid}_${collectionName}`;
};

export const getActiveSettingsCacheKey = (): string => {
  return getScopedCacheKey(activeAccountUid, 'settings', 'global');
};

// Sanitize document IDs so they always satisfy firestore.rules isValidId(): ^[a-zA-Z0-9_\-]+$ (1..128)
export const sanitizeDocId = (rawId: string | number, fallbackIndex?: number): string => {
  const str = String(rawId ?? '').trim();
  if (!str) {
    return `item_${Date.now()}${fallbackIndex !== undefined ? `_${fallbackIndex}` : ''}`;
  }
  const hasInvalidChars = /[^a-zA-Z0-9_\-]/.test(str);
  if (!hasInvalidChars) {
    return str.slice(0, 128);
  }
  // Deterministic hash suffix prevents collisions when non-ASCII/Arabic characters are stripped
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  const hashSuffix = Math.abs(hash).toString(36);
  const base = str.replace(/[^a-zA-Z0-9_\-]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  const combined = base ? `${base}_${hashSuffix}` : `id_${hashSuffix}`;
  return combined.slice(0, 128);
};

// Type guard / readiness helper to check if Firestore instance is usable
export const isFirestoreReady = (targetDb: any): boolean => {
  if (!targetDb || typeof targetDb !== 'object') return false;
  return (
    targetDb.type === 'firestore' ||
    Boolean(targetDb._databaseId) ||
    Boolean(targetDb.app) ||
    Boolean(targetDb._app)
  );
};

// Safe collection reference builder that supports multi-segment paths (e.g. accounts/{uid}/tickets)
export const safeCollection = (targetDb: any, path: string, ...segments: string[]) => {
  if (!isFirestoreReady(targetDb) || !path) return null;
  try {
    return collection(targetDb, path, ...segments);
  } catch (err) {
    console.warn(`[Firestore Safe] Collection ref notice for "${path}":`, err);
    return null;
  }
};

// Safe doc reference builder that never throws if db is not ready
export const safeDoc = (targetDb: any, path: string, ...segments: string[]) => {
  if (!isFirestoreReady(targetDb) || !path) return null;
  try {
    return doc(targetDb, path, ...segments);
  } catch (err) {
    console.warn(`[Firestore Safe] Doc ref notice for "${path}":`, err);
    return null;
  }
};

const isPlainObject = (value: any): value is Record<string, any> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Recursively remove undefined/functions/NaN values so Firestore never rejects writes
function stripUndefined<T>(value: T): T {
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== undefined && typeof v !== 'function' && typeof v !== 'symbol')
      .map((v) => stripUndefined(v)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined && typeof v !== 'function' && typeof v !== 'symbol') {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

const truncateStr = (val: any, maxLen: number): string | null => {
  if (val === null || val === undefined) return null;
  return String(val).slice(0, maxLen);
};

const cleanStringArray = (val: any, maxItems: number, maxItemLen = 250): string[] => {
  if (!Array.isArray(val)) return [];
  return val
    .map((v) => {
      if (v === null || v === undefined) return '';
      if (typeof v === 'object') return String((v as any).name || (v as any).label || '').trim();
      return String(v).trim();
    })
    .filter((v) => v !== '')
    .slice(0, maxItems)
    .map((v) => v.slice(0, maxItemLen));
};

const cleanMapArray = (val: any, maxItems: number): Record<string, any>[] => {
  if (!Array.isArray(val)) return [];
  return val
    .filter((v) => isPlainObject(v))
    .slice(0, maxItems)
    .map((v) => stripUndefined(v));
};

const cleanNum = (val: any): number => {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
};

// Strict schema sanitizers matching firebase-blueprint.json & firestore.rules verbatim
export function sanitizeTicketPayload(uid: string, raw: Record<string, any>, forcedDocId?: string): Record<string, any> {
  const safeRaw = isPlainObject(raw) ? raw : {};
  const nowISO = new Date().toISOString();
  const safeId = sanitizeDocId(forcedDocId || safeRaw.id || `ticket_${Date.now()}`);
  const payload: Record<string, any> = {
    ownerId: uid,
    id: safeId,
    customerId: truncateStr(safeRaw.customerId ?? '', 128) ?? '',
    customerName: (truncateStr(safeRaw.customerName ?? 'عميل', 200) || 'عميل'),
    customerPhone: truncateStr(safeRaw.customerPhone ?? '', 64) ?? '',
    additionalPhones: cleanStringArray(safeRaw.additionalPhones, 20, 64),
    deviceType: truncateStr(safeRaw.deviceType ?? '', 120) ?? '',
    deviceBrand: truncateStr(safeRaw.deviceBrand ?? '', 120) ?? '',
    deviceModel: truncateStr(safeRaw.deviceModel ?? '', 160) ?? '',
    serialNumber: truncateStr(safeRaw.serialNumber ?? '', 120) ?? '',
    accessories: cleanStringArray(safeRaw.accessories, 50, 120),
    issueDescription: truncateStr(safeRaw.issueDescription ?? '', 5000) ?? '',
    technicianNotes: truncateStr(safeRaw.technicianNotes ?? '', 5000) ?? '',
    partsUsed: cleanMapArray(safeRaw.partsUsed, 100),
    status: (truncateStr(safeRaw.status || 'PENDING', 120) || 'PENDING'),
    costEstimate: cleanNum(safeRaw.costEstimate),
    paidAmount: cleanNum(safeRaw.paidAmount),
    discount: cleanNum(safeRaw.discount),
    createdAt: (truncateStr(safeRaw.createdAt || nowISO, 64) || nowISO),
    updatedAt: (truncateStr(safeRaw.updatedAt || nowISO, 64) || nowISO),
    wasRepaired: Boolean(safeRaw.wasRepaired),
    wasCancelled: Boolean(safeRaw.wasCancelled),
    cancellationReason: truncateStr(safeRaw.cancellationReason ?? '', 500) ?? '',
    notes: truncateStr(safeRaw.notes ?? '', 5000) ?? '',
  };

  if (safeRaw.deliveredAt != null) payload.deliveredAt = truncateStr(safeRaw.deliveredAt, 64);
  if (safeRaw.technicianName != null) payload.technicianName = truncateStr(safeRaw.technicianName, 160);
  if (safeRaw.customerApprovalStatus && ['PENDING', 'APPROVED', 'REJECTED'].includes(safeRaw.customerApprovalStatus)) {
    payload.customerApprovalStatus = safeRaw.customerApprovalStatus;
  }
  if (safeRaw.customerApprovalDate != null) payload.customerApprovalDate = truncateStr(safeRaw.customerApprovalDate, 64);
  if (safeRaw.customerApprovalNotes != null) payload.customerApprovalNotes = truncateStr(safeRaw.customerApprovalNotes, 2000);
  if (safeRaw.customerSignature != null) payload.customerSignature = truncateStr(safeRaw.customerSignature, 250000);
  if (safeRaw.customerGender && ['MALE', 'FEMALE'].includes(safeRaw.customerGender)) {
    payload.customerGender = safeRaw.customerGender;
  }
  if (safeRaw.reportedBy != null) payload.reportedBy = truncateStr(safeRaw.reportedBy, 160);
  if (safeRaw.assignedTo != null) payload.assignedTo = truncateStr(safeRaw.assignedTo, 160);
  if (Array.isArray(safeRaw.history)) payload.history = cleanMapArray(safeRaw.history, 200);

  return stripUndefined(payload);
}

export function sanitizeCustomerPayload(uid: string, raw: Record<string, any>, forcedDocId?: string): Record<string, any> {
  const safeRaw = isPlainObject(raw) ? raw : {};
  const nowISO = new Date().toISOString();
  const safeId = sanitizeDocId(forcedDocId || safeRaw.id || `cust_${Date.now()}`);
  const payload: Record<string, any> = {
    ownerId: uid,
    id: safeId,
    name: (truncateStr(safeRaw.name ?? 'عميل', 200) || 'عميل'),
    phone: truncateStr(safeRaw.phone ?? '', 64) ?? '',
    additionalPhones: cleanStringArray(safeRaw.additionalPhones, 20, 64),
    createdAt: (truncateStr(safeRaw.createdAt || nowISO, 64) || nowISO),
    updatedAt: (truncateStr(safeRaw.updatedAt || nowISO, 64) || nowISO),
  };

  if (safeRaw.email != null) payload.email = truncateStr(safeRaw.email, 254);
  if (safeRaw.address != null) payload.address = truncateStr(safeRaw.address, 500);
  if (safeRaw.notes != null) payload.notes = truncateStr(safeRaw.notes, 5000);

  return stripUndefined(payload);
}

export function sanitizeStoreSettingsPayload(uid: string, raw: Record<string, any>): Record<string, any> {
  const safeRaw = isPlainObject(raw) ? raw : {};
  const nowISO = new Date().toISOString();
  const payload: Record<string, any> = {
    ownerId: uid,
    name: (truncateStr(safeRaw.name || 'مركز الصيانة الذكي', 200) || 'مركز الصيانة الذكي'),
    address: truncateStr(safeRaw.address ?? '', 500) ?? '',
    phone: truncateStr(safeRaw.phone ?? '', 64) ?? '',
    email: truncateStr(safeRaw.email ?? '', 254) ?? '',
    website: truncateStr(safeRaw.website ?? '', 300) ?? '',
    termsAndConditions: truncateStr(safeRaw.termsAndConditions ?? '', 10000) ?? '',
    deviceCategories: cleanStringArray(safeRaw.deviceCategories, 100, 120),
    deviceBrands: cleanStringArray(safeRaw.deviceBrands, 200, 120),
    deviceModels: cleanStringArray(safeRaw.deviceModels, 500, 160),
    deviceAccessories: cleanStringArray(safeRaw.deviceAccessories, 200, 120),
    commonIssues: cleanStringArray(safeRaw.commonIssues, 200, 250),
    spareParts: cleanStringArray(safeRaw.spareParts, 500, 160),
    technicians: cleanStringArray(safeRaw.technicians, 100, 160),
    ticketStatuses: cleanMapArray(safeRaw.ticketStatuses, 50),
    updatedAt: (truncateStr(safeRaw.updatedAt || nowISO, 64) || nowISO),
  };

  if (Array.isArray(safeRaw.cancellationReasons)) {
    payload.cancellationReasons = cleanStringArray(safeRaw.cancellationReasons, 200, 250);
  }

  if (typeof safeRaw.logo === 'string' && safeRaw.logo.length > 0) {
    payload.logo = truncateStr(safeRaw.logo, 600000);
  }
  if (isPlainObject(safeRaw.printSettings)) payload.printSettings = stripUndefined(safeRaw.printSettings);
  if (isPlainObject(safeRaw.whatsappTemplates)) payload.whatsappTemplates = stripUndefined(safeRaw.whatsappTemplates);
  if (isPlainObject(safeRaw.taxSettings)) payload.taxSettings = stripUndefined(safeRaw.taxSettings);
  if (isPlainObject(safeRaw.backupSettings)) payload.backupSettings = stripUndefined(safeRaw.backupSettings);
  if (safeRaw.themeMode && ['light', 'dark', 'system'].includes(safeRaw.themeMode)) payload.themeMode = safeRaw.themeMode;
  if (safeRaw.primaryColor != null) payload.primaryColor = truncateStr(safeRaw.primaryColor, 64);
  if (safeRaw.themePreset != null) payload.themePreset = truncateStr(safeRaw.themePreset, 64);
  if (safeRaw.themeAmbiance && ['clean', 'grid', 'glow', 'glass'].includes(safeRaw.themeAmbiance)) payload.themeAmbiance = safeRaw.themeAmbiance;
  if (safeRaw.uiDensity && ['standard', 'compact', 'spacious'].includes(safeRaw.uiDensity)) payload.uiDensity = safeRaw.uiDensity;
  if (safeRaw.fontScale && ['sm', 'normal', 'medium', 'large', 'xlarge', 'huge'].includes(safeRaw.fontScale)) payload.fontScale = safeRaw.fontScale;
  if (isPlainObject(safeRaw.customerApprovalSettings)) {
    payload.customerApprovalSettings = stripUndefined(safeRaw.customerApprovalSettings);
  }
  if (isPlainObject(safeRaw.apiKeys)) payload.apiKeys = stripUndefined(safeRaw.apiKeys);
  if (isPlainObject(safeRaw.googleSyncSettings)) payload.googleSyncSettings = stripUndefined(safeRaw.googleSyncSettings);
  if (safeRaw.dashboardLockEnabled !== undefined) payload.dashboardLockEnabled = Boolean(safeRaw.dashboardLockEnabled);
  if (safeRaw.dashboardPin != null) payload.dashboardPin = truncateStr(safeRaw.dashboardPin, 32);

  return stripUndefined(payload);
}

function sanitizeForCollection(collectionName: string, uid: string, raw: Record<string, any>, forcedDocId?: string): Record<string, any> {
  if (collectionName === 'tickets') return sanitizeTicketPayload(uid, raw, forcedDocId);
  if (collectionName === 'customers') return sanitizeCustomerPayload(uid, raw, forcedDocId);
  if (collectionName === 'settings') return sanitizeStoreSettingsPayload(uid, raw);
  return stripUndefined({ ...raw, ownerId: uid });
}

// Normalize backup JSON from any version/shape into standard { settings, tickets, customers, users, timestamp }
export function normalizeBackupData(raw: any): {
  timestamp?: string;
  settings?: Record<string, any>;
  tickets?: any[];
  customers?: any[];
  users?: any[];
  meta?: Record<string, any>;
} {
  if (!raw || typeof raw !== 'object') return {};
  const source =
    isPlainObject(raw.data) && (raw.data.tickets || raw.data.customers || raw.data.settings)
      ? raw.data
      : isPlainObject(raw.backup) && (raw.backup.tickets || raw.backup.customers || raw.backup.settings)
        ? raw.backup
        : raw;

  const toArray = (val: any): any[] | undefined => {
    if (Array.isArray(val)) return val;
    if (isPlainObject(val)) {
      const vals = Object.values(val);
      if (vals.every((v) => isPlainObject(v))) return vals;
    }
    return undefined;
  };

  const tickets = toArray(source.tickets ?? source.repair_tickets);
  const customers = toArray(source.customers ?? source.repair_customers);
  const users = toArray(source.users ?? source.app_users);
  const rawSettings = source.settings ?? source.store_settings;
  const settings = isPlainObject(rawSettings) ? rawSettings : undefined;

  return {
    timestamp: source.timestamp || raw.timestamp,
    settings,
    tickets,
    customers,
    users,
    meta: source.meta || raw.meta,
  };
}

// Helper to commit batched Firestore writes/deletes in safe chunks of 400 operations
async function commitBatchedOps(
  ops: Array<{ type: 'set'; ref: any; data: Record<string, any> } | { type: 'delete'; ref: any }>
): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data);
      } else {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

export interface RestoreAccountResult {
  tickets?: any[];
  customers?: any[];
  settings?: Record<string, any>;
  syncedToCloud: boolean;
}

// Atomic, race-free restore of tickets, customers, and settings directly to the signed-in Google account in Firestore
export async function restoreAccountBackup(payload: {
  tickets?: any[];
  customers?: any[];
  settings?: Record<string, any>;
  mode?: 'OVERWRITE' | 'MERGE';
}): Promise<RestoreAccountResult> {
  const uid = getActiveAccountUid();
  if (!uid) {
    throw new Error('يرجى تسجيل الدخول بحساب Google أولاً لاستعادة البيانات.');
  }

  const mode = payload.mode || 'OVERWRITE';
  const result: RestoreAccountResult = { syncedToCloud: false };
  activeBulkRestoreCount += 1;

  try {
    const canSyncCloud = isFirestoreReady(db) && !isQuotaExceededActive();

    // 1. Restore Tickets
    if (Array.isArray(payload.tickets)) {
      const seen = new Set<string>();
      const sanitizedTickets: Record<string, any>[] = [];
      payload.tickets.forEach((rawItem, idx) => {
        if (!isPlainObject(rawItem)) return;
        const rawId = rawItem.id || rawItem.key || `ticket_${Date.now()}_${idx}`;
        let safeId = sanitizeDocId(rawId, idx);
        if (seen.has(safeId)) {
          safeId = sanitizeDocId(`${safeId}_${idx}`, idx);
        }
        seen.add(safeId);
        sanitizedTickets.push(sanitizeTicketPayload(uid, rawItem, safeId));
      });

      result.tickets = sanitizedTickets;

      if (canSyncCloud) {
        const colRef = safeCollection(db, 'accounts', uid, 'tickets');
        if (colRef) {
          const ops: Array<{ type: 'set'; ref: any; data: Record<string, any> } | { type: 'delete'; ref: any }> = [];
          const incomingIds = new Set<string>(sanitizedTickets.map((t) => String(t.id)));

          if (mode === 'OVERWRITE') {
            const existingSnap = await getDocs(query(colRef, where('ownerId', '==', uid), limit(2000)));
            existingSnap.forEach((docSnap) => {
              if (!incomingIds.has(docSnap.id)) {
                ops.push({ type: 'delete', ref: docSnap.ref });
              }
            });
          }

          for (const ticket of sanitizedTickets) {
            const docRef = safeDoc(db, 'accounts', uid, 'tickets', String(ticket.id));
            if (docRef) {
              ops.push({ type: 'set', ref: docRef, data: ticket });
            }
          }

          if (ops.length > 0) {
            await commitBatchedOps(ops);
          }
          result.syncedToCloud = true;
        }
      }

      try {
        localStorage.setItem(getScopedCacheKey(uid, 'tickets'), JSON.stringify(sanitizedTickets));
      } catch (e) {
        console.error('Failed caching restored tickets:', e);
      }
    }

    // 2. Restore Customers
    if (Array.isArray(payload.customers)) {
      const seen = new Set<string>();
      const sanitizedCustomers: Record<string, any>[] = [];
      payload.customers.forEach((rawItem, idx) => {
        if (!isPlainObject(rawItem)) return;
        const rawId = rawItem.id || rawItem.key || `cust_${Date.now()}_${idx}`;
        let safeId = sanitizeDocId(rawId, idx);
        if (seen.has(safeId)) {
          safeId = sanitizeDocId(`${safeId}_${idx}`, idx);
        }
        seen.add(safeId);
        sanitizedCustomers.push(sanitizeCustomerPayload(uid, rawItem, safeId));
      });

      result.customers = sanitizedCustomers;

      if (canSyncCloud) {
        const colRef = safeCollection(db, 'accounts', uid, 'customers');
        if (colRef) {
          const ops: Array<{ type: 'set'; ref: any; data: Record<string, any> } | { type: 'delete'; ref: any }> = [];
          const incomingIds = new Set<string>(sanitizedCustomers.map((c) => String(c.id)));

          if (mode === 'OVERWRITE') {
            const existingSnap = await getDocs(query(colRef, where('ownerId', '==', uid), limit(2000)));
            existingSnap.forEach((docSnap) => {
              if (!incomingIds.has(docSnap.id)) {
                ops.push({ type: 'delete', ref: docSnap.ref });
              }
            });
          }

          for (const customer of sanitizedCustomers) {
            const docRef = safeDoc(db, 'accounts', uid, 'customers', String(customer.id));
            if (docRef) {
              ops.push({ type: 'set', ref: docRef, data: customer });
            }
          }

          if (ops.length > 0) {
            await commitBatchedOps(ops);
          }
          result.syncedToCloud = true;
        }
      }

      try {
        localStorage.setItem(getScopedCacheKey(uid, 'customers'), JSON.stringify(sanitizedCustomers));
      } catch (e) {
        console.error('Failed caching restored customers:', e);
      }
    }

    // 3. Restore Settings
    if (isPlainObject(payload.settings)) {
      const sanitizedSettings = sanitizeStoreSettingsPayload(uid, {
        ...payload.settings,
        updatedAt: new Date().toISOString(),
      });

      result.settings = sanitizedSettings;

      if (canSyncCloud) {
        const settingsRef = safeDoc(db, 'accounts', uid, 'settings', 'global');
        if (settingsRef) {
          await setDoc(settingsRef, sanitizedSettings);
          result.syncedToCloud = true;
        }
      }

      try {
        localStorage.setItem(getScopedCacheKey(uid, 'settings', 'global'), JSON.stringify(sanitizedSettings));
      } catch (e) {
        console.error('Failed caching restored settings:', e);
      }
    }

    return result;
  } catch (err) {
    dispatchFirestoreError(err, 'restoreAccountBackup', OperationType.WRITE, `accounts/${uid}`);
    throw err;
  } finally {
    activeBulkRestoreCount = Math.max(0, activeBulkRestoreCount - 1);
    window.dispatchEvent(
      new CustomEvent('app-fast-refresh', {
        detail: {
          timestamp: Date.now(),
          source: 'restore',
          tickets: result.tickets,
          customers: result.customers,
          settings: result.settings,
        },
      })
    );
  }
}

// One-time safe migration of pre-Google-auth local data into the first signed-in Google account
export async function migrateLegacyLocalDataIfNeeded(uid: string): Promise<boolean> {
  if (!uid || !isFirestoreReady(db)) return false;
  try {
    const alreadyMigratedUid = localStorage.getItem('legacy_data_migrated_uid');
    if (alreadyMigratedUid) return false;

    const legacyTicketsRaw = localStorage.getItem('firestore_fallback_tickets');
    const legacyCustomersRaw = localStorage.getItem('firestore_fallback_customers');
    const legacySettingsRaw = localStorage.getItem('firestore_fallback_settings_global');

    if (!legacyTicketsRaw && !legacyCustomersRaw && !legacySettingsRaw) {
      localStorage.setItem('legacy_data_migrated_uid', uid);
      return false;
    }

    // Only migrate if the cloud Google account is currently empty
    const ticketsCol = safeCollection(db, 'accounts', uid, 'tickets');
    const customersCol = safeCollection(db, 'accounts', uid, 'customers');
    const settingsRef = safeDoc(db, 'accounts', uid, 'settings', 'global');
    if (!ticketsCol || !customersCol || !settingsRef) return false;

    const [ticketsSnap, customersSnap, settingsSnap] = await Promise.all([
      getDocs(query(ticketsCol, where('ownerId', '==', uid), limit(1))),
      getDocs(query(customersCol, where('ownerId', '==', uid), limit(1))),
      getDoc(settingsRef),
    ]);

    if (!ticketsSnap.empty || !customersSnap.empty || settingsSnap.exists()) {
      localStorage.setItem('legacy_data_migrated_uid', uid);
      return false;
    }

    const writes: Promise<void>[] = [];

    if (legacyTicketsRaw) {
      try {
        const parsed = JSON.parse(legacyTicketsRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          for (const item of parsed) {
            if (!item || typeof item !== 'object') continue;
            const safeId = sanitizeDocId(item.id || `t_${Date.now()}`);
            const sanitized = sanitizeTicketPayload(uid, item, safeId);
            const ref = safeDoc(db, 'accounts', uid, 'tickets', safeId);
            if (ref) writes.push(setDoc(ref, sanitized));
          }
        }
      } catch {}
    }

    if (legacyCustomersRaw) {
      try {
        const parsed = JSON.parse(legacyCustomersRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          for (const item of parsed) {
            if (!item || typeof item !== 'object') continue;
            const safeId = sanitizeDocId(item.id || `c_${Date.now()}`);
            const sanitized = sanitizeCustomerPayload(uid, item, safeId);
            const ref = safeDoc(db, 'accounts', uid, 'customers', safeId);
            if (ref) writes.push(setDoc(ref, sanitized));
          }
        }
      } catch {}
    }

    if (legacySettingsRaw) {
      try {
        const parsed = JSON.parse(legacySettingsRaw);
        if (parsed && typeof parsed === 'object') {
          const sanitized = sanitizeStoreSettingsPayload(uid, parsed);
          writes.push(setDoc(settingsRef, sanitized));
        }
      } catch {}
    }

    if (writes.length > 0) {
      await Promise.all(writes);
    }

    localStorage.setItem('legacy_data_migrated_uid', uid);
    return writes.length > 0;
  } catch (err) {
    console.warn('[Migration] Legacy local data migration skipped:', err);
    return false;
  }
}

// Helper to check for Firestore quota-exceeded, permission, or connection errors
const dispatchFirestoreError = (
  err: any,
  context?: string,
  operationType: OperationType = OperationType.WRITE,
  path: string | null = null
) => {
  const errMsg = String(err?.message || err || '').toLowerCase();
  const errCode = String(err?.code || '').toLowerCase();

  const isInvalidDb =
    errMsg.includes('collectionreference') ||
    errMsg.includes('documentreference') ||
    errMsg.includes('firebasefirestore') ||
    errMsg.includes('expected first argument to collection') ||
    errMsg.includes('expected first argument to doc');

  if (isInvalidDb) {
    console.warn(`[Firestore Local Fallback] ${context ? context + ': ' : ''}Operating with offline local storage.`);
    return;
  }

  const isPermission =
    errCode.includes('permission-denied') ||
    errMsg.includes('missing or insufficient permissions') ||
    errMsg.includes('permission_denied');

  if (isPermission) {
    try {
      handleFirestoreError(err, operationType, path);
    } catch {
      // Structured permission error already logged by handleFirestoreError
    }
  }

  const isQuota =
    errMsg.includes('quota') ||
    errMsg.includes('exhausted') ||
    errMsg.includes('limit exceeded') ||
    errCode.includes('resource-exhausted');

  const isUnavailable =
    errCode.includes('unavailable') ||
    errMsg.includes('could not reach cloud firestore') ||
    errMsg.includes('connection failed') ||
    errMsg.includes('offline') ||
    errMsg.includes('failed to get document') ||
    errMsg.includes('operation could not be completed');

  if (isQuota) {
    try {
      localStorage.setItem('firestore_quota_exceeded_flag', 'true');
      localStorage.setItem('firestore_quota_time', String(Date.now()));
    } catch (e) {
      console.error('Failed to write quota flag to localStorage', e);
    }
    console.warn(`[Firestore Quota Mode Active] ${context ? context + ': ' : ''}Using offline fallback storage.`);
  } else if (isUnavailable) {
    console.warn(`[Firestore Offline/Unavailable] ${context ? context + ': ' : ''}Operating with cached account data.`);
    return;
  } else if (!isPermission) {
    console.error(`Firestore Error${context ? ' in ' + context : ''}:`, err);
  }

  const event = new CustomEvent('firestore-error', {
    detail: {
      message: err?.message || String(err),
      isQuota,
      isPermission,
      code: err?.code || 'unknown',
    },
  });
  window.dispatchEvent(event);
};

// Helper to check if quota mode is safely active
export const isQuotaExceededActive = (): boolean => {
  try {
    const flag = localStorage.getItem('firestore_quota_exceeded_flag');
    if (flag !== 'true') return false;

    const timestamp = localStorage.getItem('firestore_quota_time');
    if (!timestamp) return true;

    // Auto-reset after 12 hours to try fresh again for the next day's quota
    const elapsed = Date.now() - Number(timestamp);
    if (elapsed > 12 * 60 * 60 * 1000) {
      localStorage.removeItem('firestore_quota_exceeded_flag');
      localStorage.removeItem('firestore_quota_time');
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

export const resetFirestoreQuotaFlag = (): void => {
  try {
    localStorage.removeItem('firestore_quota_exceeded_flag');
    localStorage.removeItem('firestore_quota_time');
  } catch {}
};

interface MergeableItem {
  id?: string | number;
  key?: string | number;
  name?: string | number;
  updatedAt?: string;
  [key: string]: any;
}

export function useFirestore<T extends MergeableItem>(
  uid: string | null,
  collectionName: string,
  defaultData: T[]
) {
  const dataRef = useRef<T[]>(defaultData);
  const pendingWritesRef = useRef<number>(0);
  const cacheKey = getScopedCacheKey(uid, collectionName);

  const readScopedCache = (targetUid: string | null): T[] => {
    if (!targetUid) return defaultData;
    try {
      const saved = localStorage.getItem(getScopedCacheKey(targetUid, collectionName));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {}
    return defaultData;
  };

  const [data, setDataState] = useState<T[]>(() => {
    const init = readScopedCache(uid);
    dataRef.current = init;
    return init;
  });

  const [loading, setLoading] = useState<boolean>(() => Boolean(uid) && !isQuotaExceededActive());

  const setData = (newVal: T[] | any) => {
    let safeArray: T[];
    if (Array.isArray(newVal)) {
      safeArray = newVal;
    } else if (newVal && typeof newVal === 'object' && ('id' in newVal || 'key' in newVal)) {
      safeArray = [newVal as T];
    } else {
      safeArray = [];
    }
    dataRef.current = safeArray;
    setDataState(safeArray);
  };

  // Reset state immediately when switching Google accounts or logging out
  useEffect(() => {
    if (!uid) {
      setData(defaultData);
      setLoading(false);
      return;
    }
    const cached = readScopedCache(uid);
    setData(cached);
  }, [uid, collectionName]);

  // Listen for instant app-wide refresh broadcast
  useEffect(() => {
    if (!uid) return;
    const handleFastRefresh = (e: Event) => {
      try {
        const detail = (e as CustomEvent)?.detail;
        if (detail && Array.isArray(detail[collectionName])) {
          const directItems = detail[collectionName] as T[];
          dataRef.current = directItems;
          setDataState(directItems);
          return;
        }
        const saved = localStorage.getItem(cacheKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            dataRef.current = parsed;
            setDataState(parsed);
          }
        }
      } catch (err) {
        console.error(`Fast refresh sync error for ${collectionName}:`, err);
      }
    };
    window.addEventListener('app-fast-refresh', handleFastRefresh);
    return () => window.removeEventListener('app-fast-refresh', handleFastRefresh);
  }, [uid, cacheKey, collectionName]);

  useEffect(() => {
    // Strictly auth-gated: never attach Firestore listeners when signed out
    if (!uid) {
      setLoading(false);
      return;
    }

    if (isQuotaExceededActive()) {
      setLoading(false);
      return;
    }

    if (!isFirestoreReady(db)) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const loadingTimeout = setTimeout(() => {
      setLoading(false);
    }, 2000);

    const firestorePath = `accounts/${uid}/${collectionName}`;
    let unsubscribe = () => {};

    try {
      const colRef = safeCollection(db, 'accounts', uid, collectionName);
      if (!colRef) {
        clearTimeout(loadingTimeout);
        setLoading(false);
        return;
      }

      // Bounded, owner-scoped query matching firestore.rules allow list
      const scopedQuery = query(colRef, where('ownerId', '==', uid), limit(2000));

      unsubscribe = onSnapshot(
        scopedQuery,
        (snapshot) => {
          clearTimeout(loadingTimeout);
          // Skip intermediate snapshot echoes while an atomic bulk restore or multi-doc write is in flight
          if (activeBulkRestoreCount > 0 || pendingWritesRef.current > 0) {
            return;
          }
          const remoteItems: T[] = [];
          const seen = new Set<string>();

          snapshot.forEach((docSnap) => {
            const item = { ...(docSnap.data() as T), id: (docSnap.data() as any)?.id || docSnap.id };
            const id = (item as any)?.id || (item as any)?.key || (item as any)?.name;
            if (id) {
              const strId = String(id);
              if (!seen.has(strId)) {
                seen.add(strId);
                remoteItems.push(item);
              }
            } else {
              remoteItems.push(item);
            }
          });

          setData(remoteItems);
          setLoading(false);

          try {
            localStorage.setItem(cacheKey, JSON.stringify(remoteItems));
          } catch (e) {
            console.error('Local storage quota full, unable to cache account list', e);
          }
        },
        (error) => {
          clearTimeout(loadingTimeout);
          dispatchFirestoreError(error, `useFirestore [onSnapshot ${firestorePath}]`, OperationType.LIST, firestorePath);
          setLoading(false);
        }
      );
    } catch (err) {
      clearTimeout(loadingTimeout);
      dispatchFirestoreError(err, `setup useFirestore [${firestorePath}]`, OperationType.LIST, firestorePath);
      setLoading(false);
    }

    return () => {
      clearTimeout(loadingTimeout);
      unsubscribe();
    };
  }, [uid, collectionName, cacheKey]);

  // Delta update method scoped strictly to accounts/{uid}/{collectionName}
  const updateData = async (newData: T[] | ((prev: T[]) => T[]) | any) => {
    if (!uid) return;

    const currentList = Array.isArray(dataRef.current) ? [...dataRef.current] : [];
    let resolvedData: any;

    if (typeof newData === 'function') {
      try {
        resolvedData = (newData as any)(currentList);
      } catch (e) {
        console.error('Error executing updater function in useFirestore:', e);
        resolvedData = currentList;
      }
    } else {
      resolvedData = newData;
    }

    if (resolvedData && !Array.isArray(resolvedData) && typeof resolvedData === 'object') {
      if (Array.isArray(resolvedData[collectionName])) {
        resolvedData = resolvedData[collectionName];
      } else if (Array.isArray((resolvedData as any).tickets)) {
        resolvedData = (resolvedData as any).tickets;
      } else if (Array.isArray((resolvedData as any).items)) {
        resolvedData = (resolvedData as any).items;
      } else if (Array.isArray((resolvedData as any).data)) {
        resolvedData = (resolvedData as any).data;
      } else {
        const itemId = resolvedData.id || resolvedData.key || resolvedData.name;
        if (itemId) {
          const singleItem = resolvedData;
          const strId = String(itemId);
          const idx = currentList.findIndex((item: any) => String(item?.id || item?.key || item?.name) === strId);
          if (idx !== -1) {
            resolvedData = currentList.map((item: any, i: number) => (i === idx ? { ...item, ...singleItem } : item));
          } else {
            resolvedData = [singleItem, ...currentList];
          }
        } else {
          const values = Object.values(resolvedData);
          if (values.length > 0 && values.every((v) => v && typeof v === 'object' && ('id' in (v as any) || 'key' in (v as any)))) {
            resolvedData = values;
          } else {
            resolvedData = currentList;
          }
        }
      }
    }

    const safeResolved: any[] = Array.isArray(resolvedData) ? resolvedData : currentList;

    const seen = new Set<string>();
    const cleanedData: T[] = [];
    safeResolved.forEach((item: any, idx: number) => {
      if (!item || typeof item !== 'object') return;
      const rawId = item?.id || item?.key || item?.name || `item_${Date.now()}_${idx}`;
      const safeId = sanitizeDocId(rawId, idx);
      if (seen.has(safeId)) return;
      seen.add(safeId);
      cleanedData.push(sanitizeForCollection(collectionName, uid, item, safeId) as T);
    });

    const previousCachedData = [...currentList];

    // 1. Optimistic local state + scoped cache update
    setData(cleanedData);
    try {
      localStorage.setItem(cacheKey, JSON.stringify(cleanedData));
    } catch (e) {
      console.error('Failed to write account cache to localStorage:', e);
    }

    // 2. Sync delta changes to Firestore under accounts/{uid}/{collectionName} using writeBatch
    if (isQuotaExceededActive() || !isFirestoreReady(db)) {
      return;
    }

    const firestorePath = `accounts/${uid}/${collectionName}`;
    pendingWritesRef.current += 1;
    try {
      const previousMap = new Map<string, T>();
      previousCachedData.forEach((item) => {
        const rawId = item?.id || item?.key || item?.name;
        if (rawId) previousMap.set(sanitizeDocId(rawId), item);
      });

      const newMap = new Map<string, T>();
      cleanedData.forEach((item) => {
        const rawId = item?.id || item?.key || item?.name;
        if (rawId) newMap.set(sanitizeDocId(rawId), item);
      });

      const ops: Array<{ type: 'set'; ref: any; data: Record<string, any> } | { type: 'delete'; ref: any }> = [];

      for (const [safeId, newItem] of newMap) {
        const prevItem = previousMap.get(safeId);
        const docRef = safeDoc(db, 'accounts', uid, collectionName, safeId);
        if (!docRef) continue;
        if (!prevItem || JSON.stringify(prevItem) !== JSON.stringify(newItem)) {
          ops.push({ type: 'set', ref: docRef, data: newItem as Record<string, any> });
        }
      }

      // If clearing the whole collection, also query Firestore so no stale remote docs remain
      if (cleanedData.length === 0) {
        const colRef = safeCollection(db, 'accounts', uid, collectionName);
        if (colRef) {
          const remoteSnap = await getDocs(query(colRef, where('ownerId', '==', uid), limit(2000)));
          remoteSnap.forEach((d) => {
            ops.push({ type: 'delete', ref: d.ref });
          });
        }
      } else {
        for (const [safeId] of previousMap) {
          if (!newMap.has(safeId)) {
            const docRef = safeDoc(db, 'accounts', uid, collectionName, safeId);
            if (docRef) {
              ops.push({ type: 'delete', ref: docRef });
            }
          }
        }
      }

      if (ops.length > 0) {
        await commitBatchedOps(ops);
      }
    } catch (err) {
      dispatchFirestoreError(err, `background delta saving [${firestorePath}]`, OperationType.WRITE, firestorePath);
    } finally {
      pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
    }
  };

  return [data, updateData, loading] as const;
}

export function useFirestoreDoc<T>(
  uid: string | null,
  collectionName: string,
  docId: string,
  defaultData: T
) {
  const dataRef = useRef<T>(defaultData);
  const cacheKey = getScopedCacheKey(uid, collectionName, docId);

  const readScopedDocCache = (targetUid: string | null): T => {
    if (!targetUid) return defaultData;
    try {
      const saved = localStorage.getItem(getScopedCacheKey(targetUid, collectionName, docId));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return { ...defaultData, ...parsed };
        }
      }
    } catch {}
    return defaultData;
  };

  const [data, setDataState] = useState<T>(() => {
    const init = readScopedDocCache(uid);
    dataRef.current = init;
    return init;
  });

  const setData = (newVal: T) => {
    dataRef.current = newVal;
    setDataState(newVal);
  };

  const [loading, setLoading] = useState<boolean>(() => Boolean(uid) && !isQuotaExceededActive());

  // Reset immediately when Google account changes
  useEffect(() => {
    if (!uid) {
      setData(defaultData);
      setLoading(false);
      return;
    }
    const cached = readScopedDocCache(uid);
    setData(cached);
  }, [uid, collectionName, docId]);

  useEffect(() => {
    if (!uid) return;
    const handleFastRefresh = (e: Event) => {
      try {
        const detail = (e as CustomEvent)?.detail;
        if (detail && collectionName === 'settings' && detail.settings && typeof detail.settings === 'object') {
          const merged = { ...defaultData, ...(detail.settings as T) };
          dataRef.current = merged;
          setDataState(merged);
          return;
        }
        const saved = localStorage.getItem(cacheKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object') {
            const merged = { ...defaultData, ...(parsed as T) };
            dataRef.current = merged;
            setDataState(merged);
          }
        }
      } catch (err) {
        console.error(`Fast refresh doc sync error for ${collectionName}/${docId}:`, err);
      }
    };
    window.addEventListener('app-fast-refresh', handleFastRefresh);
    return () => window.removeEventListener('app-fast-refresh', handleFastRefresh);
  }, [uid, cacheKey, collectionName, docId]);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return;
    }

    if (isQuotaExceededActive() || !isFirestoreReady(db)) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const loadingTimeout = setTimeout(() => {
      setLoading(false);
    }, 2000);

    const firestorePath = `accounts/${uid}/${collectionName}/${docId}`;
    let unsubscribe = () => {};

    try {
      const docRef = safeDoc(db, 'accounts', uid, collectionName, docId);
      if (!docRef) {
        clearTimeout(loadingTimeout);
        setLoading(false);
        return;
      }

      unsubscribe = onSnapshot(
        docRef,
        (documentSnapshot) => {
          clearTimeout(loadingTimeout);
          if (activeBulkRestoreCount > 0) {
            return;
          }
          if (documentSnapshot.exists()) {
            const docData = { ...defaultData, ...(documentSnapshot.data() as T) };
            setData(docData);
            try {
              localStorage.setItem(cacheKey, JSON.stringify(docData));
            } catch (e) {
              console.error('LocalStorage write failed', e);
            }
            setLoading(false);
          } else {
            // Document does not yet exist in this Google account — initialize with defaults in local state
            const initialData = readScopedDocCache(uid);
            setData(initialData);
            setLoading(false);
          }
        },
        (error) => {
          clearTimeout(loadingTimeout);
          dispatchFirestoreError(error, `useFirestoreDoc [onSnapshot ${firestorePath}]`, OperationType.GET, firestorePath);
          setLoading(false);
        }
      );
    } catch (err) {
      clearTimeout(loadingTimeout);
      dispatchFirestoreError(err, `setup doc onSnapshot [${firestorePath}]`, OperationType.GET, firestorePath);
      setLoading(false);
    }

    return () => {
      clearTimeout(loadingTimeout);
      unsubscribe();
    };
  }, [uid, collectionName, docId, cacheKey]);

  const updateData = async (newData: T | ((prev: T) => T)) => {
    if (!uid) return;

    const resolvedData =
      typeof newData === 'function' ? (newData as (prev: T) => T)(dataRef.current) : newData;

    const sanitized = sanitizeForCollection(collectionName, uid, resolvedData as Record<string, any>) as T;

    setData(sanitized);
    try {
      localStorage.setItem(cacheKey, JSON.stringify(sanitized));
    } catch (e) {
      console.error('LocalStorage write failed', e);
    }

    if (isQuotaExceededActive() || !isFirestoreReady(db)) {
      return;
    }

    const firestorePath = `accounts/${uid}/${collectionName}/${docId}`;
    try {
      const docRef = safeDoc(db, 'accounts', uid, collectionName, docId);
      if (docRef) {
        await setDoc(docRef, sanitized as object);
      }
    } catch (err) {
      dispatchFirestoreError(err, `background saving doc [${firestorePath}]`, OperationType.WRITE, firestorePath);
    }
  };

  return [data, updateData, loading] as const;
}
