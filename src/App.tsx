import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { MobileAppShell } from './components/mobile/MobileAppShell';
import { RoleGuard } from './components/RoleGuard';
import { ForcePasswordChangeGate } from './components/ForcePasswordChangeGate';
import { ClientPhonePromptModal } from './components/ClientPhonePromptModal';
import { ClientReviewModal } from './components/ClientReviewModal';
import { AppStoreProvider } from './context/AppStoreContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { ClientSpace } from './pages/ClientSpace';
import { AuthActionPage } from './pages/AuthActionPage';
import { LoginPage } from './pages/LoginPage';
import { OfflinePage } from './pages/OfflinePage';
import { ServicesCatalogPage } from './pages/ServicesCatalogPage';
import { TermsPage } from './pages/TermsPage';
import { NotFoundPage } from './pages/NotFoundPage';

// Helper pour gérer le rechargement automatique en cas de 404 sur les chunks après une mise à jour
function lazyImportWithRetry<T extends React.ComponentType<any>>(
  importFn: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    importFn().catch((error) => {
      const key = 'bukata_chunk_reload_retry';
      const reloaded = sessionStorage.getItem(key);
      if (!reloaded) {
        sessionStorage.setItem(key, 'true');
        window.location.reload();
        return new Promise(() => {}) as Promise<{ default: T }>;
      }
      sessionStorage.removeItem(key);
      throw error;
    })
  );
}

const PartnerSpace = lazyImportWithRetry(() =>
  import('./pages/PartnerSpace').then((m) => ({ default: m.PartnerSpace }))
);
const AdminSpace = lazyImportWithRetry(() =>
  import('./pages/AdminSpace').then((m) => ({ default: m.AdminSpace }))
);
import { ArchitectureDocsPage } from './pages/ArchitectureDocsPage';

const AppRoutes: React.FC = () => {
  const { currentUser, isAuthReady } = useAuth();

  const mustForcePasswordChange = isAuthReady && currentUser?.mustChangePassword === true;

  if (mustForcePasswordChange) {
    return (
      <div className="min-h-screen bg-[#EEF2F6] dark:bg-slate-950">
        <ForcePasswordChangeGate />
      </div>
    );
  }

  return (
    <>
      <ClientPhonePromptModal />
      <ClientReviewModal />
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-[#EEF2F6] text-xs text-[#64748B] font-medium">
            Chargement de MS-Bukata...
          </div>
        }
      >
        <Routes>
        {/* Shell PWA Mobile-First principal */}
        <Route path="/" element={<MobileAppShell />} />
        <Route path="/accueil" element={<MobileAppShell />} />
        <Route path="/reservations" element={<MobileAppShell />} />
        <Route path="/offres" element={<MobileAppShell />} />

        {/* Routes secondaires & espaces métiers */}
        <Route
          path="/services"
          element={
            <MobileAppShell>
              <ServicesCatalogPage />
            </MobileAppShell>
          }
        />
        <Route path="/filieres" element={<Navigate to="/services" replace />} />
        <Route
          path="/cgu"
          element={
            <Layout>
              <TermsPage />
            </Layout>
          }
        />
        <Route path="/connexion" element={<LoginPage />} />
        <Route path="/auth/action" element={<AuthActionPage />} />
        <Route
          path="/offline"
          element={
            <Layout>
              <OfflinePage />
            </Layout>
          }
        />

        <Route
          path="/client"
          element={
            <MobileAppShell>
              <RoleGuard allowedRoles={['client']}>
                <ClientSpace />
              </RoleGuard>
            </MobileAppShell>
          }
        />
        <Route
          path="/partenaire"
          element={
            <Layout>
              <RoleGuard allowedRoles={['partner']}>
                <PartnerSpace />
              </RoleGuard>
            </Layout>
          }
        />
        <Route
          path="/admin"
          element={
            <Layout>
              <RoleGuard allowedRoles={['admin']}>
                <AdminSpace />
              </RoleGuard>
            </Layout>
          }
        />
        <Route
          path="/admin/architecture"
          element={
            <Layout>
              <RoleGuard allowedRoles={['admin']}>
                <ArchitectureDocsPage />
              </RoleGuard>
            </Layout>
          }
        />

        <Route
          path="*"
          element={
            <Layout>
              <NotFoundPage />
            </Layout>
          }
        />
      </Routes>
    </Suspense>
    </>
  );
};

import { missingVars } from './services/firebaseClient';

const FirebaseConfigErrorScreen: React.FC<{ missing: string[] }> = ({ missing }) => (
  <div className="min-h-screen w-full bg-[#EEF2F6] flex items-center justify-center p-4">
    <div className="bg-white rounded-3xl border border-rose-200 shadow-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 text-left">
      <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-xl">
        ⚠️
      </div>
      <div className="space-y-2">
        <h1 className="font-display text-lg font-bold text-slate-900">
          Configuration Firebase incomplète
        </h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          L’application ne peut pas démarrer car certaines variables d’environnement Firebase sont manquantes dans votre configuration Vercel ou votre fichier <span className="font-mono">.env</span> :
        </p>
      </div>
      <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-3">
        <ul className="list-disc pl-5 space-y-1 text-xs font-mono font-semibold text-rose-800">
          {missing.map((v) => (
            <li key={v}>{v}</li>
          ))}
        </ul>
      </div>
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Veuillez configurer ces variables dans les paramètres Vercel (<span className="font-semibold">Settings &gt; Environment Variables</span>) puis redéployer l’application.
      </p>
    </div>
  </div>
);

export function App() {
  if (missingVars.length > 0) {
    return <FirebaseConfigErrorScreen missing={missingVars} />;
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <LanguageProvider>
            <AppStoreProvider>
              <AppRoutes />
            </AppStoreProvider>
          </LanguageProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
