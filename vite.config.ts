import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function injectNoscriptContact(env: Record<string, string>): Plugin {
  const rawPhone = (env.VITE_PLATFORM_ADMIN_WHATSAPP || process.env.VITE_PLATFORM_ADMIN_WHATSAPP || '').trim();
  const digits = rawPhone.replace(/\D/g, '');
  const normalized = digits.startsWith('00227') && digits.length === 13 ? digits.slice(2) : digits;
  const isValidPhone = /^227\d{8}$/.test(normalized) && normalized !== '22790000000';
  const rawAddress = (env.VITE_PLATFORM_ADDRESS || process.env.VITE_PLATFORM_ADDRESS || '').trim();

  let contactHtml = '<p style="margin:0;">Activez JavaScript pour accéder au catalogue interactif et réserver en ligne.</p>';
  if (isValidPhone || rawAddress) {
    const parts: string[] = [];
    if (isValidPhone) {
      const local = normalized.slice(3);
      const formatted = `+227 ${local.slice(0, 2)} ${local.slice(2, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)}`;
      parts.push(`WhatsApp support : <a href="https://wa.me/${normalized}" style="color:#0C74C9;font-weight:600;">${formatted}</a>`);
    }
    if (rawAddress) {
      const safeAddr = rawAddress.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
      parts.push(safeAddr);
    }
    contactHtml = `<p style="margin:0 0 8px;"><strong>Contact :</strong> ${parts.join(' · ')}</p><p style="margin:0;">Activez JavaScript pour accéder au catalogue complet et réserver en ligne.</p>`;
  }

  return {
    name: 'ms-bukata-noscript-contact',
    transformIndexHtml(html) {
      return html.replace('<!--NOSCRIPT_CONTACT-->', contactHtml);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [
      react(),
      tailwindcss(),
      injectNoscriptContact(env),
      VitePWA({
        registerType: 'autoUpdate',
        useCredentials: true,
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'firebase-messaging-sw.js'],
        manifest: {
          id: '/',
          name: 'MS-Bukata — Services Vérifiés Niamey',
          short_name: 'MS-Bukata',
          description: 'Mise en relation clients et partenaires professionnels à Niamey (Informatique, Tutorat, Dépannage électrique).',
          theme_color: '#0C74C9',
          background_color: '#FFFFFF',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          lang: 'fr',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/firebase-messaging-sw\.js$/,
            /^\/manifest\.webmanifest$/,
            /^\/robots\.txt$/,
            /^\/sitemap\.xml$/,
            /^\/og-image\.jpg$/,
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

