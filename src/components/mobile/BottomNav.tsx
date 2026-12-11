import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarCheck2,
  Home,
  LayoutGrid,
  Percent,
  Plus,
  ShoppingCart,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';

const TAB_ROUTES = ['/', '/accueil', '/reservations', '/offres'];

export const CartFab: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isOnTabRoute = TAB_ROUTES.includes(location.pathname);
  const { cartTotalCount, setActiveTab, setBookingsSubTab, setIsMoreOpen } = useAppStore();

  const handleClick = () => {
    setIsMoreOpen(false);
    setActiveTab('reservations');
    setBookingsSubTab('panier');
    if (!isOnTabRoute) {
      navigate('/reservations');
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Ouvrir le panier (${cartTotalCount} service${cartTotalCount > 1 ? 's' : ''})`}
      className="absolute left-1/2 -translate-x-1/2 -top-6 z-40 w-14 h-14 rounded-full bg-[#FF9800] hover:bg-[#F59E0B] active:scale-95 text-white shadow-[0_6px_20px_rgba(255,152,0,0.45)] ring-4 ring-white flex items-center justify-center transition-transform cursor-pointer"
    >
      <div className="relative flex items-center justify-center">
        <ShoppingCart className="w-6 h-6 stroke-[2.2]" />
        {cartTotalCount === 0 && (
          <Plus className="w-3 h-3 stroke-[3] absolute -top-1.5 -right-2 bg-white text-[#FF9800] rounded-full p-0.5" />
        )}
      </div>
      {cartTotalCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#0C74C9] text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white tabular-nums">
          {cartTotalCount > 99 ? '99+' : cartTotalCount}
        </span>
      )}
    </button>
  );
};

export const BottomNav: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isOnTabRoute = TAB_ROUTES.includes(location.pathname);

  const {
    activeTab,
    setActiveTab,
    isMoreOpen,
    setIsMoreOpen,
    setActiveMoreSection,
  } = useAppStore();

  const handleNav = (tab: 'accueil' | 'reservations' | 'offres') => {
    setIsMoreOpen(false);
    setActiveMoreSection(null);
    setActiveTab(tab);
    if (!isOnTabRoute) {
      navigate(tab === 'accueil' ? '/' : `/${tab}`);
    }
  };

  return (
    <nav
      aria-label="Navigation principale"
      className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-[#0C74C9] text-white h-[64px] border-t border-white/10 shadow-[0_-4px_20px_rgba(12,116,201,0.18)]"
    >
      <CartFab />

      <div className="grid grid-cols-5 h-full items-center px-1">
        {/* 1. Accueil */}
        <button
          type="button"
          onClick={() => handleNav('accueil')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isOnTabRoute && activeTab === 'accueil' && !isMoreOpen
              ? 'text-white font-bold'
              : 'text-white/75 hover:text-white font-medium'
          }`}
        >
          <Home
            className="w-5 h-5"
            strokeWidth={isOnTabRoute && activeTab === 'accueil' && !isMoreOpen ? 2.4 : 1.9}
          />
          <span className="text-[11px] leading-none whitespace-nowrap">Accueil</span>
        </button>

        {/* 2. Réservations */}
        <button
          type="button"
          onClick={() => handleNav('reservations')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isOnTabRoute && activeTab === 'reservations' && !isMoreOpen
              ? 'text-white font-bold'
              : 'text-white/75 hover:text-white font-medium'
          }`}
        >
          <CalendarCheck2
            className="w-5 h-5"
            strokeWidth={isOnTabRoute && activeTab === 'reservations' && !isMoreOpen ? 2.4 : 1.9}
          />
          <span className="text-[11px] leading-none whitespace-nowrap">Réservations</span>
        </button>

        {/* Espace central réservé au CartFab */}
        <div aria-hidden="true" className="pointer-events-none" />

        {/* 3. Offres */}
        <button
          type="button"
          onClick={() => handleNav('offres')}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isOnTabRoute && activeTab === 'offres' && !isMoreOpen
              ? 'text-white font-bold'
              : 'text-white/75 hover:text-white font-medium'
          }`}
        >
          <Percent
            className="w-5 h-5"
            strokeWidth={isOnTabRoute && activeTab === 'offres' && !isMoreOpen ? 2.4 : 1.9}
          />
          <span className="text-[11px] leading-none whitespace-nowrap">Offres</span>
        </button>

        {/* 4. Plus */}
        <button
          type="button"
          onClick={() => setIsMoreOpen(!isMoreOpen)}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isMoreOpen ? 'text-white font-bold' : 'text-white/75 hover:text-white font-medium'
          }`}
        >
          <LayoutGrid className="w-5 h-5" strokeWidth={isMoreOpen ? 2.4 : 1.9} />
          <span className="text-[11px] leading-none whitespace-nowrap">Plus</span>
        </button>
      </div>
    </nav>
  );
};
