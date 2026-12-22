import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import {
  ADMIN_USER,
  AUDIT_LOG_1,
  CATEGORY_1,
  CLIENT_1,
  CLIENT_2,
  COMMISSION_SETTINGS,
  DISPUTE_1,
  FCM_TOKEN_CLIENT_1,
  LOG_1,
  NOTIF_1,
  PARTNER_ACTIVE_IT,
  PARTNER_CATALOG_ITEM_1,
  PARTNER_CATALOG_ITEM_OTHER,
  PARTNER_CATALOG_ITEM_SUSPENDED,
  PARTNER_ELEC,
  PARTNER_EN_VALIDATION,
  PARTNER_OTHER,
  PARTNER_PUBLIC_ACTIVE_IT,
  PARTNER_PUBLIC_ELEC,
  PARTNER_PUBLIC_EN_VALIDATION,
  PARTNER_PUBLIC_OTHER,
  PARTNER_PUBLIC_SUSPENDED,
  PARTNER_SUSPENDED,
  PARTNER_USER_ACTIVE_IT,
  PARTNER_USER_ELEC,
  PARTNER_USER_EN_VALIDATION,
  PARTNER_USER_OTHER,
  PARTNER_USER_SUSPENDED,
  PASSWORD_RESET_1,
  REQ_ACCEPTED,
  REQ_CANCELLED,
  REQ_DONE,
  REQ_IN_PROGRESS_ELEC,
  REQ_IN_PROGRESS_EN_VALIDATION,
  REQ_IN_PROGRESS_IT,
  REQ_IN_PROGRESS_SUSPENDED,
  REQ_PENDING,
  REVIEW_1,
  SERVICE_IT,
  ZONE_1,
  ADMIN_DOC,
} from './fixtures';

export const TEST_PROJECT_ID = 'demo-ms-bukata';

function getEmulatorHostAndPort(): { host: string; port: number } {
  const raw = process.env.FIRESTORE_EMULATOR_HOST?.trim();
  if (raw && raw.includes(':')) {
    const lastColon = raw.lastIndexOf(':');
    const host = raw.slice(0, lastColon);
    const port = Number(raw.slice(lastColon + 1));
    if (host && Number.isFinite(port)) {
      return { host, port };
    }
  }
  return { host: '127.0.0.1', port: 8080 };
}

export async function createRulesTestEnv(): Promise<RulesTestEnvironment> {
  const rulesPath = resolve(process.cwd(), 'firestore.rules');
  const rules = readFileSync(rulesPath, 'utf8');
  const { host, port } = getEmulatorHostAndPort();

  return initializeTestEnvironment({
    projectId: TEST_PROJECT_ID,
    firestore: {
      rules,
      host,
      port,
    },
  });
}

export function getContexts(testEnv: RulesTestEnvironment) {
  return {
    unauth: testEnv.unauthenticatedContext().firestore(),
    admin: testEnv.authenticatedContext(ADMIN_USER.uid, {
      email: 'ops-admin@example.com',
      email_verified: true,
    }).firestore(),
    spoofAdmin: testEnv.authenticatedContext('spoofAdmin1', {
      email: 'admin@example.com',
      email_verified: false,
    }).firestore(),
    client1: testEnv.authenticatedContext(CLIENT_1.uid, {
      email: 'client1@example.com',
      email_verified: true,
    }).firestore(),
    client2: testEnv.authenticatedContext(CLIENT_2.uid, {
      email: 'client2@example.com',
      email_verified: true,
    }).firestore(),
    partnerActiveIt: testEnv.authenticatedContext(PARTNER_ACTIVE_IT.uid, {
      email: 'partner-it@example.com',
      email_verified: true,
    }).firestore(),
    partnerElec: testEnv.authenticatedContext(PARTNER_ELEC.uid, {
      email: 'partner-elec@example.com',
      email_verified: true,
    }).firestore(),
    partnerOther: testEnv.authenticatedContext(PARTNER_OTHER.uid, {
      email: 'partner-other@example.com',
      email_verified: true,
    }).firestore(),
    partnerSuspended: testEnv.authenticatedContext(PARTNER_SUSPENDED.uid, {
      email: 'partner-suspended@example.com',
      email_verified: true,
    }).firestore(),
    partnerEnValidation: testEnv.authenticatedContext(PARTNER_EN_VALIDATION.uid, {
      email: 'partner-pending@example.com',
      email_verified: true,
    }).firestore(),
    partnerNew: testEnv.authenticatedContext('partnerNew1', {
      email: 'partner-new@example.com',
      email_verified: true,
    }).firestore(),
    attacker: testEnv.authenticatedContext('attacker1', {
      email: 'attacker@example.com',
      email_verified: true,
    }).firestore(),
  };
}

export async function seedBaseData(testEnv: RulesTestEnvironment): Promise<void> {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    await Promise.all([
      // Admins & Users
      setDoc(doc(db, 'admins', ADMIN_DOC.uid), ADMIN_DOC),
      setDoc(doc(db, 'users', ADMIN_USER.uid), ADMIN_USER),
      setDoc(doc(db, 'users', CLIENT_1.uid), CLIENT_1),
      setDoc(doc(db, 'users', CLIENT_2.uid), CLIENT_2),
      setDoc(doc(db, 'users', PARTNER_USER_ACTIVE_IT.uid), PARTNER_USER_ACTIVE_IT),
      setDoc(doc(db, 'users', PARTNER_USER_ELEC.uid), PARTNER_USER_ELEC),
      setDoc(doc(db, 'users', PARTNER_USER_OTHER.uid), PARTNER_USER_OTHER),
      setDoc(doc(db, 'users', PARTNER_USER_SUSPENDED.uid), PARTNER_USER_SUSPENDED),
      setDoc(doc(db, 'users', PARTNER_USER_EN_VALIDATION.uid), PARTNER_USER_EN_VALIDATION),

      // Partners (private)
      setDoc(doc(db, 'partners', PARTNER_ACTIVE_IT.uid), PARTNER_ACTIVE_IT),
      setDoc(doc(db, 'partners', PARTNER_ELEC.uid), PARTNER_ELEC),
      setDoc(doc(db, 'partners', PARTNER_OTHER.uid), PARTNER_OTHER),
      setDoc(doc(db, 'partners', PARTNER_SUSPENDED.uid), PARTNER_SUSPENDED),
      setDoc(doc(db, 'partners', PARTNER_EN_VALIDATION.uid), PARTNER_EN_VALIDATION),

      // PartnerPublic (public catalog)
      setDoc(doc(db, 'partnerPublic', PARTNER_PUBLIC_ACTIVE_IT.uid), PARTNER_PUBLIC_ACTIVE_IT),
      setDoc(doc(db, 'partnerPublic', PARTNER_PUBLIC_ELEC.uid), PARTNER_PUBLIC_ELEC),
      setDoc(doc(db, 'partnerPublic', PARTNER_PUBLIC_OTHER.uid), PARTNER_PUBLIC_OTHER),
      setDoc(doc(db, 'partnerPublic', PARTNER_PUBLIC_SUSPENDED.uid), PARTNER_PUBLIC_SUSPENDED),
      setDoc(
        doc(db, 'partnerPublic', PARTNER_PUBLIC_EN_VALIDATION.uid),
        PARTNER_PUBLIC_EN_VALIDATION
      ),

      // Reference catalogs & settings
      setDoc(doc(db, 'settings', 'commissions'), COMMISSION_SETTINGS),
      setDoc(doc(db, 'serviceCategories', CATEGORY_1.id), CATEGORY_1),
      setDoc(doc(db, 'services', SERVICE_IT.id), SERVICE_IT),
      setDoc(doc(db, 'zones', ZONE_1.id), ZONE_1),

      // Partner Catalogs
      setDoc(doc(db, 'partnerCatalogs', PARTNER_CATALOG_ITEM_1.id), PARTNER_CATALOG_ITEM_1),
      setDoc(
        doc(db, 'partnerCatalogs', PARTNER_CATALOG_ITEM_OTHER.id),
        PARTNER_CATALOG_ITEM_OTHER
      ),
      setDoc(
        doc(db, 'partnerCatalogs', PARTNER_CATALOG_ITEM_SUSPENDED.id),
        PARTNER_CATALOG_ITEM_SUSPENDED
      ),

      // Requests across lifecycle states
      setDoc(doc(db, 'requests', REQ_PENDING.id), REQ_PENDING),
      setDoc(doc(db, 'requests', REQ_ACCEPTED.id), REQ_ACCEPTED),
      setDoc(doc(db, 'requests', REQ_IN_PROGRESS_IT.id), REQ_IN_PROGRESS_IT),
      setDoc(doc(db, 'requests', REQ_IN_PROGRESS_ELEC.id), REQ_IN_PROGRESS_ELEC),
      setDoc(doc(db, 'requests', REQ_IN_PROGRESS_SUSPENDED.id), REQ_IN_PROGRESS_SUSPENDED),
      setDoc(
        doc(db, 'requests', REQ_IN_PROGRESS_EN_VALIDATION.id),
        REQ_IN_PROGRESS_EN_VALIDATION
      ),
      setDoc(doc(db, 'requests', REQ_DONE.id), REQ_DONE),
      setDoc(doc(db, 'requests', REQ_CANCELLED.id), REQ_CANCELLED),

      // Reviews, Disputes, Notifications
      setDoc(doc(db, 'reviews', REVIEW_1.id), REVIEW_1),
      setDoc(doc(db, 'disputes', DISPUTE_1.id), DISPUTE_1),
      setDoc(doc(db, 'notifications', NOTIF_1.id), NOTIF_1),

      // Security & operational collections
      setDoc(doc(db, 'auditLogs', AUDIT_LOG_1.id), AUDIT_LOG_1),
      setDoc(doc(db, 'fcmTokens', FCM_TOKEN_CLIENT_1.id), FCM_TOKEN_CLIENT_1),
      setDoc(doc(db, 'logs', LOG_1.id), LOG_1),
      setDoc(doc(db, 'passwordResets', PASSWORD_RESET_1.id), PASSWORD_RESET_1),
    ]);
  });
}
