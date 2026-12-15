import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

  app.post('/api/email-relay', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      relayUrl?: unknown;
      secret?: unknown;
      to?: unknown;
      subject?: unknown;
      html?: unknown;
      text?: unknown;
    };

    const defaultRelayUrl =
      process.env.VITE_EMAIL_RELAY_URL?.trim() ||
      'https://script.google.com/macros/s/AKfycbzLT5S7Zzd0mn4p_XfKAb8O5cxlYUNgeHFlGOySnPlKAexl_R4J4wDV51GMajVxb_ym/exec';
    const defaultRelaySecret =
      process.env.VITE_EMAIL_RELAY_SECRET?.trim() || 'bukata-secret-2026';

    const requestedUrl =
      typeof body.relayUrl === 'string' && body.relayUrl.trim()
        ? body.relayUrl.trim()
        : defaultRelayUrl;

    if (!/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(requestedUrl)) {
      res.status(400).json({
        success: false,
        error:
          'URL de relais Google Apps Script invalide. Format attendu : https://script.google.com/macros/s/.../exec',
      });
      return;
    }

    const secret =
      typeof body.secret === 'string' && body.secret.trim()
        ? body.secret.trim()
        : defaultRelaySecret;
    const to = typeof body.to === 'string' ? body.to.trim().toLowerCase() : '';
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const html = typeof body.html === 'string' ? body.html.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';

    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 120) {
      res.status(400).json({ success: false, error: 'Adresse e-mail "to" invalide.' });
      return;
    }
    if (to.endsWith('@bukata.app')) {
      res.status(400).json({
        success: false,
        error: 'L’adresse technique @bukata.app ne dispose pas de boîte mail.',
      });
      return;
    }
    if (!subject || subject.length > 200) {
      res.status(400).json({
        success: false,
        error: 'Le champ "subject" est requis (maximum 200 caractères).',
      });
      return;
    }
    if (!html && !text) {
      res.status(400).json({
        success: false,
        error: 'Le contenu de l’e-mail est requis ("html" ou "text").',
      });
      return;
    }

    try {
      const gasRes = await fetch(requestedUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({
          secret,
          to,
          subject,
          ...(html ? { html } : {}),
          ...(text ? { text } : {}),
        }),
        redirect: 'follow',
      });

      const rawText = await gasRes.text().catch(() => '');
      const finalUrl = gasRes.url || '';

      if (
        gasRes.status === 401 ||
        gasRes.status === 403 ||
        finalUrl.includes('accounts.google.com') ||
        rawText.includes('Sorry, unable to open the file at present') ||
        rawText.includes('ServiceLogin')
      ) {
        res.status(502).json({
          success: false,
          code: 'GAS_ACCESS_DENIED',
          error: `Le relais Google Apps Script a refusé l’accès (HTTP ${gasRes.status}). Ouvrez votre projet Google Apps Script > Déployer > Gérer les déploiements > Modifier, réglez « Exécuter en tant que : Moi » et « Qui a accès : Tout le monde » (Anyone), puis redéployez et utilisez la nouvelle URL /exec.`,
        });
        return;
      }

      if (rawText.trim().startsWith('<')) {
        res.status(502).json({
          success: false,
          code: 'GAS_HTML_RESPONSE',
          error: `Le relais Google Apps Script a renvoyé une page HTML (HTTP ${gasRes.status}) au lieu d’une réponse JSON. Vérifiez le déploiement Web App (« Qui a accès : Tout le monde ») et la fonction doPost(e).`,
        });
        return;
      }

      let parsed: { success?: boolean; messageId?: string; error?: string; message?: string } = {};
      if (rawText) {
        try {
          parsed = JSON.parse(rawText) as {
            success?: boolean;
            messageId?: string;
            error?: string;
            message?: string;
          };
        } catch {
          parsed = {};
        }
      }

      if (!gasRes.ok || parsed.success !== true) {
        res.status(502).json({
          success: false,
          error:
            parsed.error ||
            parsed.message ||
            `Échec du relais Google Apps Script (HTTP ${gasRes.status}).`,
        });
        return;
      }

      res.json({
        success: true,
        messageId: parsed.messageId || `gas-${Date.now()}`,
        to,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Erreur proxy /api/email-relay :', msg);
      res.status(502).json({
        success: false,
        error: `Impossible de contacter script.google.com depuis le serveur (${msg}).`,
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
      server: { middlewareMode: true, hmr: false },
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
