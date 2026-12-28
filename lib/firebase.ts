import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore, doc, getDoc, setDoc, getDocFromServer } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider, Auth, User as FirebaseUser } from 'firebase/auth';
import rawConfig from '../firebase-applet-config.json';

// Handle potential ESM default wrapping or direct object
const firebaseConfig = (rawConfig as any)?.default || rawConfig || {};

let appInstance: FirebaseApp | null = null;
try {
  if (firebaseConfig && (firebaseConfig.projectId || firebaseConfig.apiKey)) {
    appInstance = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  } else if (getApps().length > 0) {
    appInstance = getApp();
  }
} catch (e) {
  console.warn('[Firebase] App initialization notice:', e);
}

let dbInstance: Firestore | null = null;
try {
  if (appInstance) {
    const dbId = (firebaseConfig as any).firestoreDatabaseId || (firebaseConfig as any).databaseId;
    dbInstance = dbId ? getFirestore(appInstance, dbId) : getFirestore(appInstance);
  }
} catch (e) {
  console.warn('[Firebase] Firestore initialization notice:', e);
}

let authInstance: Auth | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;
try {
  if (appInstance) {
    authInstance = getAuth(appInstance);
    googleProviderInstance = new GoogleAuthProvider();
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' });
    googleProviderInstance.addScope('https://www.googleapis.com/auth/drive.file');
    googleProviderInstance.addScope('https://www.googleapis.com/auth/drive.metadata.readonly');
    googleProviderInstance.addScope('https://www.googleapis.com/auth/contacts');
    googleProviderInstance.addScope('https://www.googleapis.com/auth/tasks');
    googleProviderInstance.addScope('https://www.googleapis.com/auth/tasks.readonly');
  }
} catch (e) {
  console.warn('[Firebase] Auth/Provider initialization notice:', e);
}

export const app = appInstance;
export const db = dbInstance as unknown as Firestore;
export const auth = authInstance as unknown as Auth;
export const googleProvider = googleProviderInstance as unknown as GoogleAuthProvider;

// --- Structured Firestore Error Handling ---
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid ?? null,
      email: auth?.currentUser?.email ?? null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId ?? null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- Startup Firestore Connection Validation ---
async function testConnection() {
  if (!dbInstance) return;
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

// --- Account Profile Sync under accounts/{uid} ---
export async function syncAccountProfile(firebaseUser: FirebaseUser): Promise<void> {
  if (!dbInstance || !firebaseUser?.uid) return;
  const profilePath = `accounts/${firebaseUser.uid}`;
  const profileRef = doc(dbInstance, 'accounts', firebaseUser.uid);
  const nowISO = new Date().toISOString();

  try {
    const existingSnap = await getDoc(profileRef);
    const existingCreatedAt = existingSnap.exists()
      ? String(existingSnap.data()?.createdAt || nowISO)
      : nowISO;

    const payload: Record<string, any> = {
      uid: firebaseUser.uid,
      email: (firebaseUser.email || '').slice(0, 254),
      displayName: (
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'مستخدم Google'
      ).slice(0, 160),
      createdAt: existingCreatedAt.slice(0, 64),
      updatedAt: nowISO,
    };

    if (firebaseUser.photoURL) {
      payload.photoURL = firebaseUser.photoURL.slice(0, 1024);
    }

    await setDoc(profileRef, payload);
  } catch (error) {
    const errMsg = String((error as any)?.message || error || '').toLowerCase();
    if (errMsg.includes('permission') || errMsg.includes('insufficient')) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    }
    console.warn('[Firebase] Account profile sync notice:', error);
  }
}
