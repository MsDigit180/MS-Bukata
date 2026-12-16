import { createUserWithEmailAndPassword, signInAnonymously, signOut as firebaseSignOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_SUPPORT_PHONE,
  UNSET_PHONE_PLACEHOLDER,
  auth,
  db,
  formatNigerPhoneDisplay,
  isRealNigerPhone,
  normalizeNigerPhone,
  phoneToSyntheticEmail,
  secondaryPartnerAuth,
} from './firebaseClient';
import { PasswordResetRecord, UserRole } from '../types/models';

const BOOTSTRAP_ADMIN_EMAIL = 'mslawali85@gmail.com';
const RELAY_URL_STORAGE_KEY = 'msbukata_email_relay_url';
const GAS_EXEC_URL_PATTERN = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/;
const TEMP_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000;

export function getRelayConfig(): { relayUrl: string } {
  const storedUrl =
    typeof window !== 'undefined'
      ? (window.localStorage.getItem(RELAY_URL_STORAGE_KEY) || '').trim()
      : '';

  const envUrl = (import.meta.env.VITE_EMAIL_RELAY_URL as string | undefined)?.trim() || '';

  const relayUrl =
    (storedUrl && GAS_EXEC_URL_PATTERN.test(storedUrl) ? storedUrl : '') ||
    envUrl;

  if (!relayUrl) {
    throw new Error(
      'Configuration du relais e-mail manquante (variable VITE_EMAIL_RELAY_URL non définie).'
    );
  }
  return { relayUrl };
}

export function saveRelayUrlOverride(url: string): string {
  const cleanUrl = (url || '').trim();
  if (!GAS_EXEC_URL_PATTERN.test(cleanUrl)) {
    throw new Error(
      'URL invalide. Elle doit commencer par https://script.google.com/macros/s/ et se terminer par /exec.'
    );
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(RELAY_URL_STORAGE_KEY, cleanUrl);
  }
  return cleanUrl;
}

export function resetRelayUrlOverride(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(RELAY_URL_STORAGE_KEY);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateTempPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `Buka-${suffix}`;
}

function maskEmailForDisplay(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

function getSafeAppBaseUrl(appBaseUrl?: string): string {
  const rawAppUrl = (appBaseUrl || '').trim();
  if (/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(rawAppUrl)) {
    return rawAppUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'https://swift-chord-3smzh.web.app';
}

function buildTempPasswordEmailPayload(params: {
  recipientName: string;
  loginIdentifier: string;
  tempPassword: string;
  loginUrl: string;
}): { subject: string; text: string; html: string } {
  const subject = 'MS-Bukata — Votre mot de passe temporaire de connexion';
  const text = [
    `Bonjour ${params.recipientName},`,
    '',
    'Voici votre mot de passe temporaire pour accéder à votre compte MS-Bukata :',
    '',
    `Identifiant de connexion : ${params.loginIdentifier}`,
    `Mot de passe temporaire : ${params.tempPassword}`,
    `Lien de connexion : ${params.loginUrl}`,
    '',
    'Important : dès votre connexion avec ce mot de passe temporaire, vous devrez immédiatement définir votre nouveau mot de passe personnel.',
    '',
    "L'équipe MS-Bukata — Niamey",
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b;">
      <h2 style="margin:0 0 12px;color:#0c74c9;">MS-Bukata — Mot de passe temporaire</h2>
      <p style="font-size:14px;line-height:1.6;">Bonjour <strong>${escapeHtml(params.recipientName)}</strong>,</p>
      <p style="font-size:14px;line-height:1.6;">Voici votre mot de passe temporaire pour accéder à votre compte MS-Bukata :</p>
      <div style="background:#f2f6fa;border-radius:10px;padding:16px;margin:16px 0;font-size:14px;">
        <p style="margin:0 0 8px;"><strong>Identifiant de connexion :</strong> <code>${escapeHtml(params.loginIdentifier)}</code></p>
        <p style="margin:0 0 8px;"><strong>Mot de passe temporaire :</strong> <code style="font-size:16px;font-weight:bold;color:#0c74c9;">${escapeHtml(params.tempPassword)}</code></p>
        <p style="margin:0;"><strong>Lien de connexion :</strong> <a href="${escapeHtml(params.loginUrl)}">${escapeHtml(params.loginUrl)}</a></p>
      </div>
      <p style="font-size:13px;line-height:1.6;color:#475569;"><em>Important : dès votre connexion avec ce mot de passe temporaire, vous devrez immédiatement définir votre nouveau mot de passe personnel.</em></p>
    </div>
  `;

  return { subject, text, html };
}

function collectLookupKeysForUser(params: {
  phone?: string;
  syntheticEmail?: string;
  recoveryEmail?: string;
  role?: UserRole;
  extraIdentifiers?: string[];
}): string[] {
  const keys = new Set<string>();
  const effectiveRole = params.role || 'client';
  if (isRealNigerPhone(params.phone, effectiveRole, params.syntheticEmail)) {
    const normPhone = normalizeNigerPhone(params.phone || '');
    if (normPhone && normPhone.length >= 8 && normPhone.length <= 20) {
      keys.add(normPhone);
    }
  } else if (effectiveRole === 'admin' && params.phone) {
    const normPhone = normalizeNigerPhone(params.phone);
    if (normPhone && normPhone.length >= 8 && normPhone.length <= 20) {
      keys.add(normPhone);
    }
  }
  const cleanRecovery = (params.recoveryEmail || '').trim().toLowerCase();
  if (cleanRecovery && isValidEmail(cleanRecovery) && !cleanRecovery.endsWith('@bukata.app')) {
    keys.add(cleanRecovery);
  }
  const cleanSynthetic = (params.syntheticEmail || '').trim().toLowerCase();
  if (cleanSynthetic && isValidEmail(cleanSynthetic)) {
    keys.add(cleanSynthetic);
  }
  if (Array.isArray(params.extraIdentifiers)) {
    for (const rawExtra of params.extraIdentifiers) {
      const extra = (rawExtra || '').trim();
      if (!extra) continue;
      if (extra.includes('@')) {
        const lower = extra.toLowerCase();
        if (isValidEmail(lower)) {
          keys.add(lower);
        }
      } else {
        const norm = normalizeNigerPhone(extra);
        if (
          norm.length >= 8 &&
          norm.length <= 20 &&
          (effectiveRole === 'admin' || isRealNigerPhone(norm, effectiveRole, cleanSynthetic))
        ) {
          keys.add(norm);
          keys.add(phoneToSyntheticEmail(norm).toLowerCase());
        }
      }
    }
  }
  return Array.from(keys);
}

function resolveIdentifierLookupKeys(phoneOrEmail: string): {
  primaryKey: string;
  fallbackKeys: string[];
  isEmailInput: boolean;
} {
  const raw = (phoneOrEmail || '').trim();
  const isEmailInput = raw.includes('@');
  if (isEmailInput) {
    const cleanEmail = raw.toLowerCase();
    const fallbacks: string[] = [];
    if (cleanEmail.endsWith('@bukata.app')) {
      const localPart = cleanEmail.split('@')[0] || '';
      const normPhone = normalizeNigerPhone(localPart);
      if (normPhone.length >= 8) {
        fallbacks.push(normPhone);
      }
    }
    return { primaryKey: cleanEmail, fallbackKeys: fallbacks, isEmailInput: true };
  }
  const normPhone = normalizeNigerPhone(raw);
  const syntheticEmail = phoneToSyntheticEmail(normPhone).toLowerCase();
  return {
    primaryKey: normPhone,
    fallbackKeys: [syntheticEmail],
    isEmailInput: false,
  };
}

/**
 * Synchronise les entrées de recherche `passwordResets/{sha256(identifiant)}` pour un utilisateur connecté
 * ou modifié par un administrateur.
 */
export async function syncPasswordResetDirectoryForUser(params: {
  uid: string;
  phone: string;
  syntheticEmail: string;
  recoveryEmail?: string;
  fullName: string;
  role: UserRole;
  tempPasswordHash?: string | null;
  tempPasswordExpiresAt?: string | null;
  mustChangePassword?: boolean;
  clearTempPassword?: boolean;
  extraIdentifiers?: string[];
}): Promise<void> {
  const cleanUid = (params.uid || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) return;

  const hasRealPhone = isRealNigerPhone(params.phone, params.role, params.syntheticEmail);
  const normPhone = hasRealPhone
    ? normalizeNigerPhone(params.phone).slice(0, 20)
    : params.role === 'admin'
    ? ADMIN_SUPPORT_PHONE
    : UNSET_PHONE_PLACEHOLDER;
  const syntheticEmail = (params.syntheticEmail || phoneToSyntheticEmail(normPhone))
    .trim()
    .toLowerCase()
    .slice(0, 120);
  const rawRecovery = (params.recoveryEmail || '').trim().toLowerCase();
  const deliverableEmail =
    rawRecovery && isValidEmail(rawRecovery) && !rawRecovery.endsWith('@bukata.app')
      ? rawRecovery.slice(0, 120)
      : !syntheticEmail.endsWith('@bukata.app') && isValidEmail(syntheticEmail)
      ? syntheticEmail
      : undefined;
  const safeName = (params.fullName || 'Utilisateur MS-Bukata').trim().slice(0, 100) || 'Utilisateur MS-Bukata';

  const keys = collectLookupKeysForUser({
    phone: normPhone,
    syntheticEmail,
    recoveryEmail: deliverableEmail,
    role: params.role,
    extraIdentifiers: params.extraIdentifiers,
  });
  if (keys.length === 0) return;

  const now = new Date().toISOString();

  await Promise.all(
    keys.map(async (key) => {
      const resetId = await sha256Hex(key);
      const ref = doc(db, 'passwordResets', resetId);
      try {
        const existingSnap = await getDocFromServer(ref).catch(() => getDoc(ref));
        if (existingSnap.exists()) {
          const existingData = existingSnap.data() as PasswordResetRecord;
          if (existingData.uid !== cleanUid && auth.currentUser?.uid === cleanUid) {
            return;
          }

          if (params.clearTempPassword) {
            await updateDoc(ref, {
              mustChangePassword: false,
              tempPasswordHash: deleteField(),
              tempPasswordExpiresAt: deleteField(),
              updatedAt: now,
            });
          } else if (
            params.tempPasswordHash &&
            params.tempPasswordExpiresAt &&
            params.mustChangePassword === true
          ) {
            await updateDoc(ref, {
              phone: normPhone,
              syntheticEmail,
              ...(deliverableEmail ? { recoveryEmail: deliverableEmail } : {}),
              fullName: safeName,
              mustChangePassword: true,
              tempPasswordHash: params.tempPasswordHash,
              tempPasswordExpiresAt: params.tempPasswordExpiresAt,
              updatedAt: now,
            });
          } else {
            await updateDoc(ref, {
              phone: normPhone,
              syntheticEmail,
              ...(deliverableEmail ? { recoveryEmail: deliverableEmail } : {}),
              fullName: safeName,
              updatedAt: now,
            });
          }
        } else if (!params.clearTempPassword) {
          const nextRecord: PasswordResetRecord = {
            id: resetId,
            uid: cleanUid,
            phone: normPhone,
            syntheticEmail,
            ...(deliverableEmail ? { recoveryEmail: deliverableEmail } : {}),
            fullName: safeName,
            role: params.role,
            mustChangePassword: Boolean(params.mustChangePassword),
            ...(params.tempPasswordHash ? { tempPasswordHash: params.tempPasswordHash } : {}),
            ...(params.tempPasswordExpiresAt
              ? { tempPasswordExpiresAt: params.tempPasswordExpiresAt }
              : {}),
            createdAt: now,
            updatedAt: now,
          };
          await setDoc(ref, nextRecord);
        }
      } catch (err) {
        console.warn('Synchronisation passwordResets ignorée :', err);
      }
    })
  );
}

export async function clearPasswordResetDirectoryForUser(params: {
  uid: string;
  phone: string;
  syntheticEmail: string;
  recoveryEmail?: string;
  fullName: string;
  role: UserRole;
  extraIdentifiers?: string[];
}): Promise<void> {
  await syncPasswordResetDirectoryForUser({
    ...params,
    clearTempPassword: true,
    mustChangePassword: false,
  });
}

export async function deletePasswordResetDirectoryForUser(params: {
  uid: string;
  phone?: string;
  syntheticEmail?: string;
  recoveryEmail?: string;
}): Promise<void> {
  const cleanUid = (params.uid || '').trim();
  if (!cleanUid) return;

  const docIdsToDelete = new Set<string>();

  try {
    const snap = await getDocs(
      query(collection(db, 'passwordResets'), where('uid', '==', cleanUid))
    );
    snap.docs.forEach((d) => docIdsToDelete.add(d.id));
  } catch {
    // Fallback sur les clés hashées ci-dessous si la requête list échoue
  }

  const normPhone = isRealNigerPhone(params.phone, 'client', params.syntheticEmail)
    ? normalizeNigerPhone(params.phone || '')
    : '';
  const syntheticEmail = params.syntheticEmail
    ? params.syntheticEmail.trim().toLowerCase()
    : normPhone
    ? phoneToSyntheticEmail(normPhone)
    : '';
  const keys = collectLookupKeysForUser({
    phone: normPhone,
    syntheticEmail,
    recoveryEmail: params.recoveryEmail,
  });

  await Promise.all(
    keys.map(async (key) => {
      try {
        const resetId = await sha256Hex(key);
        if (docIdsToDelete.has(resetId)) return;
        const ref = doc(db, 'passwordResets', resetId);
        const snap = await getDoc(ref);
        if (snap.exists() && (snap.data() as PasswordResetRecord).uid === cleanUid) {
          docIdsToDelete.add(resetId);
        }
      } catch {
        // Ignorer
      }
    })
  );

  await Promise.all(
    Array.from(docIdsToDelete).map((id) =>
      deleteDoc(doc(db, 'passwordResets', id)).catch(() => {})
    )
  );
}

export interface TempPasswordLookupResult {
  matched: boolean;
  expired?: boolean;
  hasActiveTempReset: boolean;
  record?: PasswordResetRecord;
}

/**
 * Vérifie dans Firestore (`passwordResets/{sha256(identifiant)}`) si un mot de passe temporaire
 * actif existe et correspond au mot de passe saisi sur `/connexion`.
 */
export async function verifyTempPasswordInFirestore(
  phoneOrEmail: string,
  candidatePassword: string,
  expectedUid?: string
): Promise<TempPasswordLookupResult> {
  const rawIdentifier = (phoneOrEmail || '').trim();
  const cleanPass = (candidatePassword || '').trim();
  if (!rawIdentifier) {
    return { matched: false, hasActiveTempReset: false };
  }

  const { primaryKey, fallbackKeys, isEmailInput } = resolveIdentifierLookupKeys(rawIdentifier);
  if (!primaryKey || (!isEmailInput && primaryKey.length < 8)) {
    return { matched: false, hasActiveTempReset: false };
  }

  const candidateKeys = [primaryKey, ...fallbackKeys];
  let record: PasswordResetRecord | null = null;

  for (const key of candidateKeys) {
    try {
      const resetId = await sha256Hex(key);
      const ref = doc(db, 'passwordResets', resetId);
      const snap = await getDocFromServer(ref).catch(() => getDoc(ref));
      if (snap.exists()) {
        const candidate = snap.data() as PasswordResetRecord;
        if (expectedUid && candidate.uid !== expectedUid) {
          continue;
        }
        record = candidate;
        break;
      }
    } catch {
      // ignore missing/blocked lookup
    }
  }

  if (!record || record.mustChangePassword !== true || !record.tempPasswordHash) {
    return { matched: false, hasActiveTempReset: false, record: record || undefined };
  }

  const expiresMs = record.tempPasswordExpiresAt
    ? new Date(record.tempPasswordExpiresAt).getTime()
    : 0;
  if (!expiresMs || Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    return { matched: false, expired: true, hasActiveTempReset: false, record };
  }

  if (!cleanPass) {
    return { matched: false, hasActiveTempReset: true, record };
  }

  const candidateHash = await sha256Hex(cleanPass);
  return {
    matched: candidateHash === record.tempPasswordHash,
    expired: false,
    hasActiveTempReset: true,
    record,
  };
}

/**
 * Vérifie si un utilisateur possède un mot de passe temporaire actif dans `passwordResets`
 * (utile après une connexion classique Firebase Auth pour imposer le changement de mot de passe).
 */
export async function checkActivePasswordResetFlag(
  phoneOrEmail: string,
  expectedUid?: string
): Promise<boolean> {
  const res = await verifyTempPasswordInFirestore(phoneOrEmail, '', expectedUid);
  return res.hasActiveTempReset;
}

export async function checkActivePasswordResetForUser(params: {
  uid: string;
  phone?: string;
  syntheticEmail?: string;
  recoveryEmail?: string;
  role?: UserRole;
  extraIdentifiers?: string[];
}): Promise<boolean> {
  const keys = collectLookupKeysForUser({
    phone: params.phone,
    syntheticEmail: params.syntheticEmail,
    recoveryEmail: params.recoveryEmail,
    role: params.role,
    extraIdentifiers: params.extraIdentifiers,
  });
  for (const key of keys) {
    try {
      const resetId = await sha256Hex(key);
      const ref = doc(db, 'passwordResets', resetId);
      const snap = await getDocFromServer(ref).catch(() => getDoc(ref));
      if (!snap.exists()) continue;
      const record = snap.data() as PasswordResetRecord;
      if (record.uid !== params.uid) continue;
      if (record.mustChangePassword !== true || !record.tempPasswordHash) continue;
      const expiresMs = record.tempPasswordExpiresAt
        ? new Date(record.tempPasswordExpiresAt).getTime()
        : 0;
      if (expiresMs && !Number.isNaN(expiresMs) && expiresMs > Date.now()) {
        return true;
      }
    } catch {
      // ignore missing/blocked lookup
    }
  }
  return false;
}

async function assertAuthorizedAdmin(): Promise<{ uid: string; adminName: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentification requise pour exécuter cette action.');
  }

  const email = (user.email || '').toLowerCase();
  if (email === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified === true) {
    return {
      uid: user.uid,
      adminName: user.displayName?.trim() || 'Administrateur MS-Bukata',
    };
  }

  const adminSnap = await getDoc(doc(db, 'admins', user.uid));
  if (!adminSnap.exists()) {
    throw new Error('Accès refusé : cette action est réservée aux administrateurs.');
  }

  const adminData = adminSnap.data() as { fullName?: string } | undefined;
  return {
    uid: user.uid,
    adminName: adminData?.fullName || user.email || 'Administrateur MS-Bukata',
  };
}

export interface SendTransactionalEmailInput {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

export interface SendTransactionalEmailResult {
  success: true;
  messageId: string;
  to: string;
}

const GAS_DEPLOYMENT_HELP_MSG = {
  routeNotFound:
    'Route /api/email-relay introuvable (HTTP 404). Vérifiez que la fonction serverless api/email-relay.ts est bien déployée sur Vercel et que vercel.json exclut /api/ des réécritures.',
  accessDenied:
    'Le relais Google Apps Script a refusé l’accès (HTTP 401/403). Dans Google Apps Script : Déployer > Gérer les déploiements > Modifier, sélectionnez « Exécuter en tant que : Moi » et « Qui a accès : Tout le monde » (Anyone), puis redéployez et mettez à jour VITE_EMAIL_RELAY_URL.',
  otherError:
    'Erreur lors de l’envoi via le relais e-mail (/api/email-relay). Vérifiez la variable serveur VITE_EMAIL_RELAY_URL et l’état du déploiement Apps Script.',
} as const;

async function tryProxyRelayFallback(params: {
  idToken: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<SendTransactionalEmailResult> {
  let proxyRes: globalThis.Response;
  try {
    proxyRes = await fetch('/api/email-relay', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: params.to,
        subject: params.subject,
        type: 'transactional',
        idToken: params.idToken,
        ...(params.html ? { html: params.html } : {}),
        ...(params.text ? { text: params.text } : {}),
      }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Erreur réseau lors de l’appel à /api/email-relay (${msg}). ${GAS_DEPLOYMENT_HELP_MSG.otherError}`
    );
  }

  const rawProxy = await proxyRes.text().catch(() => '');
  const trimmed = rawProxy.trim();

  if (trimmed && !trimmed.startsWith('<')) {
    let parsed: {
      success?: boolean;
      messageId?: string;
      error?: string;
      message?: string;
      code?: string;
    } | null = null;
    try {
      parsed = JSON.parse(trimmed) as {
        success?: boolean;
        messageId?: string;
        error?: string;
        message?: string;
        code?: string;
      };
    } catch {
      parsed = null;
    }

    if (parsed) {
      if (!proxyRes.ok || parsed.success !== true) {
        const serverError = (parsed.error || parsed.message || '').trim();
        if (serverError) {
          throw new Error(serverError);
        }
        if (proxyRes.status === 404) {
          throw new Error(GAS_DEPLOYMENT_HELP_MSG.routeNotFound);
        }
        if (
          parsed.code === 'GAS_ACCESS_DENIED' ||
          proxyRes.status === 401 ||
          proxyRes.status === 403
        ) {
          throw new Error(GAS_DEPLOYMENT_HELP_MSG.accessDenied);
        }
        throw new Error(
          `Erreur serveur HTTP ${proxyRes.status} — ${GAS_DEPLOYMENT_HELP_MSG.otherError}`
        );
      }

      return {
        success: true,
        messageId: parsed.messageId || `gas-${Date.now()}`,
        to: params.to,
      };
    }
  }

  if (proxyRes.status === 404) {
    throw new Error(GAS_DEPLOYMENT_HELP_MSG.routeNotFound);
  }
  if (proxyRes.status === 401 || proxyRes.status === 403) {
    throw new Error(GAS_DEPLOYMENT_HELP_MSG.accessDenied);
  }
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error(
      `Réponse HTML ou vide reçue de /api/email-relay (HTTP ${proxyRes.status}). ${GAS_DEPLOYMENT_HELP_MSG.otherError}`
    );
  }

  throw new Error(
    `Réponse invalide du serveur /api/email-relay (HTTP ${proxyRes.status}) : ${trimmed.slice(0, 180)}`
  );
}

async function postToBrevoRelay(data: {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}): Promise<SendTransactionalEmailResult> {
  const to = (data.to || '').trim().toLowerCase();
  const subject = (data.subject || '').trim();
  const html = (data.html || '').trim();
  const text = (data.text || '').trim();

  if (!to || !isValidEmail(to)) {
    throw new Error('Le champ "to" doit contenir une adresse e-mail valide.');
  }
  if (to.endsWith('@bukata.app')) {
    throw new Error('L’adresse technique @bukata.app ne dispose pas de boîte mail.');
  }
  if (!subject || subject.length > 200) {
    throw new Error('Le champ "subject" est requis et doit contenir au maximum 200 caractères.');
  }
  if (!html && !text) {
    throw new Error('Le contenu de l’e-mail est requis ("html" ou "text").');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Aucune connexion internet détectée sur votre appareil. Vérifiez votre réseau.');
  }

  let currentUser = auth.currentUser;
  if (!currentUser) {
    try {
      const cred = await signInAnonymously(auth);
      currentUser = cred.user;
    } catch (authErr: unknown) {
      const code =
        typeof authErr === 'object' && authErr !== null && 'code' in authErr
          ? String((authErr as { code?: unknown }).code || '')
          : '';
      const message = authErr instanceof Error ? authErr.message : String(authErr || '');
      if (
        code === 'auth/admin-restricted-operation' ||
        code === 'auth/operation-not-allowed' ||
        message.includes('ADMIN_ONLY_OPERATION') ||
        message.includes('OPERATION_NOT_ALLOWED')
      ) {
        throw new Error(
          'La connexion anonyme est désactivée dans Firebase. Activez-la dans Firebase Console → Authentication → Sign-in method → Anonyme.'
        );
      }
      throw new Error(
        `Échec de la connexion anonyme Firebase (${code || message || 'erreur inconnue'}).`
      );
    }
  }
  const idToken = currentUser ? await currentUser.getIdToken() : '';
  if (!idToken) {
    throw new Error('Authentification requise pour envoyer un e-mail via le relais.');
  }

  return tryProxyRelayFallback({
    idToken,
    to,
    subject,
    html,
    text,
  });
}

/**
 * Envoi générique d'e-mail transactionnel via le relais Google Apps Script + Brevo
 * (100% compatible plan gratuit Firebase Spark).
 */
export async function sendTransactionalEmail(
  data: SendTransactionalEmailInput
): Promise<SendTransactionalEmailResult> {
  await assertAuthorizedAdmin();
  return postToBrevoRelay(data);
}

/**
 * Demande de réinitialisation de mot de passe depuis /connexion :
 * - Recherche le compte existant via `passwordResets/{sha256(identifiant)}`
 * - Génère un mot de passe temporaire `Buka-XXXXXXXX` (8 caractères alphanumériques)
 * - Stocke son hash SHA-256 (`tempPasswordHash`), expiration +24h (`tempPasswordExpiresAt`) et `mustChangePassword: true`
 * - Envoie directement le mot de passe temporaire à l'e-mail de l'utilisateur via le relais Brevo
 */
export async function requestPasswordResetViaRelay(
  phoneOrEmail: string,
  appBaseUrl?: string
): Promise<string> {
  const rawInput = (phoneOrEmail || '').trim();
  if (!rawInput) {
    throw new Error('Veuillez saisir votre numéro de téléphone (+227) ou votre adresse e-mail.');
  }

  const { primaryKey, fallbackKeys, isEmailInput } = resolveIdentifierLookupKeys(rawInput);

  if (isEmailInput) {
    if (!isValidEmail(primaryKey)) {
      throw new Error('Veuillez saisir une adresse e-mail valide (ex: nom@gmail.com).');
    }
    if (primaryKey.endsWith('@bukata.app') && fallbackKeys.length === 0) {
      throw new Error(
        'L’identifiant technique @bukata.app ne dispose pas de boîte mail. Saisissez votre numéro (+227) ou votre véritable adresse e-mail.'
      );
    }
  } else if (primaryKey.length < 8) {
    throw new Error('Veuillez saisir un numéro nigérien valide à 8 chiffres (ex: 96 11 22 33) ou votre e-mail.');
  }

  const candidateKeys = [primaryKey, ...fallbackKeys];
  let record: PasswordResetRecord | null = null;
  let primaryResetId = '';

  for (const key of candidateKeys) {
    const resetId = await sha256Hex(key);
    const snap = await getDoc(doc(db, 'passwordResets', resetId));
    if (snap.exists()) {
      record = snap.data() as PasswordResetRecord;
      primaryResetId = resetId;
      break;
    }
  }

  if (!record || !primaryResetId) {
    throw new Error(
      'Aucun compte MS-Bukata trouvé avec un e-mail de récupération pour cet identifiant. Vérifiez votre numéro/e-mail ou contactez l’administration.'
    );
  }

  const targetEmail = (
    record.recoveryEmail ||
    (!record.syntheticEmail.toLowerCase().endsWith('@bukata.app') ? record.syntheticEmail : '')
  )
    .trim()
    .toLowerCase();

  if (!targetEmail || !isValidEmail(targetEmail) || targetEmail.endsWith('@bukata.app')) {
    throw new Error(
      'Ce compte ne possède pas encore d’adresse e-mail de récupération enregistrée. Contactez l’administration MS-Bukata.'
    );
  }

  const tempPassword = generateTempPassword();
  const tempPasswordHash = await sha256Hex(tempPassword);
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + TEMP_PASSWORD_TTL_MS).toISOString();

  // Mettre à jour le document de lookup principal + tous les alias du même utilisateur
  const siblingKeys = collectLookupKeysForUser({
    phone: record.phone,
    syntheticEmail: record.syntheticEmail,
    recoveryEmail: record.recoveryEmail,
  });
  const resetIdsToUpdate = new Set<string>([primaryResetId]);
  for (const key of siblingKeys) {
    resetIdsToUpdate.add(await sha256Hex(key));
  }

  await updateDoc(doc(db, 'passwordResets', primaryResetId), {
    tempPasswordHash,
    tempPasswordExpiresAt: expiresAt,
    mustChangePassword: true,
    updatedAt: now,
  });

  await Promise.all(
    Array.from(resetIdsToUpdate)
      .filter((id) => id !== primaryResetId)
      .map(async (id) => {
        try {
          const ref = doc(db, 'passwordResets', id);
          const snap = await getDoc(ref);
          if (snap.exists() && (snap.data() as PasswordResetRecord).uid === record?.uid) {
            await updateDoc(ref, {
              tempPasswordHash,
              tempPasswordExpiresAt: expiresAt,
              mustChangePassword: true,
              updatedAt: now,
            });
          }
        } catch {
          // ignore secondary alias update errors
        }
      })
  );

  const safeAppBaseUrl = getSafeAppBaseUrl(appBaseUrl);
  const loginUrl = `${safeAppBaseUrl}/connexion`;
  const loginIdentifier = record.syntheticEmail.toLowerCase().endsWith('@bukata.app')
    ? formatNigerPhoneDisplay(record.phone)
    : record.syntheticEmail;

  const { subject, text, html } = buildTempPasswordEmailPayload({
    recipientName: record.fullName || 'Utilisateur MS-Bukata',
    loginIdentifier,
    tempPassword,
    loginUrl,
  });

  await postToBrevoRelay({
    to: targetEmail,
    subject,
    text,
    html,
  });

  return isEmailInput && primaryKey === targetEmail ? targetEmail : maskEmailForDisplay(targetEmail);
}

export interface IssueTempPasswordInput {
  targetUid: string;
  targetRole: 'client' | 'partner';
  targetName: string;
  targetPhone: string;
  recoveryEmail: string;
  appBaseUrl?: string;
}

export interface IssueTempPasswordResult {
  tempPassword: string;
  loginIdentifier: string;
  emailSentTo: string;
  emailDispatched: boolean;
  emailNote: string;
  mailtoUrl: string;
  whatsappUrl: string;
  messageId?: string;
}

/**
 * Génère un mot de passe temporaire aléatoire (`Buka-XXXXXXXX`), enregistre son hash SHA-256
 * (`tempPasswordHash`, expiration +24h `tempPasswordExpiresAt`, `mustChangePassword: true`) dans Firestore,
 * envoie l'e-mail directement à l'utilisateur via Google Apps Script + Brevo et journalise l'action.
 */
export async function issueTempPasswordAndSendEmail(
  data: IssueTempPasswordInput
): Promise<IssueTempPasswordResult> {
  const admin = await assertAuthorizedAdmin();

  const targetUid = (data.targetUid || '').trim();
  const targetRole: 'client' | 'partner' = data.targetRole === 'partner' ? 'partner' : 'client';
  const targetNameRaw = (data.targetName || '').trim();
  const targetPhoneRaw = (data.targetPhone || '').trim();
  const recoveryEmailRaw = (data.recoveryEmail || '').trim().toLowerCase();

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
    throw new Error('Identifiant utilisateur cible invalide.');
  }
  if (!recoveryEmailRaw || !isValidEmail(recoveryEmailRaw)) {
    throw new Error('Adresse e-mail de destination invalide.');
  }
  if (recoveryEmailRaw.endsWith('@bukata.app')) {
    throw new Error('L’adresse technique @bukata.app ne dispose pas de boîte mail.');
  }

  const safeAppBaseUrl = getSafeAppBaseUrl(data.appBaseUrl);
  const loginUrl = `${safeAppBaseUrl}/connexion`;

  const rawPhoneCandidate =
    targetPhoneRaw && targetPhoneRaw !== UNSET_PHONE_PLACEHOLDER
      ? normalizeNigerPhone(targetPhoneRaw).slice(0, 20)
      : '';
  const normPhone =
    rawPhoneCandidate && rawPhoneCandidate.length >= 8
      ? rawPhoneCandidate
      : UNSET_PHONE_PLACEHOLDER;
  const safeName = (targetNameRaw || 'Utilisateur MS-Bukata').slice(0, 100);
  const defaultSyntheticEmail = (
    isRealNigerPhone(normPhone, targetRole)
      ? phoneToSyntheticEmail(normPhone)
      : recoveryEmailRaw
  ).slice(0, 120);
  const tempPassword = generateTempPassword();
  const tempPasswordHash = await sha256Hex(tempPassword);
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + TEMP_PASSWORD_TTL_MS).toISOString();

  const userRef = doc(db, 'users', targetUid);
  const userSnap = await getDoc(userRef);
  const existingData = userSnap.exists()
    ? (userSnap.data() as { syntheticEmail?: string; role?: UserRole })
    : undefined;
  const authEmail = (existingData?.syntheticEmail || defaultSyntheticEmail).slice(0, 120);
  const resolvedRole: UserRole = existingData?.role || targetRole;

  // Provisionner le compte Auth secondaire uniquement s'il n'existe pas encore (sans bloquer si déjà existant)
  try {
    await createUserWithEmailAndPassword(secondaryPartnerAuth, authEmail, tempPassword);
    await firebaseSignOut(secondaryPartnerAuth).catch(() => {});
  } catch {
    // Sur le plan Spark sans SDK Admin, si le compte Auth existe déjà,
    // la vérification par hash SHA-256 Firestore prend le relais sur /connexion.
  }

  const loginIdentifier = authEmail.toLowerCase().endsWith('@bukata.app')
    ? formatNigerPhoneDisplay(normPhone)
    : authEmail;

  const { subject: emailSubject, text: plainTextBody, html: htmlBody } =
    buildTempPasswordEmailPayload({
      recipientName: safeName,
      loginIdentifier,
      tempPassword,
      loginUrl,
    });

  const emailRes = await sendTransactionalEmail({
    to: recoveryEmailRaw,
    subject: emailSubject,
    text: plainTextBody,
    html: htmlBody,
  });

  if (userSnap.exists()) {
    await updateDoc(userRef, {
      recoveryEmail: recoveryEmailRaw,
      mustChangePassword: true,
      tempPasswordHash,
      tempPasswordExpiresAt: expiresAt,
    });
  } else {
    await setDoc(userRef, {
      uid: targetUid,
      phone: normPhone,
      syntheticEmail: authEmail,
      recoveryEmail: recoveryEmailRaw,
      fullName: safeName,
      role: resolvedRole,
      mustChangePassword: true,
      tempPasswordHash,
      tempPasswordExpiresAt: expiresAt,
      createdAt: now,
    });
  }

  await syncPasswordResetDirectoryForUser({
    uid: targetUid,
    phone: normPhone,
    syntheticEmail: authEmail,
    recoveryEmail: recoveryEmailRaw,
    fullName: safeName,
    role: resolvedRole,
    tempPasswordHash,
    tempPasswordExpiresAt: expiresAt,
    mustChangePassword: true,
  });

  const notifId = `notif-tmp-${Date.now()}-${randomHex(3)}`;
  await setDoc(doc(db, 'notifications', notifId), {
    id: notifId,
    recipientId: targetUid,
    senderId: admin.uid,
    title: 'Mot de passe temporaire généré',
    message: `Un mot de passe temporaire valable 24h a été envoyé à ${recoveryEmailRaw}. Un changement de mot de passe sera exigé dès votre connexion.`.slice(
      0,
      500
    ),
    whatsappPhone: normPhone,
    read: false,
    createdAt: now,
  });

  const auditId = `aud-${Date.now()}-${randomHex(2)}`;
  await setDoc(doc(db, 'auditLogs', auditId), {
    id: auditId,
    action: 'ISSUE_TEMP_PASSWORD',
    actorUid: admin.uid,
    actorName: admin.adminName.slice(0, 100),
    targetCollection: 'users',
    targetId: targetUid,
    details: `Mot de passe temporaire (24h) généré et envoyé par e-mail Brevo à ${recoveryEmailRaw} pour "${safeName}".`.slice(
      0,
      500
    ),
    createdAt: now,
  });

  const logId = `log-${Date.now()}-${randomHex(2)}`;
  await setDoc(doc(db, 'logs', logId), {
    id: logId,
    action: 'GENERATION_MOT_DE_PASSE_TEMPORAIRE',
    actorUid: admin.uid,
    actorName: admin.adminName.slice(0, 100),
    actorRole: 'admin',
    targetCollection: 'users',
    targetId: targetUid,
    details: `Accès temporaire (24h) envoyé via relais Brevo pour "${safeName}" (${recoveryEmailRaw}).`.slice(
      0,
      500
    ),
    metadata: { targetRole, emailSentTo: recoveryEmailRaw, messageId: emailRes.messageId },
    createdAt: now,
  });

  const whatsappText = [
    `Bonjour ${safeName},`,
    `[Accès temporaire MS-Bukata] Voici vos identifiants provisoires (valables 24h) :`,
    `Identifiant : ${loginIdentifier}`,
    `Mot de passe temporaire : ${tempPassword}`,
    `Connectez-vous sur ${loginUrl} puis définissez immédiatement votre nouveau mot de passe personnel.`,
  ].join('\n');

  const mailtoUrl = `mailto:${encodeURIComponent(recoveryEmailRaw)}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(plainTextBody)}`;
  const whatsappUrl = `https://wa.me/${normPhone}?text=${encodeURIComponent(whatsappText)}`;

  return {
    tempPassword,
    loginIdentifier,
    emailSentTo: recoveryEmailRaw,
    emailDispatched: true,
    emailNote: `E-mail envoyé automatiquement via Google Apps Script + Brevo à ${recoveryEmailRaw} (valable 24h).`,
    mailtoUrl,
    whatsappUrl,
    messageId: emailRes.messageId,
  };
}
