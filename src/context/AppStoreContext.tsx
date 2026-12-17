import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  DEMO_OFFERS,
  DemoOffer,
  MOBILE_SERVICES,
  MobileServiceItem,
} from '../data/mobileCatalog';
import {
  createServiceRequest,
  fetchServicesCatalogFromFirestore,
  getNotificationsForUser,
  getRequestsForUser,
  getReviewsForPartner,
  getServiceCategories,
  getServices,
  getVisiblePartnersForClient,
  markAllNotificationsRead,
  markNotificationRead,
  submitClientReview,
  subscribeNotificationsForUser,
  subscribePartnerPublic,
  subscribeRequestsForUser,
  subscribeServiceCategories,
  subscribeServices,
} from '../services/dataService';
import {
  isRealNigerPhone,
  normalizeNigerPhone,
} from '../services/firebaseClient';
import {
  AppNotification,
  NIAMEY_ZONES,
  PartnerPublicProfile,
  ServiceCategory,
  ServiceCategoryMeta,
  ServiceRequest,
  ServiceVertical,
  UrgencyLevel,
} from '../types/models';
import {
  buildServiceCategoriesList,
  mapFirestoreCategoryToVisualId,
} from '../utils/serviceCatalog';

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
  firestoreRequestId?: string;
  rating?: number;
  reviewComment?: string;
}

export interface AppLocalNotification {
  id: string;
  requestId?: string;
  senderId?: string;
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
  selectedCategoryId: string;
  setSelectedCategoryId: (cat: string) => void;
  showAllCategoriesGrid: boolean;
  setShowAllCategoriesGrid: (v: boolean) => void;

  serviceCategoriesList: ServiceCategoryMeta[];
  catalogLoaded: boolean;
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

  clientRequests: ServiceRequest[];
  reviewTargetRequest: ServiceRequest | null;
  reviewSourceNotifId: string | null;
  openReviewModalForRequest: (requestId: string, notifId?: string) => void;
  closeReviewModal: () => void;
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
  const { currentUser, firebaseUser, updateClientPhone } = useAuth();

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
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [showAllCategoriesGrid, setShowAllCategoriesGrid] = useState(false);
  const [selectedServiceDetail, setSelectedServiceDetail] = useState<MobileServiceItem | null>(null);

  const [firestoreServices, setFirestoreServices] = useState<ServiceVertical[]>(() => getServices());
  const [firestoreCategories, setFirestoreCategories] = useState<ServiceCategory[]>(() =>
    getServiceCategories()
  );
  const [firestorePartners, setFirestorePartners] = useState<PartnerPublicProfile[]>(() =>
    getVisiblePartnersForClient()
  );
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(() => getServices().length > 0);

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
  const [clientRequests, setClientRequests] = useState<ServiceRequest[]>([]);
  const [reviewTargetRequest, setReviewTargetRequest] = useState<ServiceRequest | null>(null);
  const [reviewSourceNotifId, setReviewSourceNotifId] = useState<string | null>(null);
  const knownClientNotifIdsRef = useRef<Set<string> | null>(null);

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
    let active = true;
    fetchServicesCatalogFromFirestore()
      .then((res) => {
        if (!active) return;
        setFirestoreCategories(res.categories);
        setFirestoreServices(res.services);
        setFirestorePartners(res.partners);
      })
      .catch(() => {
        // Fallback géré par les abonnements temps réel ci-dessous
      })
      .finally(() => {
        if (active) setCatalogLoaded(true);
      });

    const unsubServices = subscribeServices((list) => {
      setFirestoreServices(list);
      setCatalogLoaded(true);
    });
    const unsubCategories = subscribeServiceCategories((cats) => {
      setFirestoreCategories(cats);
    });
    const unsubPartners = subscribePartnerPublic((list) => {
      setFirestorePartners(list);
    });
    const handleDbUpdated = () => {
      setFirestoreServices(getServices());
      setFirestoreCategories(getServiceCategories());
      setFirestorePartners(getVisiblePartnersForClient());
    };
    window.addEventListener('bukata-db-updated', handleDbUpdated);

    return () => {
      active = false;
      unsubServices();
      unsubCategories();
      unsubPartners();
      window.removeEventListener('bukata-db-updated', handleDbUpdated);
    };
  }, []);

  useEffect(() => {
    knownClientNotifIdsRef.current = null;
    if (!currentUser) {
      setFirestoreNotifs([]);
      setClientRequests([]);
      setReviewTargetRequest(null);
      setReviewSourceNotifId(null);
      return;
    }

    setFirestoreNotifs(getNotificationsForUser(currentUser.uid));
    const unsubNotifs = subscribeNotificationsForUser(currentUser.uid, (incoming) => {
      if (currentUser.role === 'client') {
        if (knownClientNotifIdsRef.current === null) {
          knownClientNotifIdsRef.current = new Set(incoming.map((n) => n.id));
        } else {
          const freshEvalNotifs = incoming.filter(
            (n) =>
              !knownClientNotifIdsRef.current!.has(n.id) &&
              !n.read &&
              Boolean(n.requestId) &&
              (n.title.toLowerCase().includes('terminée') ||
                n.title.toLowerCase().includes('évaluez'))
          );
          incoming.forEach((n) => knownClientNotifIdsRef.current!.add(n.id));
          if (freshEvalNotifs.length > 0) {
            const latest = freshEvalNotifs[0];
            setToastMessage('Intervention terminée ! Vous pouvez maintenant évaluer le service.');
            window.setTimeout(() => {
              setToastMessage((prev) =>
                prev === 'Intervention terminée ! Vous pouvez maintenant évaluer le service.'
                  ? null
                  : prev
              );
            }, 3500);
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              try {
                new Notification(latest.title, { body: latest.message });
              } catch {
                // Ignorer si les notifications navigateur sont bloquées
              }
            }
          }
        }
      }
      setFirestoreNotifs(incoming);
    });

    let unsubReqs: (() => void) | undefined;
    const syncLocalReqs = () => {
      if (currentUser.role === 'client') {
        setClientRequests(getRequestsForUser(currentUser));
      }
    };
    if (currentUser.role === 'client') {
      syncLocalReqs();
      unsubReqs = subscribeRequestsForUser(currentUser, setClientRequests);
      window.addEventListener('bukata-db-updated', syncLocalReqs);
    } else {
      setClientRequests([]);
    }

    return () => {
      unsubNotifs();
      if (unsubReqs) unsubReqs();
      window.removeEventListener('bukata-db-updated', syncLocalReqs);
    };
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

  const inactiveCategoryIds = useMemo(
    () => new Set(firestoreCategories.filter((c) => c.isActive === false).map((c) => c.id)),
    [firestoreCategories]
  );

  const visibleFirestoreServices = useMemo(
    () =>
      [...firestoreServices]
        .filter((svc) => !inactiveCategoryIds.has(svc.categoryId))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999)),
    [firestoreServices, inactiveCategoryIds]
  );

  const serviceCategoriesList = useMemo(
    () => buildServiceCategoriesList(visibleFirestoreServices, firestoreCategories),
    [visibleFirestoreServices, firestoreCategories]
  );

  // Catalogue affiché strictement à partir des services insérés dans Firestore
  const servicesCatalog = useMemo(() => {
    const activePartners = firestorePartners.filter((p) => p.status === 'actif');
    return visibleFirestoreServices.map((svc): MobileServiceItem => {
      const preset = MOBILE_SERVICES.find((m) => m.verticalId === svc.id);
      const matchingPartners = activePartners.filter((p) => p.verticalId === svc.id);
      const allReviews = matchingPartners.flatMap((p) => getReviewsForPartner(p.uid, 20));
      const avgRating =
        allReviews.length > 0
          ? Number(
              (
                allReviews.reduce((acc, r) => acc + r.rating, 0) / allReviews.length
              ).toFixed(1)
            )
          : 0;
      const partnerMinPrice = matchingPartners
        .map((p) => p.basePriceFcfa)
        .filter((price) => Number.isFinite(price) && price > 0)
        .sort((a, b) => a - b)[0];
      const resolvedPrice = partnerMinPrice ?? preset?.priceFcfa ?? 0;

      return {
        id: svc.id,
        verticalId: svc.id,
        categoryId: mapFirestoreCategoryToVisualId(svc.categoryId),
        firestoreCategoryId: svc.categoryId || 'autres',
        categoryLabel: svc.categoryLabel || preset?.categoryLabel || 'Autres prestations',
        title: svc.title,
        priceFcfa: resolvedPrice,
        unitLabel: svc.billingModelLabel || preset?.unitLabel || 'sur devis',
        rating: avgRating,
        reviewCount: allReviews.length,
        duration: preset?.duration || svc.settlementCycleLabel || 'Selon intervention',
        isPopular: preset?.isPopular ?? true,
        image: preset?.image,
        visualType: preset?.visualType || 'laptop',
        description: svc.description,
        included:
          svc.examples && svc.examples.length > 0
            ? svc.examples
            : preset?.included || [],
      };
    });
  }, [visibleFirestoreServices, firestorePartners]);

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

    const rawContact = params.contactPhone.trim();
    const normContact = rawContact ? normalizeNigerPhone(rawContact) : '';
    const hasValidContact = isRealNigerPhone(normContact, currentUser.role);
    const hasExistingProfilePhone = isRealNigerPhone(
      currentUser.phone,
      currentUser.role,
      currentUser.syntheticEmail
    );
    const effectivePhone = hasValidContact
      ? normContact
      : hasExistingProfilePhone
      ? normalizeNigerPhone(currentUser.phone)
      : '';

    if (!effectivePhone) {
      throw new Error(
        'Veuillez saisir votre numéro de téléphone nigérien (+227) pour confirmer la réservation.'
      );
    }

    let syncedClient = { ...currentUser, phone: effectivePhone };
    if (!hasExistingProfilePhone && currentUser.role === 'client') {
      try {
        syncedClient = await updateClientPhone(effectivePhone);
      } catch {
        // Continuer la réservation même si la mise à jour du profil échoue hors-ligne
      }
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
      contactPhone: effectivePhone,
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
        const createdReq = await createServiceRequest({
          client: syncedClient,
          partnerId: targetPartner.uid,
          verticalId: firstSvc?.verticalId || targetPartner.verticalId,
          description: desc.length >= 10 ? desc : `Demande de service : ${summaryText}`,
          urgency: params.urgency,
          niameyZone: params.location || NIAMEY_ZONES[0],
        });
        newBooking.firestoreRequestId = createdReq.id;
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
    const targetBooking = bookings.find((b) => b.id === id);
    if (targetBooking?.firestoreRequestId) {
      const linkedReq = clientRequests.find((r) => r.id === targetBooking.firestoreRequestId);
      if (linkedReq && linkedReq.status === 'terminee' && !linkedReq.hasReview) {
        submitClientReview({
          client: currentUser,
          requestId: linkedReq.id,
          rating,
          comment: comment.trim() || `Note ${rating}/5`,
        }).catch(() => {});
      }
    }
    setBookings((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, rating, reviewComment: comment.trim(), status: 'terminee' } : b
      )
    );
    showToast('Merci pour votre évaluation !');
  };

  const openReviewModalForRequest = (requestId: string, notifId?: string) => {
    if (!currentUser || currentUser.role !== 'client') return;
    const found =
      clientRequests.find((r) => r.id === requestId) ||
      getRequestsForUser(currentUser).find((r) => r.id === requestId) ||
      null;
    if (!found) {
      showToast('Intervention introuvable pour le moment.');
      return;
    }
    if (found.status !== 'terminee') {
      showToast('Vous pourrez noter cette prestation une fois l’intervention terminée.');
      return;
    }
    if (found.hasReview) {
      showToast('Vous avez déjà évalué cette intervention.');
      if (notifId) {
        markLocalNotifRead(notifId);
      }
      return;
    }
    setReviewTargetRequest(found);
    setReviewSourceNotifId(notifId || null);
  };

  const closeReviewModal = () => {
    setReviewTargetRequest(null);
    setReviewSourceNotifId(null);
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
      requestId: n.requestId,
      senderId: n.senderId,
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
        serviceCategoriesList,
        catalogLoaded,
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
        clientRequests,
        reviewTargetRequest,
        reviewSourceNotifId,
        openReviewModalForRequest,
        closeReviewModal,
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
