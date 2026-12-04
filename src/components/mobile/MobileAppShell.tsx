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

export const MobileAppShell: React.FC = () => {
  const { activeTab, setActiveTab } = useAppStore();
  const location = useLocation();

  useEffect(() => {
    if (location.pathname === '/reservations') {
      setActiveTab('reservations');
    } else if (location.pathname === '/offres') {
      setActiveTab('offres');
    } else if (location.pathname === '/accueil') {
      setActiveTab('accueil');
    }
  }, [location.pathname, setActiveTab]);

  return (
    <div className="min-h-screen w-full bg-white flex flex-col overflow-x-hidden">
      <Header />

      <main className="flex-1 w-full">
        {activeTab === 'accueil' && <HomeScreen />}
        {activeTab === 'reservations' && <BookingsScreen />}
        {activeTab === 'offres' && <OffersScreen />}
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
