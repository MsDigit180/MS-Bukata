import {
  MessagePayload,
  Messaging,
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from 'firebase/messaging';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  primaryApp,
} from './firebaseClient';
import { FcmTokenRecord, UserProfile } from '../types/models';

const DEVICE_KEY_STORAGE = 'msbukata_fcm_device_key';
const PUSH_PREF_PREFIX = 'msbukata_push_pref_';
const TOKEN_DOC_ID_PREFIX = 'msbukata_fcm_doc_id_';

export type PushActivationMode = 'fcm' | 'browser_realtime' | 'disabled' | 'denied' | 'unsupported';

export interface PushStatusSummary {
  supportedNotifications: boolean;
  supportedServiceWorker: boolean;
  supportedFcm: boolean;
  hasVapidKey: boolean;
  permission: NotificationPermission | 'unsupported';
  enabledByUser: boolean;
  activeToken: string | null;
  mode: PushActivationMode;
}

export interface ForegroundPushEvent {
  title: string;
  body: string;
  requestId?: string;
  url?: string;
  raw?: MessagePayload;
}

let cachedMessaging: Messaging | null = null;
let cachedSwRegistration: ServiceWorkerRegistration | null = null;

function getVapidKey(): string {
  const raw = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_FIREBASE_VAPID_KEY;
  return typeof raw === 'string' ? raw.trim() : '';
}

function getOrCreateDeviceKey(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY_STORAGE);
    if (existing && /^[a-zA-Z0-9_-]{6,32}$/.test(existing)) {
      return existing;
    }
    const generated = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_KEY_STORAGE, generated);
    return generated;
  } catch {
    return `web_${Date.now().toString(36)}`;
  }
}

function buildTokenDocId(uid: string): string {
  const deviceKey = getOrCreateDeviceKey();
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return `${safeUid}_${deviceKey}`.slice(0, 128);
}

export function getStoredPushPreference(uid: string): boolean {
  try {
    return localStorage.getItem(`${PUSH_PREF_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function setStoredPushPreference(uid: string, enabled: boolean): void {
  try {
    localStorage.setItem(`${PUSH_PREF_PREFIX}${uid}`, enabled ? '1' : '0');
  } catch {
    // Ignorer si le stockage local est indisponible
  }
}

async function ensureFcmServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (cachedSwRegistration) {
    return cachedSwRegistration;
  }
  try {
    const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
    const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
    const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();
    const storageBucket = (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim();
    const messagingSenderId = (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim();
    const appId = (import.meta.env.VITE_FIREBASE_APP_ID || '').trim();

    const swUrl = new URL('/firebase-messaging-sw.js', window.location.origin);
    if (apiKey) swUrl.searchParams.set('apiKey', apiKey);
    if (authDomain) swUrl.searchParams.set('authDomain', authDomain);
    if (projectId) swUrl.searchParams.set('projectId', projectId);
    if (storageBucket) swUrl.searchParams.set('storageBucket', storageBucket);
    if (messagingSenderId) swUrl.searchParams.set('messagingSenderId', messagingSenderId);
    if (appId) swUrl.searchParams.set('appId', appId);

    const registration = await navigator.serviceWorker.register(swUrl.toString(), {
      scope: '/firebase-cloud-messaging-push-scope',
    });
    cachedSwRegistration = registration;
    return registration;
  } catch (err) {
    console.warn('Enregistrement du service worker FCM impossible :', err);
    return null;
  }
}

async function getMessagingInstance(): Promise<Messaging | null> {
  if (cachedMessaging) return cachedMessaging;
  try {
    const supported = await isSupported();
    if (!supported) return null;
    cachedMessaging = getMessaging(primaryApp);
    return cachedMessaging;
  } catch {
    return null;
  }
}

export async function getPushStatusSummary(uid: string): Promise<PushStatusSummary> {
  const supportedNotifications = typeof window !== 'undefined' && 'Notification' in window;
  const supportedServiceWorker =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const supportedFcm = await isSupported().catch(() => false);
  const vapidKey = getVapidKey();
  const hasVapidKey = vapidKey.length > 0;
  const permission: NotificationPermission | 'unsupported' = supportedNotifications
    ? Notification.permission
    : 'unsupported';
  const enabledByUser = getStoredPushPreference(uid);

  let activeToken: string | null = null;
  if (uid && auth.currentUser?.uid === uid) {
    try {
      const q = query(collection(db, 'fcmTokens'), where('userId', '==', uid));
      const snap = await getDocs(q);
      const activeDoc = snap.docs
        .map((d) => d.data() as FcmTokenRecord)
        .find((item) => item.enabled && item.token);
      activeToken = activeDoc?.token || null;
    } catch {
      activeToken = null;
    }
  }

  let mode: PushActivationMode = 'disabled';
  if (!supportedNotifications) {
    mode = 'unsupported';
  } else if (permission === 'denied') {
    mode = 'denied';
  } else if (enabledByUser && permission === 'granted') {
    mode = activeToken ? 'fcm' : 'browser_realtime';
  }

  return {
    supportedNotifications,
    supportedServiceWorker,
    supportedFcm,
    hasVapidKey,
    permission,
    enabledByUser,
    activeToken,
    mode,
  };
}

async function saveTokenRecordToFirestore(
  user: UserProfile,
  token: string
): Promise<FcmTokenRecord> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
    throw new Error('Session Firebase requise pour enregistrer les notifications push.');
  }

  const docId = buildTokenDocId(user.uid);
  const now = new Date().toISOString();
  const ua =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? navigator.userAgent.slice(0, 240)
      : 'web';

  const record: FcmTokenRecord = {
    id: docId,
    userId: user.uid,
    role: user.role,
    token: token.slice(0, 512),
    platform: 'web',
    userAgent: ua,
    enabled: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'fcmTokens', docId), record);
    localStorage.setItem(`${TOKEN_DOC_ID_PREFIX}${user.uid}`, docId);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `fcmTokens/${docId}`);
  }

  return record;
}

export async function enablePartnerPushNotifications(user: UserProfile): Promise<{
  mode: PushActivationMode;
  token: string | null;
  detail: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    throw new Error('Ce navigateur ne prend pas en charge les notifications web.');
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    setStoredPushPreference(user.uid, false);
    throw new Error(
      'Autorisation refusée. Activez les notifications dans les paramètres de votre navigateur pour recevoir les alertes en temps réel.'
    );
  }

  setStoredPushPreference(user.uid, true);

  const swRegistration = await ensureFcmServiceWorker();
  const vapidKey = getVapidKey();
  const messaging = await getMessagingInstance();

  if (messaging && vapidKey && swRegistration) {
    try {
      const fcmToken = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: swRegistration,
      });

      if (fcmToken) {
        await saveTokenRecordToFirestore(user, fcmToken);
        return {
          mode: 'fcm',
          token: fcmToken,
          detail:
            'Notifications push Firebase Cloud Messaging (FCM) activées et synchronisées sur cet appareil.',
        };
      }
    } catch (fcmErr) {
      console.warn('Obtention du jeton FCM impossible, bascule en mode temps réel :', fcmErr);
    }
  }

  return {
    mode: 'browser_realtime',
    token: null,
    detail: vapidKey
      ? 'Alertes navigateur en temps réel activées (service worker FCM en attente dans ce contexte).'
      : 'Alertes navigateur en temps réel activées. Ajoutez VITE_FIREBASE_VAPID_KEY pour l’enregistrement du jeton FCM en arrière-plan.',
  };
}

export async function syncExistingFcmTokenIfPermitted(user: UserProfile): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted' ||
    !getStoredPushPreference(user.uid)
  ) {
    return;
  }

  const vapidKey = getVapidKey();
  if (!vapidKey) return;

  const swRegistration = await ensureFcmServiceWorker();
  const messaging = await getMessagingInstance();
  if (!messaging || !swRegistration) return;

  try {
    const fcmToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    });
    if (fcmToken && auth.currentUser?.uid === user.uid) {
      await saveTokenRecordToFirestore(user, fcmToken);
    }
  } catch {
    // Silencieux au montage
  }
}

export async function disablePartnerPushNotifications(user: UserProfile): Promise<void> {
  setStoredPushPreference(user.uid, false);

  const messaging = await getMessagingInstance();
  if (messaging) {
    await deleteToken(messaging).catch(() => {});
  }

  const storedDocId =
    (() => {
      try {
        return localStorage.getItem(`${TOKEN_DOC_ID_PREFIX}${user.uid}`);
      } catch {
        return null;
      }
    })() || buildTokenDocId(user.uid);

  if (auth.currentUser?.uid === user.uid) {
    try {
      await deleteDoc(doc(db, 'fcmTokens', storedDocId));
    } catch {
      // Le document peut ne pas encore exister
    }
  }
}

export function subscribeForegroundFcmMessages(
  callback: (event: ForegroundPushEvent) => void
): () => void {
  let active = true;
  let unsubscribeMessaging: (() => void) | null = null;

  void (async () => {
    const messaging = await getMessagingInstance();
    if (!active || !messaging) return;

    unsubscribeMessaging = onMessage(messaging, (payload) => {
      const data = payload.data || {};
      const title =
        payload.notification?.title ||
        data.title ||
        'Nouvelle demande MS-Bukata';
      const body =
        payload.notification?.body ||
        data.body ||
        'Une nouvelle demande de prestation vous a été assignée.';

      callback({
        title,
        body,
        requestId: data.requestId,
        url: data.url || '/partenaire',
        raw: payload,
      });
    });
  })();

  return () => {
    active = false;
    if (unsubscribeMessaging) {
      unsubscribeMessaging();
    }
  };
}

export function playPartnerAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(659.25, now, 0.14); // E5
    playTone(880, now + 0.15, 0.22); // A5
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Autoplay audio bloqué avant interaction utilisateur
  }
}

export async function showPartnerNativeNotification(params: {
  title: string;
  body: string;
  requestId?: string;
  url?: string;
}): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  const tag = params.requestId ? `msbukata-req-${params.requestId}` : `msbukata-${Date.now()}`;
  const options: NotificationOptions = {
    body: params.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    data: {
      url: params.url || '/partenaire',
      requestId: params.requestId,
    },
  };

  try {
    const swReg =
      cachedSwRegistration ||
      (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? await navigator.serviceWorker.getRegistration('/firebase-cloud-messaging-push-scope')
        : null) ||
      (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? await navigator.serviceWorker.ready.catch(() => null)
        : null);

    if (swReg && typeof swReg.showNotification === 'function') {
      await swReg.showNotification(params.title, options);
      return true;
    }
  } catch {
    // Fallback vers Notification() direct
  }

  try {
    const notif = new Notification(params.title, options);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
