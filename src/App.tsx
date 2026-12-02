import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { RoleGuard } from './components/RoleGuard';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { ClientSpace } from './pages/ClientSpace';
import { LoginPage } from './pages/LoginPage';
import { OfflinePage } from './pages/OfflinePage';
import { PublicHomePage } from './pages/PublicHomePage';
import { ServicesCatalogPage } from './pages/ServicesCatalogPage';
import { TermsPage } from './pages/TermsPage';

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

// Lazy loading strict des espaces Partenaire et Admin avec tolérance aux 404 de déploiement
const PartnerSpace = lazyImportWithRetry(() =>
  import('./pages/PartnerSpace').then((m) => ({ default: m.PartnerSpace }))
);
const AdminSpace = lazyImportWithRetry(() =>
  import('./pages/AdminSpace').then((m) => ({ default: m.AdminSpace }))
);
const ArchitectureDocsPage = lazyImportWithRetry(() =>
  import('./pages/ArchitectureDocsPage').then((m) => ({
    default: m.ArchitectureDocsPage,
  }))
);

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <LanguageProvider>
            <Layout>
              <Suspense
              fallback={
                <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
                  Chargement sécurisé...
                </div>
              }
            >
              <Routes>
                {/* Accès public */}
                <Route path="/" element={<PublicHomePage />} />
                <Route path="/services" element={<ServicesCatalogPage />} />
                <Route path="/filieres" element={<Navigate to="/services" replace />} />
                <Route path="/cgu" element={<TermsPage />} />
                <Route path="/connexion" element={<LoginPage />} />
                <Route path="/offline" element={<OfflinePage />} />

                {/* Espaces protégés par rôle avec RoleGuard */}
                <Route
                  path="/client"
                  element={
                    <RoleGuard allowedRoles={['client']}>
                      <ClientSpace />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/partenaire"
                  element={
                    <RoleGuard allowedRoles={['partner']}>
                      <PartnerSpace />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <RoleGuard allowedRoles={['admin']}>
                      <AdminSpace />
                    </RoleGuard>
                  }
                />
                <Route
                  path="/admin/architecture"
                  element={
                    <RoleGuard allowedRoles={['admin']}>
                      <ArchitectureDocsPage />
                    </RoleGuard>
                  }
                />

                {/* Redirection vers accueil pour toute route inconnue */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
          </LanguageProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
