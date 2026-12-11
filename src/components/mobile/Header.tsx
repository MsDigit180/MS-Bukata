import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarCheck2,
  ChevronRight,
  Home,
  LayoutGrid,
  MapPin,
  Percent,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';

const TAB_ROUTES = ['/', '/accueil', '/reservations', '/offres'];

export const Header: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isOnTabRoute = TAB_ROUTES.includes(location.pathname);

  const {
    activeTab,
    setActiveTab,
    isMoreOpen,
    setIsMoreOpen,
    setActiveMoreSection,
    selectedLocation,
    setIsLocationPickerOpen,
    unreadNotificationsCount,
    setIsNotificationsOpen,
    searchQuery,
    setSearchQuery,
    cartTotalCount,
    setIsCartDrawerOpen,
  } = useAppStore();

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (location.pathname === '/client') {
      document.getElementById('client-services-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      return;
    }
    if (location.pathname === '/services') {
      document.getElementById('catalog-services-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      return;
    }
    if (!isOnTabRoute || activeTab !== 'accueil') {
      setActiveTab('accueil');
      if (!isOnTabRoute) navigate('/');
      window.setTimeout(() => {
        document.getElementById('all-services-section')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 80);
    } else {
      document.getElementById('all-services-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  const handleDesktopNav = (tab: 'accueil' | 'reservations' | 'offres') => {
    setIsMoreOpen(false);
    setActiveMoreSection(null);
    setActiveTab(tab);
    if (!isOnTabRoute) {
      navigate(tab === 'accueil' ? '/' : `/${tab}`);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[#0C74C9] text-white shrink-0 shadow-sm">
      {/* =====================================================================
          VUE ORDINATEUR (>= 1024px) : Navigation supérieure unifiée
         ===================================================================== */}
      <div className="hidden lg:flex max-w-7xl mx-auto px-6 xl:px-8 h-[72px] items-center justify-between gap-5">
        {/* Gauche : Sélecteur de localisation « Services à ... » */}
        <button
          type="button"
          onClick={() => setIsLocationPickerOpen(true)}
          className="min-h-[44px] flex items-center gap-2.5 text-left group cursor-pointer shrink-0 whitespace-nowrap"
          aria-label="Choisir la localisation des services"
        >
          <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-white/80 leading-tight">
              Services à
            </div>
            <div className="flex items-center gap-1 text-sm font-bold text-white leading-tight mt-0.5">
              <span className="truncate max-w-[160px]">
                {selectedLocation || 'Choisir une localisation'}
              </span>
              <ChevronRight className="w-4 h-4 text-white/90 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>
        </button>

        {/* Centre : Barre de recherche arrondie */}
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          className="flex-1 max-w-md bg-white rounded-full p-1 pl-4 shadow-sm flex items-center gap-2"
        >
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (isOnTabRoute && activeTab !== 'accueil' && e.target.value.trim()) {
                setActiveTab('accueil');
              }
            }}
            placeholder="Rechercher des services..."
            aria-label="Rechercher des services"
            className="flex-1 text-[13px] text-[#1E293B] placeholder:text-[#64748B] bg-transparent focus:outline-none min-w-0"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Effacer la recherche"
              className="w-7 h-7 rounded-full text-slate-400 hover:text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="submit"
            aria-label="Lancer la recherche"
            className="w-9 h-9 rounded-full bg-[#0C74C9] hover:bg-[#0072CE] active:scale-95 text-white flex items-center justify-center shrink-0 transition-all cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>

        {/* Liens de navigation principale */}
        <nav aria-label="Navigation principale ordinateur" className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => handleDesktopNav('accueil')}
            className={`min-h-[40px] px-3 rounded-xl text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnTabRoute && activeTab === 'accueil' && !isMoreOpen
                ? 'bg-white/20 text-white font-bold'
                : 'text-white/85 hover:text-white hover:bg-white/10 font-medium'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Accueil</span>
          </button>

          <button
            type="button"
            onClick={() => handleDesktopNav('reservations')}
            className={`min-h-[40px] px-3 rounded-xl text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnTabRoute && activeTab === 'reservations' && !isMoreOpen
                ? 'bg-white/20 text-white font-bold'
                : 'text-white/85 hover:text-white hover:bg-white/10 font-medium'
            }`}
          >
            <CalendarCheck2 className="w-4 h-4 shrink-0" />
            <span>Réservations</span>
          </button>

          <button
            type="button"
            onClick={() => handleDesktopNav('offres')}
            className={`min-h-[40px] px-3 rounded-xl text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnTabRoute && activeTab === 'offres' && !isMoreOpen
                ? 'bg-white/20 text-white font-bold'
                : 'text-white/85 hover:text-white hover:bg-white/10 font-medium'
            }`}
          >
            <Percent className="w-4 h-4 shrink-0" />
            <span>Offres</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMoreOpen(!isMoreOpen)}
            className={`min-h-[40px] px-3 rounded-xl text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isMoreOpen
                ? 'bg-white/20 text-white font-bold'
                : 'text-white/85 hover:text-white hover:bg-white/10 font-medium'
            }`}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            <span>Plus</span>
          </button>
        </nav>

        {/* Droite : Notifications + Bouton Panier Orange (ouvre le Drawer droit) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsNotificationsOpen(true)}
            aria-label="Ouvrir les notifications"
            className="relative min-h-[42px] min-w-[42px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF9800] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#0C74C9] tabular-nums">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(true)}
            aria-label={`Ouvrir le panier (${cartTotalCount} service${cartTotalCount > 1 ? 's' : ''})`}
            className="min-h-[42px] px-4 rounded-full bg-[#FF9800] hover:bg-[#F59E0B] active:scale-[0.98] text-white text-sm font-bold flex items-center gap-2 shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4 shrink-0" />
            <span>Panier</span>
            <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-white text-[#FF9800] text-xs font-bold flex items-center justify-center tabular-nums">
              {cartTotalCount > 99 ? '99+' : cartTotalCount}
            </span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          VUE MOBILE & TABLETTE (< 1024px) : Header fidèle aux captures
         ===================================================================== */}
      <div className="lg:hidden">
        {isOnTabRoute && (activeTab === 'offres' || activeTab === 'reservations') ? (
          <div className="max-w-7xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between">
            <div className="w-10" aria-hidden="true" />
            <h1 className="font-display text-base font-bold tracking-tight text-white">
              {activeTab === 'offres' ? 'Offres' : 'Réservations'}
            </h1>
            <button
              type="button"
              onClick={() => setIsNotificationsOpen(true)}
              aria-label="Notifications"
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-end text-white/95 hover:text-white cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-2 right-0 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF9800] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#0C74C9] tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto pt-3.5 pb-4 px-4 sm:px-6 space-y-3 rounded-b-[22px]">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIsLocationPickerOpen(true)}
                className="min-h-[44px] flex items-center gap-2.5 text-left group cursor-pointer min-w-0"
                aria-label="Choisir la localisation des services"
              >
                <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-white/80 leading-tight">
                    Services à
                  </div>
                  <div className="flex items-center gap-1 text-sm font-bold text-white leading-tight mt-0.5">
                    <span className="truncate max-w-[180px] sm:max-w-xs">
                      {selectedLocation || 'Choisir une localisation'}
                    </span>
                    <ChevronRight className="w-4 h-4 text-white/90 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsNotificationsOpen(true)}
                aria-label="Ouvrir les notifications"
                className="relative min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF9800] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#0C74C9] tabular-nums">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              role="search"
              className="bg-white rounded-full p-1 pl-4 shadow-sm flex items-center gap-2"
            >
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher des services..."
                aria-label="Rechercher des services"
                className="flex-1 text-[13px] text-[#1E293B] placeholder:text-[#64748B] bg-transparent focus:outline-none min-w-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Lancer la recherche"
                className="w-10 h-10 rounded-full bg-[#0C74C9] hover:bg-[#0072CE] active:scale-95 text-white flex items-center justify-center shrink-0 transition-all cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </header>
  );
};
