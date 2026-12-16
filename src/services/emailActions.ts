import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebaseClient';

const BOOTSTRAP_ADMIN_EMAIL = 'mslawali85@gmail.com';
const RELAY_URL_STORAGE_KEY = 'msbukata_email_relay_url';
const GAS_EXEC_URL_PATTERN = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/;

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

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120;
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

async function postToEmailRelayProxy(params: {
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
        let finalError = serverError;
        if (!finalError) {
          if (proxyRes.status === 404) {
            finalError = GAS_DEPLOYMENT_HELP_MSG.routeNotFound;
          } else if (
            parsed.code === 'GAS_ACCESS_DENIED' ||
            proxyRes.status === 401 ||
            proxyRes.status === 403
          ) {
            finalError = GAS_DEPLOYMENT_HELP_MSG.accessDenied;
          } else {
            finalError = `Erreur serveur HTTP ${proxyRes.status} — ${GAS_DEPLOYMENT_HELP_MSG.otherError}`;
          }
        }
        console.error('[email-relay]', proxyRes.status, finalError);
        throw new Error(finalError);
      }

      return {
        success: true,
        messageId: parsed.messageId || `gas-${Date.now()}`,
        to: params.to,
      };
    }
  }

  if (proxyRes.status === 404) {
    console.error('[email-relay]', 404, GAS_DEPLOYMENT_HELP_MSG.routeNotFound);
    throw new Error(GAS_DEPLOYMENT_HELP_MSG.routeNotFound);
  }
  if (proxyRes.status === 401 || proxyRes.status === 403) {
    console.error('[email-relay]', proxyRes.status, GAS_DEPLOYMENT_HELP_MSG.accessDenied);
    throw new Error(GAS_DEPLOYMENT_HELP_MSG.accessDenied);
  }
  if (!trimmed || trimmed.startsWith('<')) {
    const htmlErr = `Réponse HTML ou vide reçue de /api/email-relay (HTTP ${proxyRes.status}). ${GAS_DEPLOYMENT_HELP_MSG.otherError}`;
    console.error('[email-relay]', proxyRes.status, htmlErr);
    throw new Error(htmlErr);
  }

  const invalidErr = `Réponse invalide du serveur /api/email-relay (HTTP ${proxyRes.status}) : ${trimmed.slice(0, 180)}`;
  console.error('[email-relay]', proxyRes.status, invalidErr);
  throw new Error(invalidErr);
}

/**
 * Envoi générique d'e-mail transactionnel par l'administrateur via /api/email-relay -> Google Apps Script + Brevo.
 */
export async function sendTransactionalEmail(
  data: SendTransactionalEmailInput
): Promise<SendTransactionalEmailResult> {
  await assertAuthorizedAdmin();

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

  const currentUser = auth.currentUser;
  const idToken = currentUser ? await currentUser.getIdToken() : '';
  if (!idToken) {
    throw new Error('Authentification requise pour envoyer un e-mail via le relais.');
  }

  return postToEmailRelayProxy({
    idToken,
    to,
    subject,
    html,
    text,
  });
}
