import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import {
  Firestore,
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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

const existingApps = getApps();
export const primaryApp: FirebaseApp =
  existingApps.find((a: FirebaseApp) => a.name === '[DEFAULT]') ||
  initializeApp(firebaseConfig);

// CRITICAL: The app requires firestoreDatabaseId per firebase integration skill
export const db: Firestore = getFirestore(
  primaryApp,
  firebaseConfig.firestoreDatabaseId
);
export const auth: Auth = getAuth(primaryApp);

// Seconde instance Firebase App côté client : permet à l'admin de créer un compte Auth partenaire sans écraser sa propre session
export const secondaryPartnerApp: FirebaseApp =
  existingApps.find((a: FirebaseApp) => a.name === 'SecondaryPartnerCreator') ||
  initializeApp(firebaseConfig, 'SecondaryPartnerCreator');
export const secondaryPartnerAuth: Auth = getAuth(secondaryPartnerApp);

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider: { providerId: string; email: string | null }) => ({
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

// Test initial connection as required by skill
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'settings', 'connection_test'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is offline or network unavailable.');
    }
    return false;
  }
}

/**
 * Normalise un numéro de téléphone nigérien au format 227XXXXXXXX
 */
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

/**
 * Formate un numéro 227XXXXXXXX en affichage lisible : +227 96 11 22 33
 */
export function formatNigerPhoneDisplay(phone: string): string {
  const norm = normalizeNigerPhone(phone);
  const local = norm.startsWith('227') ? norm.slice(3) : norm;
  if (local.length === 8) {
    return `+227 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)}`;
  }
  return `+${norm}`;
}

/**
 * Dérive l'email synthétique utilisé par Firebase Auth Email/Password sur le plan Spark
 * Ex: "96 11 22 33" -> "22796112233@bukata.app"
 */
export function phoneToSyntheticEmail(rawPhone: string): string {
  const normalized = normalizeNigerPhone(rawPhone);
  return `${normalized}@bukata.app`;
}
