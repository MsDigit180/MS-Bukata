import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Briefcase } from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { useAuth } from '../../context/AuthContext';
import { OfflineIndicator } from '../PWAInstallButton';
import { BookingsScreen } from './BookingsScreen';
import { BottomNav } from './BottomNav';
import { CartDrawer } from './CartDrawer';
import { Header } from './Header';
import { HomeScreen } from './HomeScreen';
import { MobileOverlays } from './MobileOverlays';
import { MoreSectionModal } from './MoreSectionModal';
import { MoreSheet } from './MoreSheet';
import { OffersScreen } from './OffersScreen';

interface MobileAppShellProps {
  children?: React.ReactNode;
}

export const MobileAppShell: React.FC<MobileAppShellProps> = ({ children }) => {
  const { activeTab, setActiveTab, setBookingsSubTab, cartTotalCount } = useAppStore();
  const { currentUser } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (location.pathname === '/reservations') {
      setActiveTab('reservations');
      if (cartTotalCount > 0) {
        setBookingsSubTab('panier');
      }
    } else if (location.pathname === '/offres') {
      setActiveTab('offres');
    } else if (location.pathname === '/accueil') {
      setActiveTab('accueil');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.key]);

  return (
    <div className="min-h-screen w-full bg-white flex flex-col overflow-x-hidden">
      <Header />

      {(currentUser?.role === 'partner' || currentUser?.role === 'admin') && (
        <div className="bg-[#EBF4FF] border-b border-[#0C74C9]/20 px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#1E293B] font-medium min-w-0">
              <Briefcase className="w-4 h-4 text-[#0C74C9] shrink-0" />
              <span className="truncate">
                {currentUser.role === 'partner'
                  ? `Connecté en tant que Partenaire (${currentUser.fullName})`
                  : `Connecté en tant qu’Administrateur (${currentUser.fullName})`}
              </span>
            </div>
            <Link
              to={currentUser.role === 'partner' ? '/partenaire' : '/admin'}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0C74C9] hover:bg-[#0072CE] text-white font-bold shrink-0 transition-colors"
            >
              <span>Mon tableau de bord</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      <main className="flex-1 w-full">
        {children ?? (
          <>
            {activeTab === 'accueil' && <HomeScreen />}
            {activeTab === 'reservations' && <BookingsScreen />}
            {activeTab === 'offres' && <OffersScreen />}
          </>
        )}
      </main>

      <BottomNav />
      <CartDrawer />
      <MoreSheet />
      <MoreSectionModal />
      <MobileOverlays />
      <OfflineIndicator />
    </div>
  );
};
