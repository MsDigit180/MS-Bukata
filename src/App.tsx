import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { RoleGuard } from './components/RoleGuard';
import { AuthProvider } from './context/AuthContext';
import { ClientSpace } from './pages/ClientSpace';
import { LoginPage } from './pages/LoginPage';
import { OfflinePage } from './pages/OfflinePage';
import { PublicHomePage } from './pages/PublicHomePage';
import { TermsPage } from './pages/TermsPage';

// Lazy loading strict des espaces Partenaire et Admin pour code-splitting et discrétion
const PartnerSpace = React.lazy(() =>
  import('./pages/PartnerSpace').then((m) => ({ default: m.PartnerSpace }))
);
const AdminSpace = React.lazy(() =>
  import('./pages/AdminSpace').then((m) => ({ default: m.AdminSpace }))
);
const ArchitectureDocsPage = React.lazy(() =>
  import('./pages/ArchitectureDocsPage').then((m) => ({
    default: m.ArchitectureDocsPage,
  }))
);

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Layout>
          <Suspense
            fallback={
              <div className="py-16 text-center text-xs text-slate-500 font-medium">
                Chargement sécurisé...
              </div>
            }
          >
            <Routes>
              {/* Accès public */}
              <Route path="/" element={<PublicHomePage />} />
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
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
