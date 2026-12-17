import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  CalendarCheck2,
  CheckCheck,
  CheckCircle2,
  Home,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Percent,
  ShieldCheck,
  Star,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  getNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotificationsForUser,
} from '../services/dataService';
import { formatNigerPhoneDisplay } from '../services/firebaseClient';
import { AppNotification } from '../types/models';
import { buildAdminWhatsAppUrl, buildWhatsAppUrl } from '../utils/whatsapp';
import { ChangePasswordModal } from './ChangePasswordModal';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, logout } = useAuth();
  const { clientRequests, openReviewModalForRequest } = useAppStore();
  const { isDark, canToggleDark, toggleTheme } = useTheme();
  const { language, setLanguage } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    const syncNotifs = () => {
      if (currentUser) {
        setNotifications(getNotificationsForUser(currentUser.uid, isAdmin));
      } else {
        setNotifications([]);
      }
    };
    syncNotifs();

    let unsubNotifs: (() => void) | undefined;
    if (currentUser) {
      unsubNotifs = subscribeNotificationsForUser(
        currentUser.uid,
        setNotifications,
        isAdmin
      );
    }

    window.addEventListener('bukata-db-updated', syncNotifs);
    return () => {
      if (unsubNotifs) unsubNotifs();
      window.removeEventListener('bukata-db-updated', syncNotifs);
    };
  }, [currentUser, isAdmin]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navPillClass = (isActive: boolean) =>
    `min-h-[38px] px-3 rounded-xl text-xs sm:text-[13px] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
      isActive
        ? 'bg-white/20 text-white font-bold'
        : 'text-white/85 hover:text-white hover:bg-white/10 font-medium'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 pb-24 lg:pb-8 transition-colors duration-150 overflow-x-hidden">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER NAVIGATION (Charte MS-Bukata #0C74C9)                       */}
      {/* ========================================================================= */}
      <header className="sticky top-0 z-30 bg-[#0C74C9] dark:bg-slate-900 dark:border-b dark:border-slate-800 text-white shadow-sm transition-colors">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Logo */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to={
                currentUser?.role === 'partner'
                  ? '/partenaire'
                  : currentUser?.role === 'admin'
                  ? '/admin'
                  : '/'
              }
              className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
            >
              <span className="w-8 h-8 rounded-xl bg-white text-[#0C74C9] dark:bg-[#0C74C9] dark:text-white text-xs flex items-center justify-center font-extrabold shadow-xs">
                MS
              </span>
              <span>MS-Bukata</span>
            </Link>
            <span className="hidden sm:inline text-xs text-white/80 font-medium border-l border-white/20 pl-2.5 whitespace-nowrap">
              Niamey
            </span>
          </div>

          {/* Dynamic Navigation according to Role (Desktop >= 1024px) */}
          {!currentUser && (
            <nav aria-label="Navigation visiteur" className="hidden lg:flex items-center gap-1">
              <Link to="/" className={navPillClass(location.pathname === '/')}>
                <Home className="w-3.5 h-3.5" />
                <span>Accueil</span>
              </Link>
              <Link to="/services" className={navPillClass(location.pathname === '/services')}>
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Services</span>
              </Link>
              <Link to="/offres" className={navPillClass(location.pathname === '/offres')}>
                <Percent className="w-3.5 h-3.5" />
                <span>Offres</span>
              </Link>
              <Link to="/cgu" className={navPillClass(location.pathname === '/cgu')}>
                <span>CGU</span>
              </Link>
            </nav>
          )}

          {currentUser?.role === 'client' && (
            <nav aria-label="Navigation client" className="hidden lg:flex items-center gap-1">
              <Link to="/" className={navPillClass(location.pathname === '/' || location.pathname === '/accueil')}>
                <Home className="w-3.5 h-3.5" />
                <span>Accueil</span>
              </Link>
              <Link to="/reservations" className={navPillClass(location.pathname === '/reservations')}>
                <CalendarCheck2 className="w-3.5 h-3.5" />
                <span>Réservations</span>
              </Link>
              <Link to="/offres" className={navPillClass(location.pathname === '/offres')}>
                <Percent className="w-3.5 h-3.5" />
                <span>Offres</span>
              </Link>
              <Link to="/client" className={navPillClass(location.pathname === '/client')}>
                <User className="w-3.5 h-3.5" />
                <span>Mon espace</span>
              </Link>
              <Link to="/services" className={navPillClass(location.pathname === '/services')}>
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Services</span>
              </Link>
            </nav>
          )}

          {currentUser?.role === 'partner' && (
            <nav aria-label="Navigation partenaire" className="hidden lg:flex items-center gap-1.5">
              <Link to="/partenaire" className={navPillClass(location.pathname === '/partenaire')}>
                <Briefcase className="w-3.5 h-3.5" />
                <span>Tableau de bord Partenaire</span>
              </Link>
              {(() => {
                const partnerSupportWaUrl = buildAdminWhatsAppUrl(
                  `Bonjour MS-Bukata, je suis ${currentUser.fullName} (partenaire). J'ai une question sur mes missions.`
                );
                if (!partnerSupportWaUrl) return null;
                return (
                  <a
                    href={partnerSupportWaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[38px] px-3 rounded-xl text-xs sm:text-[13px] font-semibold bg-[#FF9800] hover:bg-[#F59E0B] text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Support Plateforme</span>
                  </a>
                );
              })()}
            </nav>
          )}

          {currentUser?.role === 'admin' && (
            <nav aria-label="Navigation administrateur" className="hidden lg:flex items-center gap-1">
              <Link to="/admin" className={navPillClass(location.pathname === '/admin')}>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Console Administrateur</span>
              </Link>
              <Link
                to="/admin/architecture"
                className={navPillClass(location.pathname === '/admin/architecture')}
              >
                <span>Architecture & Règles Spark</span>
              </Link>
            </nav>
          )}

          {/* Right Action Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <OfflineIndicator />
            <PWAInstallButton variant="header" />

            {/* Global Language Selector (FR / EN / HA) */}
            <div className="relative">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'fr' | 'en' | 'ha')}
                className="min-h-[38px] px-2 sm:px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-white/20 bg-white/15 hover:bg-white/25 text-white focus:outline-none cursor-pointer"
                title="Choisir la langue / Language / Harshe"
              >
                <option value="fr" className="text-[#1E293B] bg-white">🇫🇷 FR</option>
                <option value="en" className="text-[#1E293B] bg-white">🇬🇧 EN</option>
                <option value="ha" className="text-[#1E293B] bg-white">🇳🇪 HA</option>
              </select>
            </div>

            {/* Dark Mode Toggle — uniquement pour Administrateur et Partenaire */}
            {canToggleDark && (
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
                title={isDark ? 'Activer le mode clair' : 'Activer le mode sombre'}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-white/20 bg-white/15 hover:bg-white/25 text-white dark:text-amber-300 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span className="hidden xl:inline">{isDark ? 'Clair' : 'Sombre'}</span>
              </button>
            )}

            {/* If Logged In: Notifications Button */}
            {currentUser && (
              <button
                type="button"
                onClick={() => setShowNotifDrawer(true)}
                className="relative min-h-[38px] min-w-[38px] flex items-center justify-center text-white bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl transition-colors cursor-pointer"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF9800] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#0C74C9] dark:ring-slate-900 tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}

            {/* Auth Button or User Account Menu */}
            {!currentUser ? (
              <Link
                to="/connexion"
                className="min-h-[38px] px-3.5 py-2 text-xs font-bold text-white bg-[#FF9800] hover:bg-[#F59E0B] rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-xs"
              >
                <User className="w-3.5 h-3.5" />
                <span>Connexion</span>
              </Link>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 border-l border-white/20">
                <div className="hidden md:block text-right">
                  <div className="text-xs font-bold text-white leading-tight">
                    {currentUser.fullName.split(' ')[0]}
                  </div>
                  <div className="text-[10px] text-white/80 font-mono">
                    {formatNigerPhoneDisplay(currentUser.phone)}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPasswordModal(true)}
                  title="Changer mon mot de passe"
                  aria-label="Changer mon mot de passe"
                  className="hidden sm:inline-flex min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl transition-colors items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Mot de passe</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Se déconnecter"
                  aria-label="Se déconnecter"
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-rose-500/80 border border-white/20 rounded-xl transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Quitter</span>
                </button>
              </div>
            )}

            {/* Mobile/Tablet hamburger toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center text-white bg-white/15 hover:bg-white/25 rounded-xl cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 space-y-2 text-xs font-medium text-[#1E293B] dark:text-slate-200 shadow-sm">
          {!currentUser && (
            <>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 font-semibold hover:text-[#0C74C9]"
              >
                Accueil
              </Link>
              <Link
                to="/services"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 hover:text-[#0C74C9]"
              >
                Nos services ou filières
              </Link>
              <Link
                to="/offres"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 hover:text-[#0C74C9]"
              >
                Offres & promotions
              </Link>
              <Link
                to="/cgu"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 hover:text-[#0C74C9]"
              >
                CGU & Charte
              </Link>
              <div className="pt-2 border-t border-slate-100">
                <Link
                  to="/connexion"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block py-2.5 text-center bg-[#0C74C9] text-white rounded-xl font-bold"
                >
                  Connexion (+227)
                </Link>
              </div>
            </>
          )}

          {currentUser?.role === 'client' && (
            <>
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-[#1E293B] hover:text-[#0C74C9] font-semibold"
              >
                Accueil & Catalogue
              </Link>
              <Link
                to="/reservations"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-[#64748B] hover:text-[#0C74C9]"
              >
                Mes Réservations & Panier
              </Link>
              <Link
                to="/client"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 font-bold text-[#0C74C9]"
              >
                Mon Espace Client
              </Link>
              <Link
                to="/services"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-[#64748B] hover:text-[#0C74C9]"
              >
                Toutes les filières
              </Link>
              <Link
                to="/cgu"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-[#64748B] hover:text-[#0C74C9]"
              >
                CGU & Charte
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowPasswordModal(true);
                }}
                className="w-full text-left py-2 text-[#1E293B] hover:text-[#0C74C9] font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#0C74C9]" />
                <span>Changer mon mot de passe</span>
              </button>
              <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
                <span className="text-[#64748B] font-mono">
                  {formatNigerPhoneDisplay(currentUser.phone)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-rose-600 font-bold cursor-pointer"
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
                className="block py-2 font-bold text-[#0C74C9] dark:text-sky-400"
              >
                Tableau de bord Partenaire
              </Link>
              {(() => {
                const partnerSupportWaUrl = buildAdminWhatsAppUrl(
                  `Bonjour MS-Bukata, je suis ${currentUser.fullName} (partenaire). J'ai une question sur mes missions.`
                );
                if (!partnerSupportWaUrl) return null;
                return (
                  <a
                    href={partnerSupportWaUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2 text-[#0C74C9] dark:text-sky-400 font-semibold flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Support WhatsApp MS-Bukata</span>
                  </a>
                );
              })()}
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full text-left py-2 text-[#1E293B] dark:text-amber-300 font-medium flex items-center gap-1.5 cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowPasswordModal(true);
                }}
                className="w-full text-left py-2 text-[#1E293B] dark:text-slate-200 hover:text-[#0C74C9] font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#0C74C9]" />
                <span>Changer mon mot de passe</span>
              </button>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <span className="text-[#64748B] dark:text-slate-400 font-mono">
                  {formatNigerPhoneDisplay(currentUser.phone)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-rose-600 dark:text-rose-400 font-bold cursor-pointer"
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
                className="block py-2 font-bold text-[#0C74C9] dark:text-sky-400"
              >
                Console Administrateur
              </Link>
              <Link
                to="/admin/architecture"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-[#64748B] dark:text-slate-300"
              >
                Architecture & Règles Spark
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full text-left py-2 text-[#1E293B] dark:text-amber-300 font-medium flex items-center gap-1.5 cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowPasswordModal(true);
                }}
                className="w-full text-left py-2 text-[#1E293B] dark:text-slate-200 hover:text-[#0C74C9] font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#0C74C9]" />
                <span>Changer mon mot de passe</span>
              </button>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <span className="text-[#64748B] dark:text-slate-400">Admin MS</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                  className="text-rose-600 dark:text-rose-400 font-bold cursor-pointer"
                >
                  Déconnexion
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {children}
      </main>

      {/* ========================================================================= */}
      {/* 2. PUBLIC FOOTER                                                          */}
      {/* ========================================================================= */}
      <footer className="mt-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-10 px-4 sm:px-8 text-xs text-[#64748B] dark:text-slate-400 transition-colors">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-2 md:col-span-2">
            <div className="font-display text-base font-bold text-[#1E293B] dark:text-slate-100 flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#0C74C9] text-white text-[10px] font-extrabold flex items-center justify-center">
                MS
              </span>
              <span>MS-Bukata · Services Vérifiés</span>
            </div>
            <p className="text-[#64748B] dark:text-slate-400 max-w-md leading-relaxed">
              Plateforme de mise en relation entre clients et professionnels certifiés à
              Niamey (République du Niger) : informatique, bâtiment, énergie, tutorat,
              maison, automobile et événementiel.
            </p>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono pt-1">
              Plateau, Commune I, Niamey · Développé avec excellence pour le Niger
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-bold text-[#1E293B] dark:text-slate-200 uppercase tracking-wider text-[11px]">
              Catégories de services
            </div>
            <ul className="space-y-1.5 text-[#64748B] dark:text-slate-400">
              <li>
                <Link to="/services?categorie=tech_digital" className="hover:text-[#0C74C9] dark:hover:text-white">
                  Informatique &amp; Numérique
                </Link>
              </li>
              <li>
                <Link to="/services?categorie=home_building" className="hover:text-[#0C74C9] dark:hover:text-white">
                  Bâtiment, Énergie &amp; Dépannage
                </Link>
              </li>
              <li>
                <Link to="/services?categorie=education_training" className="hover:text-[#0C74C9] dark:hover:text-white">
                  Éducation &amp; Formation
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-[#0C74C9] dark:hover:text-white font-semibold text-[#0C74C9] dark:text-sky-400">
                  Voir tous nos services ou filières
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="font-bold text-[#1E293B] dark:text-slate-200 uppercase tracking-wider text-[11px]">
              Informations
            </div>
            <ul className="space-y-1.5 text-[#64748B] dark:text-slate-400">
              <li>
                <Link to="/" className="hover:text-[#0C74C9] dark:hover:text-white">
                  Accueil
                </Link>
              </li>
              <li>
                <Link to="/offres" className="hover:text-[#0C74C9] dark:hover:text-white">
                  Offres actuelles
                </Link>
              </li>
              <li>
                <Link to="/cgu" className="hover:text-[#0C74C9] dark:hover:text-white">
                  Conditions Générales (CGU)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-8 mt-8 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-[#64748B] dark:text-slate-400">
          <div>© {new Date().getFullYear()} MS-Bukata Niamey. Tous droits réservés.</div>
          <div className="flex items-center gap-4">
            <span>PWA certifiée hors-ligne</span>
            <span>·</span>
            <span>Sécurité Firestore</span>
          </div>
        </div>
      </footer>

      {/* ========================================================================= */}
      {/* 2B. MOBILE/TABLET BOTTOM NAVIGATION (< 1024px) — Charte #0C74C9           */}
      {/* ========================================================================= */}
      {(!currentUser || currentUser.role === 'client') && (
        <nav
          aria-label="Navigation mobile"
          className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-[#0C74C9] text-white h-[64px] border-t border-white/10 shadow-[0_-4px_20px_rgba(12,116,201,0.18)]"
        >
          <div className="grid grid-cols-4 h-full items-center px-1">
            <Link
              to="/"
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                location.pathname === '/' || location.pathname === '/accueil'
                  ? 'text-white font-bold'
                  : 'text-white/75 hover:text-white font-medium'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Accueil</span>
            </Link>

            <Link
              to="/reservations"
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                location.pathname === '/reservations'
                  ? 'text-white font-bold'
                  : 'text-white/75 hover:text-white font-medium'
              }`}
            >
              <CalendarCheck2 className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Réservations</span>
            </Link>

            <Link
              to="/offres"
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                location.pathname === '/offres'
                  ? 'text-white font-bold'
                  : 'text-white/75 hover:text-white font-medium'
              }`}
            >
              <Percent className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Offres</span>
            </Link>

            <Link
              to={currentUser?.role === 'client' ? '/client' : '/services'}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                location.pathname === '/client' || location.pathname === '/services'
                  ? 'text-white font-bold'
                  : 'text-white/75 hover:text-white font-medium'
              }`}
            >
              {currentUser?.role === 'client' ? (
                <User className="w-5 h-5" />
              ) : (
                <LayoutGrid className="w-5 h-5" />
              )}
              <span className="text-[11px] leading-none whitespace-nowrap">
                {currentUser?.role === 'client' ? 'Mon espace' : 'Services'}
              </span>
            </Link>
          </div>
        </nav>
      )}

      {currentUser?.role === 'partner' && (
        <nav
          aria-label="Navigation mobile partenaire"
          className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-[#0C74C9] dark:bg-slate-900 text-white h-[64px] border-t border-white/10 dark:border-slate-800 shadow-[0_-4px_20px_rgba(12,116,201,0.18)]"
        >
          <div className="grid grid-cols-4 h-full items-center px-1">
            <Link
              to="/partenaire"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-white font-bold"
            >
              <Briefcase className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Tableau</span>
            </Link>

            <button
              type="button"
              onClick={() => setShowNotifDrawer(true)}
              className="relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-white/85 hover:text-white font-medium cursor-pointer"
            >
              <div className="relative">
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF9800] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-none whitespace-nowrap">Alertes</span>
            </button>

            {(() => {
              const partnerSupportWaUrl = buildAdminWhatsAppUrl(
                `Bonjour MS-Bukata, je suis ${currentUser.fullName} (partenaire). J'ai une question sur mes missions.`
              );
              if (!partnerSupportWaUrl) return null;
              return (
                <a
                  href={partnerSupportWaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-white/85 hover:text-white font-medium"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span className="text-[11px] leading-none whitespace-nowrap">Support</span>
                </a>
              );
            })()}

            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-white/85 hover:text-white font-medium cursor-pointer"
            >
              <KeyRound className="w-5 h-5" />
              <span className="text-[11px] leading-none whitespace-nowrap">Sécurité</span>
            </button>
          </div>
        </nav>
      )}

      {/* ========================================================================= */}
      {/* 3. NOTIFICATION DRAWER                                                    */}
      {/* ========================================================================= */}
      {showNotifDrawer && currentUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 dark:bg-slate-950/70 backdrop-blur-xs flex justify-end">
          <div className="bg-white dark:bg-slate-900 w-full max-w-sm h-full shadow-2xl p-5 flex flex-col justify-between border-l border-slate-200 dark:border-slate-800">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#0C74C9] dark:text-sky-400" />
                  <span className="font-display font-bold text-sm text-[#1E293B] dark:text-slate-100">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span className="text-[10px] bg-[#FF9800] text-white font-bold px-1.5 py-0.5 rounded-full tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNotifDrawer(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead(currentUser.uid, isAdmin)}
                  className="text-xs text-[#0C74C9] dark:text-sky-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Tout marquer comme lu</span>
                </button>
              )}

              <div className="space-y-2 overflow-y-auto max-h-[70vh] pr-1">
                {notifications.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-slate-400 py-6 text-center italic">
                    Aucune notification pour le moment.
                  </p>
                ) : (
                  notifications.map((n) => {
                    const linkedClientReq =
                      currentUser.role === 'client' && n.requestId
                        ? clientRequests.find((r) => r.id === n.requestId)
                        : undefined;
                    const canClientRate = Boolean(
                      linkedClientReq &&
                        linkedClientReq.status === 'terminee' &&
                        !linkedClientReq.hasReview
                    );
                    const alreadyClientRated = Boolean(
                      linkedClientReq &&
                        linkedClientReq.status === 'terminee' &&
                        linkedClientReq.hasReview
                    );

                    return (
                      <div
                        key={n.id}
                        onClick={() => markNotificationRead(currentUser.uid, n.id, isAdmin)}
                        className={`p-3 rounded-xl border text-xs space-y-2 transition-colors cursor-pointer ${
                          n.read
                            ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-[#64748B] dark:text-slate-300'
                            : 'bg-[#EBF4FF] dark:bg-sky-950/40 border-[#0C74C9]/30 dark:border-sky-800 text-[#1E293B] dark:text-slate-100 font-medium'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1E293B] dark:text-slate-100">{n.title}</span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono shrink-0">
                            {new Date(n.createdAt).toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-[#64748B] dark:text-slate-300 leading-relaxed text-[11px]">{n.message}</p>

                        {canClientRate && linkedClientReq && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowNotifDrawer(false);
                              openReviewModalForRequest(linkedClientReq.id, n.id);
                            }}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-[#FF9800] hover:bg-[#F59E0B] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Star className="w-3 h-3 fill-white" />
                            <span>Évaluer le service</span>
                          </button>
                        )}

                        {alreadyClientRated && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Évaluation publiée</span>
                          </span>
                        )}

                        {isAdmin && (n.requestId || n.whatsappPhone) && (
                          <div className="flex items-center flex-wrap gap-1.5 pt-1">
                            {n.requestId && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void markNotificationRead(currentUser.uid, n.id, true);
                                  setShowNotifDrawer(false);
                                  navigate(`/admin?tab=notifications&requestId=${encodeURIComponent(n.requestId!)}`);
                                }}
                                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#0C74C9] hover:bg-[#0072CE] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Alerter le prestataire
                              </button>
                            )}
                            {n.whatsappPhone && (
                              <a
                                href={buildWhatsAppUrl(
                                  n.whatsappPhone,
                                  n.whatsappPreFilledText || n.message
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="min-h-[30px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowNotifDrawer(false)}
              className="w-full min-h-[42px] px-4 py-2 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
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
