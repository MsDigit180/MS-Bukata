import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck2, Lock, ShoppingCart, X } from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { useAuth } from '../../context/AuthContext';
import { CartCheckoutPanel } from './CartCheckoutPanel';

export const CartDrawer: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, firebaseUser } = useAuth();
  const isAuthenticated = Boolean(currentUser && firebaseUser);

  const {
    isCartDrawerOpen,
    setIsCartDrawerOpen,
    cartTotalCount,
    bookings,
    setActiveTab,
    setBookingsSubTab,
  } = useAppStore();

  useEffect(() => {
    if (!isCartDrawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCartDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isCartDrawerOpen, setIsCartDrawerOpen]);

  if (!isCartDrawerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Panier et validation de réservation"
    >
      {/* Backdrop */}
      <div
        onClick={() => setIsCartDrawerOpen(false)}
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        <div className="bg-[#0C74C9] text-white px-5 h-16 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#FF9800] text-white flex items-center justify-center shrink-0 shadow-xs">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold leading-tight truncate">
                Mon Panier
              </h2>
              <p className="text-[11px] text-white/85 tabular-nums">
                {cartTotalCount} service{cartTotalCount > 1 ? 's' : ''} sélectionné
                {cartTotalCount > 1 ? 's' : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(false)}
            aria-label="Fermer le panier"
            className="min-h-[40px] min-w-[40px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <CartCheckoutPanel
            layout="drawer"
            onExploreServices={() => {
              setIsCartDrawerOpen(false);
              setActiveTab('accueil');
              navigate('/');
            }}
            onBookingCompleted={() => {
              setIsCartDrawerOpen(false);
              setActiveTab('reservations');
              setBookingsSubTab('historique');
              navigate('/reservations');
            }}
          />
        </div>

        <div className="border-t border-slate-100 bg-[#F2F6FA] px-5 py-3 flex items-center justify-between shrink-0">
          {isAuthenticated ? (
            <>
              <span className="text-xs text-[#64748B] tabular-nums">
                {bookings.length} réservation{bookings.length > 1 ? 's' : ''} enregistrée
                {bookings.length > 1 ? 's' : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsCartDrawerOpen(false);
                  setActiveTab('reservations');
                  setBookingsSubTab('historique');
                  navigate('/reservations');
                }}
                className="text-xs font-bold text-[#0C74C9] hover:underline flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarCheck2 className="w-4 h-4" />
                <span>Voir mes réservations</span>
              </button>
            </>
          ) : (
            <>
              <span className="text-xs text-[#64748B] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#0C74C9]" />
                <span>Compte requis pour valider</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsCartDrawerOpen(false);
                  navigate('/connexion', { state: { from: '/reservations' } });
                }}
                className="text-xs font-bold text-[#0C74C9] hover:underline cursor-pointer"
              >
                Se connecter
              </button>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
