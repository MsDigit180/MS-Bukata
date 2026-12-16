interface VercelRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponse {
  status: (statusCode: number) => VercelResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string | string[]) => void;
}

const GAS_EXEC_URL_PATTERN = /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({
      success: false,
      error: 'Méthode non autorisée. Utilisez POST.',
    });
    return;
  }

  let rawBody: unknown = req.body;
  if (typeof rawBody === 'string') {
    try {
      rawBody = JSON.parse(rawBody);
    } catch {
      rawBody = {};
    }
  }

  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    to?: unknown;
    subject?: unknown;
    html?: unknown;
    text?: unknown;
    type?: unknown;
    idToken?: unknown;
  };

  const bodyToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
  const authHeaderRaw = req.headers?.authorization ?? req.headers?.Authorization;
  const authHeader = Array.isArray(authHeaderRaw)
    ? authHeaderRaw[0] || ''
    : typeof authHeaderRaw === 'string'
    ? authHeaderRaw
    : '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const headerToken = bearerMatch ? bearerMatch[1].trim() : '';
  const idToken = bodyToken || headerToken;

  if (!idToken) {
    res.status(401).json({
      success: false,
      error: 'Authentification requise : jeton Firebase manquant.',
    });
    return;
  }

  const relayUrl = (process.env.VITE_EMAIL_RELAY_URL || '').trim();
  if (!relayUrl || !GAS_EXEC_URL_PATTERN.test(relayUrl)) {
    res.status(500).json({
      success: false,
      error:
        'URL de relais Google Apps Script non configurée ou invalide côté serveur (VITE_EMAIL_RELAY_URL). Format attendu : https://script.google.com/macros/s/.../exec',
    });
    return;
  }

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
    const targetUrl = new URL(relayUrl);
    targetUrl.searchParams.set('auth', `Bearer ${idToken}`);

    const gasRes = await fetch(targetUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        to,
        subject,
        type: 'transactional',
        idToken,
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
      const errorMsg = `Le relais Google Apps Script a refusé l’accès (HTTP ${gasRes.status}). Ouvrez votre projet Google Apps Script > Déployer > Gérer les déploiements > Modifier, réglez « Exécuter en tant que : Moi » et « Qui a accès : Tout le monde » (Anyone), puis redéployez et utilisez la nouvelle URL /exec.`;
      console.error('Erreur /api/email-relay (GAS_ACCESS_DENIED):', gasRes.status);
      res.status(502).json({
        success: false,
        code: 'GAS_ACCESS_DENIED',
        error: errorMsg,
      });
      return;
    }

    if (rawText.trim().startsWith('<')) {
      const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
      const plainExcerpt = rawText
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 180);
      const detail = (titleMatch?.[1]?.trim() || plainExcerpt).slice(0, 180);
      const errorMsg =
        gasRes.status === 404
          ? `Déploiement Google Apps Script introuvable (HTTP 404). Vérifiez la variable VITE_EMAIL_RELAY_URL sur Vercel.${detail ? ` Détail : ${detail}` : ''}`
          : `Le relais Google Apps Script a renvoyé une page HTML (HTTP ${gasRes.status}) au lieu d’une réponse JSON. Vérifiez le déploiement Web App (« Qui a accès : Tout le monde ») et la fonction doPost(e).${detail ? ` Détail : ${detail}` : ''}`;
      console.error('Erreur /api/email-relay (GAS_HTML_RESPONSE):', gasRes.status, detail);
      res.status(502).json({
        success: false,
        code: 'GAS_HTML_RESPONSE',
        error: errorMsg,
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
      const rawSnippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 180);
      const errorMsg =
        parsed.error ||
        parsed.message ||
        `Échec du relais Google Apps Script (HTTP ${gasRes.status})${rawSnippet ? ` : ${rawSnippet}` : '.'}`;
      console.error('Erreur /api/email-relay (GAS_ERROR):', gasRes.status, errorMsg);
      res.status(502).json({
        success: false,
        error: errorMsg,
      });
      return;
    }

    res.status(200).json({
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
}
