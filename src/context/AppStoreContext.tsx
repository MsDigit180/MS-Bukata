import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  DEMO_OFFERS,
  DemoOffer,
  MOBILE_SERVICES,
  MobileCategoryId,
  MobileServiceItem,
} from '../data/mobileCatalog';
import {
  createServiceRequest,
  getNotificationsForUser,
  getReviewsForPartner,
  getVisiblePartnersForClient,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotificationsForUser,
} from '../services/dataService';
import { AppNotification, NIAMEY_ZONES, UrgencyLevel } from '../types/models';

export type AppTab = 'accueil' | 'reservations' | 'offres';
export type BookingsSubTab = 'panier' | 'historique';
export type MoreSectionId =
  | 'profil'
  | 'inbox'
  | 'langue'
  | 'parametres'
  | 'coupons'
  | 'favoris'
  | 'about'
  | 'support'
  | 'privacy'
  | 'terms';

export interface CartItem {
  serviceId: string;
  quantity: number;
}

export interface LocalBookingItem {
  serviceId: string;
  title: string;
  priceFcfa: number;
  quantity: number;
}

export interface LocalBooking {
  id: string;
  createdAt: string;
  status: 'en_attente' | 'confirmee' | 'en_cours' | 'terminee' | 'annulee';
  location: string;
  urgency: UrgencyLevel;
  note: string;
  contactPhone: string;
  items: LocalBookingItem[];
  subtotalFcfa: number;
  discountFcfa: number;
  totalFcfa: number;
  couponCode?: string;
  rating?: number;
  reviewComment?: string;
}

export interface AppLocalNotification {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

interface AppStoreContextValue {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  bookingsSubTab: BookingsSubTab;
  setBookingsSubTab: (sub: BookingsSubTab) => void;
  isMoreOpen: boolean;
  setIsMoreOpen: (open: boolean) => void;
  activeMoreSection: MoreSectionId | null;
  setActiveMoreSection: (sec: MoreSectionId | null) => void;
  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;

  selectedLocation: string;
  setSelectedLocation: (loc: string) => void;
  isLocationPickerOpen: boolean;
  setIsLocationPickerOpen: (open: boolean) => void;
  detectUserLocation: () => Promise<string>;
  detectingLocation: boolean;

  isNotificationsOpen: boolean;
  setIsNotificationsOpen: (open: boolean) => void;
  notifications: AppLocalNotification[];
  unreadNotificationsCount: number;
  markAllLocalNotifsRead: () => void;
  markLocalNotifRead: (id: string) => void;

  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategoryId: MobileCategoryId | 'all';
  setSelectedCategoryId: (cat: MobileCategoryId | 'all') => void;
  showAllCategoriesGrid: boolean;
  setShowAllCategoriesGrid: (v: boolean) => void;

  servicesCatalog: MobileServiceItem[];
  selectedServiceDetail: MobileServiceItem | null;
  setSelectedServiceDetail: (svc: MobileServiceItem | null) => void;

  cart: CartItem[];
  addToCart: (serviceId: string) => void;
  decrementCartItem: (serviceId: string) => void;
  removeFromCart: (serviceId: string) => void;
  clearCart: () => void;
  cartTotalCount: number;
  cartSubtotalFcfa: number;
  cartDiscountFcfa: number;
  cartFinalTotalFcfa: number;

  appliedCoupon: DemoOffer | null;
  applyCouponCode: (code: string) => { ok: boolean; message: string };
  removeCoupon: () => void;
  showDemoOffers: boolean;
  setShowDemoOffers: (v: boolean) => void;

  bookings: LocalBooking[];
  placeBooking: (params: {
    location: string;
    urgency: UrgencyLevel;
    note: string;
    contactPhone: string;
  }) => Promise<LocalBooking>;
  cancelBooking: (id: string) => void;
  rateBooking: (id: string, rating: number, comment: string) => void;

  favorites: string[];
  toggleFavorite: (serviceId: string) => void;

  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppStoreContext = createContext<AppStoreContextValue | undefined>(undefined);

const STORAGE_CART_KEY = 'msbukata_cart_v3';
const STORAGE_BOOKINGS_KEY = 'msbukata_bookings_v3';
const STORAGE_FAVORITES_KEY = 'msbukata_favorites_v3';
const STORAGE_LOCATION_KEY = 'msbukata_location_v3';
const STORAGE_NOTIFS_KEY = 'msbukata_notifs_v3';

const INITIAL_NOTIFICATIONS: AppLocalNotification[] = [
  {
    id: 'notif-welcome-1',
    title: 'Bienvenue sur MS-Bukata',
    message: 'Commandez des services vérifiés à Niamey avec tarifs transparents en FCFA.',
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    read: false,
  },
  {
    id: 'notif-info-2',
    title: 'Couverture Niamey Communes I à V',
    message: 'Nos artisans interviennent au Plateau, Kouara Kano, Yantala, Lazaret et Rive Droite.',
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    read: true,
  },
];

export const AppStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, firebaseUser } = useAuth();

  const [activeTab, setActiveTab] = useState<AppTab>('accueil');
  const [bookingsSubTab, setBookingsSubTab] = useState<BookingsSubTab>('panier');
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [activeMoreSection, setActiveMoreSection] = useState<MoreSectionId | null>(null);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);

  const [selectedLocation, setSelectedLocationState] = useState<string>(() => {
    return localStorage.getItem(STORAGE_LOCATION_KEY) || 'Niamey';
  });
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);

  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [localNotifs, setLocalNotifs] = useState<AppLocalNotification[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_NOTIFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppLocalNotification[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_NOTIFICATIONS;
  });
  const [firestoreNotifs, setFirestoreNotifs] = useState<AppNotification[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<MobileCategoryId | 'all'>('all');
  const [showAllCategoriesGrid, setShowAllCategoriesGrid] = useState(false);
  const [selectedServiceDetail, setSelectedServiceDetail] = useState<MobileServiceItem | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [bookings, setBookings] = useState<LocalBooking[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_BOOKINGS_KEY);
      return raw ? (JSON.parse(raw) as LocalBooking[]) : [];
    } catch {
      return [];
    }
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FAVORITES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [appliedCoupon, setAppliedCoupon] = useState<DemoOffer | null>(null);
  const [showDemoOffers, setShowDemoOffers] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(bookings));
  }, [bookings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem(STORAGE_NOTIFS_KEY, JSON.stringify(localNotifs));
  }, [localNotifs]);

  useEffect(() => {
    if (!currentUser) {
      setFirestoreNotifs([]);
      return;
    }
    setFirestoreNotifs(getNotificationsForUser(currentUser.uid));
    const unsub = subscribeNotificationsForUser(currentUser.uid, setFirestoreNotifs);
    return () => unsub();
  }, [currentUser]);

  const setSelectedLocation = (loc: string) => {
    setSelectedLocationState(loc);
    localStorage.setItem(STORAGE_LOCATION_KEY, loc);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const detectUserLocation = async (): Promise<string> => {
    if (!navigator.geolocation) {
      showToast('Géolocalisation indisponible — sélection manuelle activée.');
      return selectedLocation;
    }
    setDetectingLocation(true);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          // Niamey approx bounding box: lat 13.43..13.59, lng 2.02..2.22
          const inNiamey =
            latitude >= 13.35 && latitude <= 13.65 && longitude >= 1.95 && longitude <= 2.3;
          const resolvedZone = inNiamey ? 'Plateau, Niamey' : 'Niamey';
          setSelectedLocation(resolvedZone);
          setDetectingLocation(false);
          showToast(`Localisation mise à jour : ${resolvedZone}`);
          resolve(resolvedZone);
        },
        () => {
          setDetectingLocation(false);
          setSelectedLocation('Choisir une localisation');
          showToast('Position non détectée — choisissez votre quartier.');
          resolve('Choisir une localisation');
        },
        { timeout: 6000, enableHighAccuracy: false }
      );
    });
  };

  // Combine dynamic partner ratings from Firestore if available
  const servicesCatalog = useMemo(() => {
    const partners = getVisiblePartnersForClient();
    return MOBILE_SERVICES.map((svc) => {
      const matchingPartners = partners.filter((p) => p.verticalId === svc.verticalId);
      if (matchingPartners.length === 0) return svc;
      const allReviews = matchingPartners.flatMap((p) => getReviewsForPartner(p.uid, 20));
      if (allReviews.length === 0) return svc;
      const avg =
        allReviews.reduce((acc, r) => acc + r.rating, 0) / allReviews.length;
      return {
        ...svc,
        rating: Number(avg.toFixed(1)),
        reviewCount: allReviews.length,
      };
    });
  }, [currentUser]);

  const addToCart = (serviceId: string) => {
    const svc = servicesCatalog.find((s) => s.id === serviceId);
    setCart((prev) => {
      const existing = prev.find((item) => item.serviceId === serviceId);
      if (existing) {
        return prev.map((item) =>
          item.serviceId === serviceId ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { serviceId, quantity: 1 }];
    });
    if (svc) {
      showToast(`${svc.title} ajouté au panier`);
    }
  };

  const decrementCartItem = (serviceId: string) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.serviceId === serviceId ? { ...item, quantity: item.quantity - 1 } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (serviceId: string) => {
    setCart((prev) => prev.filter((item) => item.serviceId !== serviceId));
  };

  const clearCart = () => {
    setCart([]);
    setAppliedCoupon(null);
  };

  const cartTotalCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotalFcfa = useMemo(() => {
    return cart.reduce((sum, item) => {
      const svc = servicesCatalog.find((s) => s.id === item.serviceId);
      return sum + (svc ? svc.priceFcfa * item.quantity : 0);
    }, 0);
  }, [cart, servicesCatalog]);

  const cartDiscountFcfa = useMemo(() => {
    if (!appliedCoupon || cartSubtotalFcfa < appliedCoupon.minOrderFcfa) return 0;
    const raw = Math.round((cartSubtotalFcfa * appliedCoupon.discountPercent) / 100);
    return Math.min(raw, appliedCoupon.maxDiscountFcfa);
  }, [appliedCoupon, cartSubtotalFcfa]);

  const cartFinalTotalFcfa = Math.max(0, cartSubtotalFcfa - cartDiscountFcfa);

  const applyCouponCode = (code: string): { ok: boolean; message: string } => {
    const clean = code.trim().toUpperCase();
    const match = DEMO_OFFERS.find((o) => o.code === clean);
    if (!match) {
      return { ok: false, message: 'Code coupon invalide ou expiré.' };
    }
    if (cartSubtotalFcfa > 0 && cartSubtotalFcfa < match.minOrderFcfa) {
      return {
        ok: false,
        message: `Montant minimum requis : ${match.minOrderFcfa.toLocaleString('fr-FR')} FCFA.`,
      };
    }
    setAppliedCoupon(match);
    showToast(`Coupon ${match.code} appliqué (-${match.discountPercent}%)`);
    return { ok: true, message: `Coupon ${match.code} appliqué !` };
  };

  const removeCoupon = () => setAppliedCoupon(null);

  const placeBooking = async (params: {
    location: string;
    urgency: UrgencyLevel;
    note: string;
    contactPhone: string;
  }): Promise<LocalBooking> => {
    if (!currentUser || !firebaseUser) {
      showToast('Veuillez vous connecter pour effectuer une réservation.');
      throw new Error('Connexion requise pour effectuer une réservation.');
    }

    const items: LocalBookingItem[] = cart
      .map((c) => {
        const svc = servicesCatalog.find((s) => s.id === c.serviceId);
        if (!svc) return null;
        return {
          serviceId: svc.id,
          title: svc.title,
          priceFcfa: svc.priceFcfa,
          quantity: c.quantity,
        };
      })
      .filter((x): x is LocalBookingItem => x !== null);

    if (items.length === 0) {
      throw new Error('Votre panier est vide.');
    }

    const bookingId = `BK-${Date.now().toString().slice(-6)}`;
    const now = new Date().toISOString();
    const newBooking: LocalBooking = {
      id: bookingId,
      createdAt: now,
      status: 'en_attente',
      location: params.location || NIAMEY_ZONES[0],
      urgency: params.urgency,
      note: params.note.trim(),
      contactPhone: params.contactPhone.trim() || currentUser.phone || '+227 96 00 00 00',
      items,
      subtotalFcfa: cartSubtotalFcfa,
      discountFcfa: cartDiscountFcfa,
      totalFcfa: cartFinalTotalFcfa,
      couponCode: appliedCoupon?.code,
    };

    // Synchroniser la demande avec Firestore si un partenaire actif correspond
    const firstSvc = servicesCatalog.find((s) => s.id === items[0].serviceId);
    const matchingPartners = getVisiblePartnersForClient(firstSvc?.verticalId);
    const partners =
      matchingPartners.length > 0 ? matchingPartners : getVisiblePartnersForClient();
    if (partners.length > 0) {
      const targetPartner = partners[0];
      const summaryText = items
        .map((i) => `${i.title} (x${i.quantity})`)
        .join(', ');
      const desc = `${summaryText}${params.note ? ` — ${params.note}` : ''}`.slice(0, 1100);
      try {
        await createServiceRequest({
          client: currentUser,
          partnerId: targetPartner.uid,
          verticalId: firstSvc?.verticalId || targetPartner.verticalId,
          description: desc.length >= 10 ? desc : `Demande de service : ${summaryText}`,
          urgency: params.urgency,
          niameyZone: params.location || NIAMEY_ZONES[0],
        });
      } catch {
        // L'enregistrement local reste garanti hors-ligne ou sans partenaire Firestore
      }
    }

    setBookings((prev) => [newBooking, ...prev]);
    setLocalNotifs((prev) => [
      {
        id: `notif-${Date.now()}`,
        title: `Réservation #${bookingId} enregistrée`,
        message: `${items.length} service(s) demandé(s) à ${newBooking.location}. Un partenaire MS-Bukata va confirmer votre créneau.`,
        createdAt: now,
        read: false,
      },
      ...prev,
    ]);
    clearCart();
    setBookingsSubTab('historique');
    showToast(`Réservation #${bookingId} envoyée !`);
    return newBooking;
  };

  const cancelBooking = (id: string) => {
    if (!currentUser || !firebaseUser) {
      showToast('Veuillez vous connecter pour gérer vos réservations.');
      return;
    }
    setBookings((prev) =>
      prev.map((b) => (b.id === id && b.status === 'en_attente' ? { ...b, status: 'annulee' } : b))
    );
    showToast(`Réservation #${id} annulée`);
  };

  const rateBooking = (id: string, rating: number, comment: string) => {
    if (!currentUser || !firebaseUser) {
      showToast('Veuillez vous connecter pour évaluer une réservation.');
      return;
    }
    setBookings((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, rating, reviewComment: comment.trim(), status: 'terminee' } : b
      )
    );
    showToast('Merci pour votre évaluation !');
  };

  const toggleFavorite = (serviceId: string) => {
    setFavorites((prev) => {
      const exists = prev.includes(serviceId);
      const next = exists ? prev.filter((id) => id !== serviceId) : [...prev, serviceId];
      showToast(exists ? 'Retiré des favoris' : 'Ajouté aux favoris');
      return next;
    });
  };

  const notifications = useMemo<AppLocalNotification[]>(() => {
    const mappedFs: AppLocalNotification[] = firestoreNotifs.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      createdAt: n.createdAt,
      read: n.read,
    }));
    return [...mappedFs, ...localNotifs].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [firestoreNotifs, localNotifs]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const markAllLocalNotifsRead = () => {
    setLocalNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
    if (currentUser) {
      markAllNotificationsRead(currentUser.uid).catch(() => {});
    }
  };

  const markLocalNotifRead = (id: string) => {
    setLocalNotifs((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (currentUser) {
      markNotificationRead(currentUser.uid, id).catch(() => {});
    }
  };

  return (
    <AppStoreContext.Provider
      value={{
        activeTab,
        setActiveTab,
        bookingsSubTab,
        setBookingsSubTab,
        isMoreOpen,
        setIsMoreOpen,
        activeMoreSection,
        setActiveMoreSection,
        isCartDrawerOpen,
        setIsCartDrawerOpen,
        selectedLocation,
        setSelectedLocation,
        isLocationPickerOpen,
        setIsLocationPickerOpen,
        detectUserLocation,
        detectingLocation,
        isNotificationsOpen,
        setIsNotificationsOpen,
        notifications,
        unreadNotificationsCount,
        markAllLocalNotifsRead,
        markLocalNotifRead,
        searchQuery,
        setSearchQuery,
        selectedCategoryId,
        setSelectedCategoryId,
        showAllCategoriesGrid,
        setShowAllCategoriesGrid,
        servicesCatalog,
        selectedServiceDetail,
        setSelectedServiceDetail,
        cart,
        addToCart,
        decrementCartItem,
        removeFromCart,
        clearCart,
        cartTotalCount,
        cartSubtotalFcfa,
        cartDiscountFcfa,
        cartFinalTotalFcfa,
        appliedCoupon,
        applyCouponCode,
        removeCoupon,
        showDemoOffers,
        setShowDemoOffers,
        bookings,
        placeBooking,
        cancelBooking,
        rateBooking,
        favorites,
        toggleFavorite,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </AppStoreContext.Provider>
  );
};

export function useAppStore(): AppStoreContextValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used within AppStoreProvider');
  }
  return ctx;
}
