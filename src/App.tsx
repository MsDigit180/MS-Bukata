import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { MobileAppShell } from './components/mobile/MobileAppShell';
import { RoleGuard } from './components/RoleGuard';
import { AppStoreProvider } from './context/AppStoreContext';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { ClientSpace } from './pages/ClientSpace';
import { LoginPage } from './pages/LoginPage';
import { OfflinePage } from './pages/OfflinePage';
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
            <AppStoreProvider>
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
                      <Layout>
                        <ServicesCatalogPage />
                      </Layout>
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
                  <Route
                    path="/connexion"
                    element={
                      <Layout>
                        <LoginPage />
                      </Layout>
                    }
                  />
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
                      <Layout>
                        <RoleGuard allowedRoles={['client']}>
                          <ClientSpace />
                        </RoleGuard>
                      </Layout>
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

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </AppStoreProvider>
          </LanguageProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
