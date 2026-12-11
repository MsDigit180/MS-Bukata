import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppStore } from '../../context/AppStoreContext';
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
