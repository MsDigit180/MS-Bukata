import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const MS_BUKATA_SYSTEM_INSTRUCTION = `Tu es l'assistant d'information officiel de la plateforme MS-Bukata à Niamey (République du Niger).
Réponds uniquement en français, de manière claire, précise, rassurante et concise (2 à 5 phrases par réponse, sans formatage markdown superflu ni puces complexes).
Appuie-toi strictement sur les règles réelles de MS-Bukata :
1. Fonctionnement général pour les clients :
   - Le client parcourt les catégories et services ou filières disponibles à Niamey (Communes I à V : Plateau, Kouara Kano, Lazaret, Yantala, etc.).
   - Il sélectionne un service puis choisit un partenaire au statut actif en consultant son tarif indicatif, sa note moyenne et ses avis clients vérifiés.
   - Il soumet sa demande avec son quartier à Niamey, son niveau d'urgence (normale, urgente ou critique) et la description du besoin. L'inscription et la mise en relation sont gratuites pour le client.
   - Le partenaire confirme sous 3h à 12h (statut acceptée), puis démarre l'intervention (en_cours) et échange directement par téléphone ou WhatsApp (+227).
   - Le règlement s'effectue directement auprès du partenaire après l'intervention (espèces ou Mobile Money local : Airtel Money, Flooz, Al Izza). Le partenaire déclare le montant réel et le client publie une évaluation de 1 à 5 étoiles.
2. Processus de validation et suivi des partenaires :
   - Tout prestataire candidat passe par une vérification administrative (statut initial "en_validation") : contrôle de la pièce d'identité, vérification des compétences et de l'expérience, zone d'intervention à Niamey, grille tarifaire indicative et acceptation formelle de la charte anti-contournement.
   - Une fois audité et approuvé par l'administrateur MS-Bukata, son compte passe au statut "actif" et devient visible aux clients.
   - Chaque partenaire actif s'engage à déclarer le montant réel de ses interventions dans un délai de 48h et à reverser la commission prévue selon le cycle de la filière (hebdomadaire, mensuel ou après intervention).
   - En cas de non-déclaration sous 48h ou de manquement à la charte, le partenaire reçoit des avertissements (jusqu'à 3) pouvant entraîner la suspension ("suspendu").
3. Clause de fidélité (6 mois) & Médiation :
   - Conformément aux CGU, tout client ayant découvert un partenaire via MS-Bukata s'engage à passer par la plateforme pour ses futures demandes avec ce professionnel pendant 6 mois.
   - En cas de désaccord (qualité, montant, retard), le client ou le partenaire peut ouvrir un litige arbitré par l'équipe support locale à Niamey (Quartier Plateau, Commune I, +227 96 11 22 33).

Si la question sort du cadre de MS-Bukata, recentre poliment la réponse sur le fonctionnement de la plateforme ou le processus de validation des partenaires à Niamey.`;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const firebaseAppletConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf-8')
) as FirebaseAppletConfig;

if (!process.env.GOOGLE_CLOUD_QUOTA_PROJECT && firebaseAppletConfig.projectId) {
  process.env.GOOGLE_CLOUD_QUOTA_PROJECT = firebaseAppletConfig.projectId;
}

function getFirebaseAdminServices() {
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseAppletConfig.projectId });
  const adminAuth = getAdminAuth(app);
  const dbId = firebaseAppletConfig.firestoreDatabaseId;
  const adminDb =
    dbId && dbId !== '(default)'
      ? getAdminFirestore(app, dbId)
      : getAdminFirestore(app);
  return { adminAuth, adminDb };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeNigerPhoneServer(rawInput: string): string {
  const digits = rawInput.replace(/\D/g, '');
  if (digits.startsWith('00227') && digits.length === 13) return digits.slice(2);
  if (digits.startsWith('227') && digits.length === 11) return digits;
  if (digits.length === 8) return `227${digits}`;
  return digits.startsWith('227') ? digits : `227${digits}`;
}

function formatNigerPhoneDisplayServer(phone: string): string {
  const norm = normalizeNigerPhoneServer(phone);
  const local = norm.startsWith('227') ? norm.slice(3) : norm;
  if (local.length === 8) {
    return `+227 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)}`;
  }
  return `+${norm}`;
}

function generateTempPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `Buka-${suffix}`;
}

interface IssueTempPasswordBody {
  targetUid?: unknown;
  targetRole?: unknown;
  targetName?: unknown;
  targetPhone?: unknown;
  recoveryEmail?: unknown;
}

interface FaqRequestBody {
  question?: unknown;
  context?: {
    categoriesCount?: number;
    servicesCount?: number;
    activePartnersCount?: number;
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.post('/api/admin/issue-temp-password', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
      if (!bearerMatch) {
        res.status(401).json({ error: 'Authentification administrateur requise.' });
        return;
      }

      const idToken = bearerMatch[1];
      const body = (req.body || {}) as IssueTempPasswordBody;
      const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
      const targetRole = body.targetRole === 'partner' ? 'partner' : body.targetRole === 'client' ? 'client' : null;
      const targetNameRaw = typeof body.targetName === 'string' ? body.targetName.trim() : '';
      const targetPhoneRaw = typeof body.targetPhone === 'string' ? body.targetPhone.trim() : '';
      const recoveryEmailRaw = typeof body.recoveryEmail === 'string' ? body.recoveryEmail.trim().toLowerCase() : '';

      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
        res.status(400).json({ error: 'Identifiant utilisateur invalide.' });
        return;
      }
      if (!targetRole) {
        res.status(400).json({ error: 'Rôle cible invalide (client ou partner attendu).' });
        return;
      }
      if (!recoveryEmailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmailRaw) || recoveryEmailRaw.length > 120) {
        res.status(400).json({ error: 'Adresse e-mail de destination invalide.' });
        return;
      }
      if (recoveryEmailRaw.endsWith('@bukata.app')) {
        res.status(400).json({ error: 'L’adresse technique @bukata.app ne dispose pas de boîte mail.' });
        return;
      }

      const { adminAuth, adminDb } = getFirebaseAdminServices();

      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(idToken);
      } catch {
        res.status(401).json({ error: 'Jeton de session invalide ou expiré. Veuillez vous reconnecter.' });
        return;
      }

      const isBootstrapAdmin =
        (decoded.email || '').toLowerCase() === 'mslawali85@gmail.com' &&
        decoded.email_verified === true;
      let adminName = decoded.name || decoded.email || 'Administrateur MS-Bukata';

      if (!isBootstrapAdmin) {
        const adminSnap = await adminDb.collection('admins').doc(decoded.uid).get();
        if (!adminSnap.exists) {
          res.status(403).json({ error: 'Accès refusé : action réservée à l’administrateur.' });
          return;
        }
        const adminData = adminSnap.data() as { fullName?: string } | undefined;
        if (adminData?.fullName) adminName = adminData.fullName;
      }

      const normPhone = normalizeNigerPhoneServer(targetPhoneRaw || '22790000000').slice(0, 20);
      const safeName = (targetNameRaw || 'Utilisateur MS-Bukata').slice(0, 100);
      const syntheticEmail = `${normPhone}@bukata.app`.slice(0, 120);
      const tempPassword = generateTempPassword();

      let authEmail = syntheticEmail;
      try {
        const existingAuthUser = await adminAuth.getUser(targetUid);
        authEmail = existingAuthUser.email || syntheticEmail;
        await adminAuth.updateUser(targetUid, { password: tempPassword });
        await adminAuth.revokeRefreshTokens(targetUid).catch(() => {});
      } catch (authErr: unknown) {
        const code = (authErr as { code?: string })?.code;
        if (code === 'auth/user-not-found') {
          const created = await adminAuth.createUser({
            uid: targetUid,
            email: syntheticEmail,
            password: tempPassword,
            displayName: safeName,
          });
          authEmail = created.email || syntheticEmail;
        } else {
          throw authErr;
        }
      }

      const now = new Date().toISOString();
      const userRef = adminDb.collection('users').doc(targetUid);
      const userSnap = await userRef.get();
      if (userSnap.exists) {
        await userRef.update({
          recoveryEmail: recoveryEmailRaw,
          mustChangePassword: true,
        });
      } else {
        await userRef.set({
          uid: targetUid,
          phone: normPhone,
          syntheticEmail: authEmail.slice(0, 120),
          recoveryEmail: recoveryEmailRaw,
          fullName: safeName,
          role: targetRole,
          mustChangePassword: true,
          createdAt: now,
        });
      }

      const loginIdentifier = authEmail.toLowerCase().endsWith('@bukata.app')
        ? formatNigerPhoneDisplayServer(normPhone)
        : authEmail;

      const appBaseUrl =
        process.env.APP_URL?.trim().replace(/\/+$/, '') ||
        `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
      const loginUrl = `${appBaseUrl}/connexion`;

      const roleLabel = targetRole === 'partner' ? 'partenaire' : 'client';
      const emailSubject = 'MS-Bukata — Votre mot de passe temporaire de connexion';
      const plainTextBody = [
        `Bonjour ${safeName},`,
        '',
        `L'administration MS-Bukata a généré un mot de passe temporaire pour votre compte ${roleLabel}.`,
        '',
        `Identifiant de connexion : ${loginIdentifier}`,
        `Mot de passe temporaire : ${tempPassword}`,
        `Lien de connexion : ${loginUrl}`,
        '',
        `Important : dès votre connexion, vous devrez saisir et confirmer votre nouveau mot de passe personnel.`,
        '',
        `L'équipe MS-Bukata — Niamey`,
      ].join('\n');

      const htmlBody = `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b;">
          <h2 style="margin:0 0 12px;color:#0c74c9;">MS-Bukata — Accès temporaire</h2>
          <p style="font-size:14px;line-height:1.6;">Bonjour <strong>${escapeHtml(safeName)}</strong>,</p>
          <p style="font-size:14px;line-height:1.6;">L'administration MS-Bukata a généré un mot de passe temporaire aléatoire pour votre compte ${escapeHtml(roleLabel)}.</p>
          <div style="background:#f2f6fa;border-radius:10px;padding:16px;margin:16px 0;font-size:14px;">
            <p style="margin:0 0 8px;"><strong>Identifiant :</strong> <code>${escapeHtml(loginIdentifier)}</code></p>
            <p style="margin:0;"><strong>Mot de passe temporaire :</strong> <code style="font-size:16px;font-weight:bold;color:#0c74c9;">${escapeHtml(tempPassword)}</code></p>
          </div>
          <p style="font-size:13px;line-height:1.6;color:#475569;">Connectez-vous sur <a href="${escapeHtml(loginUrl)}">${escapeHtml(loginUrl)}</a>. Juste après la connexion, il vous sera demandé de définir votre nouveau mot de passe personnel.</p>
        </div>
      `;

      let emailDispatched = false;
      let emailNote = 'Aucun serveur SMTP configuré : envoyez le mot de passe temporaire via votre messagerie ou WhatsApp.';

      const smtpHost = process.env.SMTP_HOST?.trim();
      const smtpUser = process.env.SMTP_USER?.trim();
      const smtpPass = process.env.SMTP_PASS?.trim();
      const smtpPort = Number(process.env.SMTP_PORT) || 587;
      const smtpFrom = process.env.SMTP_FROM?.trim() || smtpUser;

      if (smtpHost && smtpUser && smtpPass && smtpFrom) {
        try {
          const transporter = nodemailer.createTransport({
            host: smtpHost,
            port: smtpPort,
            secure: smtpPort === 465,
            auth: { user: smtpUser, pass: smtpPass },
          });
          await transporter.sendMail({
            from: smtpFrom,
            to: recoveryEmailRaw,
            subject: emailSubject,
            text: plainTextBody,
            html: htmlBody,
          });
          emailDispatched = true;
          emailNote = `E-mail envoyé automatiquement à ${recoveryEmailRaw}.`;
        } catch (mailErr) {
          console.warn('Échec envoi SMTP mot de passe temporaire :', mailErr);
          emailDispatched = false;
          emailNote =
            'Échec de l’envoi SMTP automatique. Utilisez le bouton e-mail ou WhatsApp ci-dessous pour transmettre le mot de passe temporaire.';
        }
      }

      const notifId = `notif-tmp-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      await adminDb.collection('notifications').doc(notifId).set({
        id: notifId,
        recipientId: targetUid,
        senderId: decoded.uid,
        title: 'Mot de passe temporaire généré',
        message: `Un mot de passe temporaire vient d’être généré pour votre compte (${recoveryEmailRaw}). Un changement de mot de passe sera requis à votre prochaine connexion.`.slice(
          0,
          500
        ),
        whatsappPhone: normPhone,
        read: false,
        createdAt: now,
      });

      const auditId = `aud-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      await adminDb.collection('auditLogs').doc(auditId).set({
        id: auditId,
        action: 'ISSUE_TEMP_PASSWORD',
        actorUid: decoded.uid,
        actorName: adminName.slice(0, 100),
        targetCollection: 'users',
        targetId: targetUid,
        details: `Mot de passe temporaire généré pour le ${roleLabel} "${safeName}" (destinataire : ${recoveryEmailRaw}).`.slice(
          0,
          500
        ),
        createdAt: now,
      });

      const logId = `log-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      await adminDb.collection('logs').doc(logId).set({
        id: logId,
        action: 'GENERATION_MOT_DE_PASSE_TEMPORAIRE',
        actorUid: decoded.uid,
        actorName: adminName.slice(0, 100),
        actorRole: 'admin',
        targetCollection: 'users',
        targetId: targetUid,
        details: `Accès temporaire généré pour "${safeName}" (${roleLabel}, ${recoveryEmailRaw}).`.slice(
          0,
          500
        ),
        metadata: { targetRole, emailSentTo: recoveryEmailRaw, emailDispatched },
        createdAt: now,
      });

      const whatsappText = [
        `Bonjour ${safeName},`,
        `[Accès temporaire MS-Bukata] Voici vos identifiants provisoires :`,
        `Identifiant : ${loginIdentifier}`,
        `Mot de passe temporaire : ${tempPassword}`,
        `Connectez-vous sur ${loginUrl} puis définissez immédiatement votre nouveau mot de passe.`,
      ].join('\n');

      const mailtoUrl = `mailto:${encodeURIComponent(recoveryEmailRaw)}?subject=${encodeURIComponent(
        emailSubject
      )}&body=${encodeURIComponent(plainTextBody)}`;
      const whatsappUrl = `https://wa.me/${normPhone}?text=${encodeURIComponent(whatsappText)}`;

      res.json({
        tempPassword,
        loginIdentifier,
        emailSentTo: recoveryEmailRaw,
        emailDispatched,
        emailNote,
        mailtoUrl,
        whatsappUrl,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const code = (err as { code?: string | number })?.code;
      const httpStatus = (err as { httpResponse?: { status?: number; data?: unknown } })?.httpResponse?.status;
      let httpDataStr = '';
      try {
        const data = (err as { httpResponse?: { data?: unknown } })?.httpResponse?.data;
        if (data) httpDataStr = JSON.stringify(data);
      } catch {
        httpDataStr = '';
      }
      const combinedErr = `${msg} ${httpDataStr}`;
      console.error('Erreur /api/admin/issue-temp-password :', msg, httpStatus || '');

      if (
        combinedErr.includes('PERMISSION_DENIED') ||
        combinedErr.includes('USER_PROJECT_DENIED') ||
        combinedErr.includes('SERVICE_DISABLED') ||
        combinedErr.includes('insufficient') ||
        combinedErr.includes('Could not load the default credentials') ||
        httpStatus === 403 ||
        code === 7 ||
        code === 'auth/insufficient-permission'
      ) {
        res.status(403).json({
          code: 'IAM_ROLE_MISSING',
          error:
            'Accès serveur Firebase refusé (403 PERMISSION_DENIED). Vérifiez que votre projet Firebase est bien mis à niveau (hors Starter Tier) et que le compte de service dispose des rôles IAM : Firebase Authentication Admin, Cloud Datastore User et Service Usage Consumer.',
        });
        return;
      }

      res.status(500).json({
        error: 'Impossible de générer le mot de passe temporaire pour le moment.',
      });
    }
  });

  app.post('/api/faq/ask', async (req: Request, res: Response) => {
    const body = (req.body || {}) as FaqRequestBody;
    const rawQuestion = typeof body.question === 'string' ? body.question.trim() : '';

    if (!rawQuestion || rawQuestion.length < 3) {
      res.status(400).json({
        error: 'Veuillez saisir une question d’au moins 3 caractères.',
      });
      return;
    }

    if (rawQuestion.length > 600) {
      res.status(400).json({
        error: 'Votre question dépasse la limite de 600 caractères.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Le service FAQ intelligent nécessite une clé API Gemini configurée sur le serveur.',
      });
      return;
    }

    const ctx = body.context;
    const liveContextLine =
      ctx &&
      (typeof ctx.categoriesCount === 'number' ||
        typeof ctx.servicesCount === 'number' ||
        typeof ctx.activePartnersCount === 'number')
        ? `\nContexte actuel du catalogue en ligne : ${ctx.categoriesCount ?? 0} catégories, ${ctx.servicesCount ?? 0} services ou filières, ${ctx.activePartnersCount ?? 0} partenaires actifs vérifiés à Niamey.`
        : '';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Question de l'utilisateur : "${rawQuestion}"${liveContextLine}`,
        config: {
          systemInstruction: MS_BUKATA_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: {
                type: Type.STRING,
                description:
                  'Réponse précise et concise en français (2 à 5 phrases) sur MS-Bukata ou la validation des partenaires.',
              },
              topic: {
                type: Type.STRING,
                description:
                  'Thème principal parmi : fonctionnement, validation_partenaires, paiement_commissions, securite_garanties.',
              },
              relatedQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '2 ou 3 courtes questions complémentaires pertinentes en français.',
              },
            },
            required: ['answer', 'topic', 'relatedQuestions'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Réponse vide reçue du service Gemini. Veuillez réessayer.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        answer?: string;
        topic?: string;
        relatedQuestions?: string[];
      };

      res.json({
        question: rawQuestion,
        answer: (parsed.answer || '').trim(),
        topic: parsed.topic || 'fonctionnement',
        relatedQuestions: Array.isArray(parsed.relatedQuestions)
          ? parsed.relatedQuestions.slice(0, 3)
          : [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Erreur Gemini FAQ (/api/faq/ask):', message);

      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Quota de requêtes Gemini temporairement atteint. Veuillez réessayer dans quelques instants.',
        });
        return;
      }

      if (
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('403')
      ) {
        res.status(502).json({
          error: 'Clé API Gemini invalide ou non autorisée dans les secrets du serveur.',
        });
        return;
      }

      res.status(500).json({
        error: 'Impossible de générer une réponse pour le moment. Veuillez réessayer.',
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Point d’accès API introuvable.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: (e?: unknown) => void) => {
    if (req.path.startsWith('/api/')) {
      console.error('Erreur Express API :', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Erreur interne du serveur API.' });
      }
      return;
    }
    next(err);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build introuvable. Exécutez npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MS-Bukata server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Échec du démarrage du serveur MS-Bukata :', err);
  process.exit(1);
});
