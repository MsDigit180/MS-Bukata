import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  getAuth,
  inMemoryPersistence,
  setPersistence,
} from 'firebase/auth';
import {
  Firestore,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
const storageBucket = (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim();
const messagingSenderId = (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim();
const appId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();
const firestoreDatabaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID || '').trim() || 'ai-studio-msbukata-ce235d9b-59bd-4934-bce0-1f2a9ea7ad73';

const missingVars: string[] = [];
if (!apiKey) missingVars.push('VITE_FIREBASE_API_KEY');
if (!projectId) missingVars.push('VITE_FIREBASE_PROJECT_ID');
if (!authDomain) missingVars.push('VITE_FIREBASE_AUTH_DOMAIN');
if (!storageBucket) missingVars.push('VITE_FIREBASE_STORAGE_BUCKET');
if (!appId) missingVars.push('VITE_FIREBASE_APP_ID');

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let secondaryAuthInstance: Auth | null = null;

if (missingVars.length === 0) {
  const firebaseConfig = {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    firestoreDatabaseId,
  };

  const existingApps = getApps();
  appInstance =
    existingApps.find((a: FirebaseApp) => a.name === '[DEFAULT]') ||
    initializeApp(firebaseConfig);

  authInstance = getAuth(appInstance);
  setPersistence(authInstance, browserLocalPersistence).catch((err) => {
    console.warn('Auth local persistence warning:', err);
  });

  try {
    dbInstance = initializeFirestore(
      appInstance,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
  }

  const secondaryApp =
    existingApps.find((a: FirebaseApp) => a.name === 'SecondaryPartnerCreator') ||
    initializeApp(firebaseConfig, 'SecondaryPartnerCreator');
  secondaryAuthInstance = getAuth(secondaryApp);
  setPersistence(secondaryAuthInstance, inMemoryPersistence).catch((err) => {
    console.warn('Secondary Auth persistence warning:', err);
  });
}

export const primaryApp = appInstance as FirebaseApp;
export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;
export const secondaryPartnerAuth = secondaryAuthInstance as Auth;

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
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider: { providerId: string; email: string | null }) => ({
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

export async function testConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'settings', 'commissions'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is offline (IndexedDB local cache will be used).');
    }
    return false;
  }
}

export const LEGACY_PLACEHOLDER_PHONES = ['22790000000'] as const;
export const UNSET_PHONE_PLACEHOLDER = 'non_renseigne';

export function normalizeNigerPhone(rawInput: string): string {
  const digits = rawInput.replace(/\D/g, '');
  if (digits.startsWith('00227') && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith('227') && digits.length === 11) {
    return digits;
  }
  if (digits.length === 8) {
    return `227${digits}`;
  }
  return digits.startsWith('227') ? digits : `227${digits}`;
}

export function extractPhoneFromSyntheticEmail(email?: string | null): string | null {
  if (!email) return null;
  const match = email.trim().toLowerCase().match(/^(\d{8,15})@bukata\.app$/);
  if (!match) return null;
  const norm = normalizeNigerPhone(match[1]);
  if (norm.length < 11) return null;
  return norm;
}

export function isRealNigerPhone(
  phone?: string | null,
  role?: string,
  syntheticEmail?: string | null
): boolean {
  if (!phone) return false;
  const trimmed = phone.trim().toLowerCase();
  if (!trimmed || trimmed === UNSET_PHONE_PLACEHOLDER) return false;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8) return false;
  const norm = normalizeNigerPhone(digits);
  if (norm.length < 11) return false;
  if (role !== 'admin' && (LEGACY_PLACEHOLDER_PHONES as readonly string[]).includes(norm)) {
    return syntheticEmail?.trim().toLowerCase() === `${norm}@bukata.app`;
  }
  return true;
}

export function formatNigerPhoneDisplay(phone: string): string {
  if (!phone || phone.trim().toLowerCase() === UNSET_PHONE_PLACEHOLDER) {
    return 'Non renseigné';
  }
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) {
    return 'Non renseigné';
  }
  const norm = normalizeNigerPhone(digits);
  const local = norm.startsWith('227') ? norm.slice(3) : norm;
  if (local.length === 8) {
    return `+227 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)}`;
  }
  return `+${norm}`;
}

export function phoneToSyntheticEmail(rawPhone: string): string {
  const normalized = normalizeNigerPhone(rawPhone);
  return `${normalized}@bukata.app`;
}

export { missingVars };
