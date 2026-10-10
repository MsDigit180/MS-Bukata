import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Briefcase,
  CheckCheck,
  FileText,
  KeyRound,
  LogOut,
  Menu,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  User,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
  resetDemoDatabase,
} from '../services/dataService';
import { formatNigerPhoneDisplay } from '../services/firebaseClient';
import { AppNotification } from '../types/models';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { ChangePasswordModal } from './ChangePasswordModal';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, logout, refreshUserState } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const syncNotifs = () => {
      if (currentUser) {
        setNotifications(getNotificationsForUser(currentUser.uid));
      } else {
        setNotifications([]);
      }
    };
    syncNotifs();
    window.addEventListener('bukata-db-updated', syncNotifs);
    return () => window.removeEventListener('bukata-db-updated', syncNotifs);
  }, [currentUser]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 pb-20 md:pb-8">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER NAVIGATION                                                  */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <Link
            to={
              currentUser?.role === 'partner'
                ? '/partenaire'
                : currentUser?.role === 'admin'
                ? '/admin'
                : currentUser?.role === 'client'
                ? '/client'
                : '/'
            }
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs flex items-center justify-center font-bold">
              MS
            </span>
            <span>MS-Bukata</span>
          </Link>
          <span className="hidden sm:inline text-xs text-slate-400 font-medium border-l border-slate-200 pl-3">
            Niamey
          </span>
        </div>

        {/* Dynamic Navigation according to Role */}
        {!currentUser && (
          /* PUBLIC NAVIGATION (Visiteur non connecté) */
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <Link
              to="/"
              className={`hover:text-slate-900 transition-colors py-1 ${
                location.pathname === '/' ? 'text-slate-900 font-bold' : ''
              }`}
            >
              Accueil
            </Link>
            <a
              href="/#services"
              className="hover:text-slate-900 transition-colors py-1"
            >
              Services
            </a>
            <a
              href="/#partenaires"
              className="hover:text-slate-900 transition-colors py-1"
            >
              Partenaires
            </a>
            <a
              href="/#comment-ca-marche"
              className="hover:text-slate-900 transition-colors py-1"
            >
              Comment ça marche
            </a>
            <a
              href="/#contact"
              className="hover:text-slate-900 transition-colors py-1"
            >
              Contact
            </a>
            <Link
              to="/cgu"
              className={`hover:text-slate-900 transition-colors py-1 ${
                location.pathname === '/cgu' ? 'text-slate-900 font-bold' : ''
              }`}
            >
              CGU
            </Link>
          </nav>
        )}

        {currentUser?.role === 'client' && (
          /* CLIENT NAVIGATION */
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <Link
              to="/client"
              className={`hover:text-slate-900 transition-colors py-1 ${
                location.pathname === '/client' ? 'text-slate-900 font-bold border-b-2 border-slate-900' : ''
              }`}
            >
              Mon Espace Client
            </Link>
            <Link
              to="/"
              className="hover:text-slate-900 transition-colors py-1"
            >
              Découvrir les services
            </Link>
            <Link
              to="/cgu"
              className={`hover:text-slate-900 transition-colors py-1 ${
                location.pathname === '/cgu' ? 'text-slate-900 font-bold' : ''
              }`}
            >
              CGU & Charte
            </Link>
          </nav>
        )}

        {currentUser?.role === 'partner' && (
          /* PARTNER NAVIGATION (affiché uniquement après connexion partenaire) */
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <Link
              to="/partenaire"
              className="text-slate-900 font-bold border-b-2 border-slate-900 py-1"
            >
              Tableau de bord Partenaire
            </Link>
            <a
              href={buildWhatsAppUrl(
                '22790000000',
                `Bonjour MS-Bukata, je suis ${currentUser.fullName} (partenaire). J'ai une question sur mes missions.`
              )}
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900 text-emerald-700 transition-colors flex items-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Support Plateforme
            </a>
          </nav>
        )}

        {currentUser?.role === 'admin' && (
          /* ADMIN NAVIGATION (affiché uniquement après connexion administrateur) */
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <Link
              to="/admin"
              className={`hover:text-slate-900 transition-colors py-1 ${
                location.pathname === '/admin' ? 'text-slate-900 font-bold border-b-2 border-slate-900' : ''
              }`}
            >
              Console Administrateur
            </Link>
            <Link
              to="/admin/architecture"
              className={`hover:text-slate-900 transition-colors py-1 ${
                location.pathname === '/admin/architecture' ? 'text-slate-900 font-bold border-b-2 border-slate-900' : ''
              }`}
            >
              Architecture & Règles Spark
            </Link>
          </nav>
        )}

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <OfflineIndicator />
          <PWAInstallButton />

          {/* If Logged In: Notifications Button */}
          {currentUser && (
            <button
              type="button"
              onClick={() => setShowNotifDrawer(true)}
              className="relative p-2 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-600 ring-2 ring-white"></span>
              )}
            </button>
          )}

          {/* Reset button only visible to admin for easy pilot testing */}
          {currentUser?.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                resetDemoDatabase();
                refreshUserState();
              }}
              title="Réinitialiser la base de données de test"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Auth Button or User Account Menu */}
          {!currentUser ? (
            <Link
              to="/connexion"
              className="min-h-[38px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-xs"
            >
              <User className="w-3.5 h-3.5" />
              <span>Connexion</span>
            </Link>
          ) : (
            <div className="flex items-center gap-2 pl-1 border-l border-slate-200">
              <div className="hidden sm:block text-right">
                <div className="text-xs font-bold text-slate-900 leading-tight">
                  {currentUser.fullName.split(' ')[0]}
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  {formatNigerPhoneDisplay(currentUser.phone)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                title="Changer mon mot de passe"
                className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-600" />
                <span className="hidden lg:inline">Mot de passe</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                title="Se déconnecter"
                className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quitter</span>
              </button>
            </div>
          )}

          {/* Mobile hamburger toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-2 text-xs font-medium text-slate-700">
          {!currentUser && (
            <>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 hover:text-slate-900 font-semibold"
              >
                Accueil
              </Link>
              <a
                href="/#services"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 hover:text-slate-900"
              >
                Nos 3 Services
              </a>
              <a
                href="/#partenaires"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 hover:text-slate-900"
              >
                Partenaires certifiés
              </a>
              <a
                href="/#comment-ca-marche"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 hover:text-slate-900"
              >
                Comment ça marche
              </a>
              <a
                href="/#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 hover:text-slate-900"
              >
                Contact
              </a>
              <Link
                to="/cgu"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 hover:text-slate-900"
              >
                CGU & Charte
              </Link>
              <div className="pt-2 border-t border-slate-100">
                <Link
                  to="/connexion"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2 text-center bg-slate-900 text-white rounded-xl font-semibold"
                >
                  Connexion (+227)
                </Link>
              </div>
            </>
          )}

          {currentUser?.role === 'client' && (
            <>
              <Link
                to="/client"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 font-bold text-slate-900"
              >
                Mon Espace Client
              </Link>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 text-slate-600"
              >
                Découvrir les services
              </Link>
              <Link
                to="/cgu"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 text-slate-600"
              >
                CGU & Charte
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowPasswordModal(true);
                }}
                className="w-full text-left py-1.5 text-slate-700 hover:text-slate-900 font-medium flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Changer mon mot de passe</span>
              </button>
              <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                <span className="text-slate-500 font-mono">
                  {formatNigerPhoneDisplay(currentUser.phone)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-rose-600 font-bold"
                >
                  Déconnexion
                </button>
              </div>
            </>
          )}

          {currentUser?.role === 'partner' && (
            <>
              <Link
                to="/partenaire"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 font-bold text-slate-900"
              >
                Tableau de bord Partenaire
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowPasswordModal(true);
                }}
                className="w-full text-left py-1.5 text-slate-700 hover:text-slate-900 font-medium flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Changer mon mot de passe</span>
              </button>
              <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                <span className="text-slate-500 font-mono">
                  {formatNigerPhoneDisplay(currentUser.phone)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-rose-600 font-bold"
                >
                  Déconnexion
                </button>
              </div>
            </>
          )}

          {currentUser?.role === 'admin' && (
            <>
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 font-bold text-slate-900"
              >
                Console Administrateur
              </Link>
              <Link
                to="/admin/architecture"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 text-slate-600"
              >
                Architecture & Règles Spark
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowPasswordModal(true);
                }}
                className="w-full text-left py-1.5 text-slate-700 hover:text-slate-900 font-medium flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Changer mon mot de passe</span>
              </button>
              <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                <span className="text-slate-500">Admin MS</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-rose-600 font-bold"
                >
                  Déconnexion
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 pt-6">
        {children}
      </main>

      {/* ========================================================================= */}
      {/* 2. PUBLIC FOOTER (AUCUNE mention d'espace partenaire ou admin)            */}
      {/* ========================================================================= */}
      <footer className="mt-16 bg-white border-t border-slate-200 py-10 px-4 sm:px-8 text-xs text-slate-600">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-2 md:col-span-2">
            <div className="font-display text-base font-bold text-slate-900">
              MS-Bukata · Services Vérifiés
            </div>
            <p className="text-slate-500 max-w-md leading-relaxed">
              Plateforme pilote de mise en relation entre clients et professionnels certifiés à
              Niamey (République du Niger). Spécialisée en maintenance informatique,
              encadrement scolaire et dépannage électrique.
            </p>
            <div className="text-[11px] text-slate-400 font-mono pt-1">
              Plateau, Commune I, Niamey · Développé avec excellence pour le Niger
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Services
            </div>
            <ul className="space-y-1.5 text-slate-600">
              <li>
                <a href="/#services" className="hover:text-slate-900">
                  Services informatiques (12%)
                </a>
              </li>
              <li>
                <a href="/#services" className="hover:text-slate-900">
                  Encadrement scolaire (10%)
                </a>
              </li>
              <li>
                <a href="/#services" className="hover:text-slate-900">
                  Dépannage électrique (11%)
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Informations
            </div>
            <ul className="space-y-1.5 text-slate-600">
              <li>
                <a href="/#comment-ca-marche" className="hover:text-slate-900">
                  Comment ça marche
                </a>
              </li>
              <li>
                <a href="/#contact" className="hover:text-slate-900">
                  Contact local Niamey
                </a>
              </li>
              <li>
                <Link to="/cgu" className="hover:text-slate-900">
                  Conditions Générales (CGU)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-8 mt-8 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <div>© {new Date().getFullYear()} MS-Bukata Niamey. Tous droits réservés.</div>
          <div className="flex items-center gap-4">
            <span>PWA certifiée hors-ligne</span>
            <span>·</span>
            <span>Sécurité Firestore</span>
          </div>
        </div>
      </footer>

      {/* ========================================================================= */}
      {/* 3. NOTIFICATION DRAWER                                                    */}
      {/* ========================================================================= */}
      {showNotifDrawer && currentUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-sm h-full shadow-2xl p-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-slate-900" />
                  <span className="font-display font-bold text-sm text-slate-900">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded-full">
                      {unreadCount}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNotifDrawer(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead(currentUser.uid)}
                  className="text-xs text-blue-600 hover:underline font-medium flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Tout marquer comme lu</span>
                </button>
              )}

              <div className="space-y-2 overflow-y-auto max-h-[70vh] pr-1">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center italic">
                    Aucune notification pour le moment.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => markNotificationRead(currentUser.uid, n.id)}
                      className={`p-3 rounded-xl border text-xs space-y-1 transition-colors cursor-pointer ${
                        n.read
                          ? 'bg-white border-slate-200 text-slate-600'
                          : 'bg-emerald-50/50 border-emerald-200 text-slate-900 font-medium'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{n.title}</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(n.createdAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-slate-600 leading-relaxed text-[11px]">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowNotifDrawer(false)}
              className="w-full min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* Modale de changement de mot de passe */}
      <ChangePasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
};
