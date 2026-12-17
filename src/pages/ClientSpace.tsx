import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import { ServiceVisual } from '../components/ServiceVisual';
import { CardSkeleton } from '../components/Skeleton';
import { useAppStore } from '../context/AppStoreContext';
import { useAuth } from '../context/AuthContext';
import { formatCfa } from '../data/mobileCatalog';
import {
  cancelRequestByClient,
  createDispute,
  createServiceRequest,
  fetchServicesCatalogFromFirestore,
  getRequestsForUser,
  getReviewsForPartner,
  getServiceCategories,
  getServices,
  getVisiblePartnersForClient,
  submitClientReview,
  subscribeRequestsForUser,
  subscribeServiceCategories,
  subscribeServices,
} from '../services/dataService';
import {
  formatNigerPhoneDisplay,
  isRealNigerPhone,
  normalizeNigerPhone,
} from '../services/firebaseClient';
import {
  NIAMEY_ZONES,
  PartnerAggregatedStats,
  PartnerPublicProfile,
  RequestStatus,
  Review,
  ServiceCategory,
  ServiceRequest,
  ServiceVertical,
  UrgencyLevel,
  VerticalId,
} from '../types/models';
import {
  buildServiceCategoriesList,
  getServiceIcon,
} from '../utils/serviceCatalog';
import {
  buildAdminWhatsAppUrl,
  canClientContactPartner,
  getClientToPartnerWhatsAppUrl,
} from '../utils/whatsapp';

const STATUS_BADGES: Record<RequestStatus, { label: string; className: string }> = {
  en_attente: { label: 'En attente', className: 'text-[#0C74C9] bg-[#E8F3FC]' },
  acceptee: { label: 'Acceptée', className: 'text-emerald-700 bg-emerald-50' },
  refusee: { label: 'Refusée', className: 'text-rose-700 bg-rose-50' },
  en_cours: { label: 'En cours', className: 'text-amber-700 bg-amber-50' },
  terminee: { label: 'Terminée', className: 'text-emerald-800 bg-emerald-50' },
  annulee: { label: 'Annulée', className: 'text-rose-700 bg-rose-50' },
};

export const ClientSpace: React.FC = () => {
  const { currentUser, logout, updateClientPhone } = useAuth();
  const {
    searchQuery,
    setSearchQuery,
    selectedLocation,
    servicesCatalog,
    showToast,
  } = useAppStore();
  const location = useLocation();
  const incomingState =
    (location.state as {
      targetVertical?: VerticalId;
      targetPartnerId?: string;
      draft?: string;
    }) || {};

  const requestSectionRef = useRef<HTMLDivElement | null>(null);

  const [activeView, setActiveView] = useState<'nouvelle' | 'suivi'>('nouvelle');
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const [services, setServices] = useState<ServiceVertical[]>(() => getServices());
  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>(() =>
    getServiceCategories()
  );
  const inactiveCategoryIds = useMemo(
    () => new Set(serviceCategories.filter((c) => c.isActive === false).map((c) => c.id)),
    [serviceCategories]
  );
  const catalogServices = useMemo(
    () => services.filter((svc) => !inactiveCategoryIds.has(svc.categoryId)),
    [services, inactiveCategoryIds]
  );
  const categoriesList = useMemo(
    () => buildServiceCategoriesList(catalogServices, serviceCategories),
    [catalogServices, serviceCategories]
  );

  const [selectedVertical, setSelectedVertical] = useState<VerticalId>(
    incomingState.targetVertical || getServices()[0]?.id || ''
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (!incomingState.targetVertical) return 'all';
    const match = getServices().find((s) => s.id === incomingState.targetVertical);
    return match?.categoryId || 'all';
  });

  const [partners, setPartners] = useState<
    Array<PartnerPublicProfile & { stats: PartnerAggregatedStats }>
  >([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(
    incomingState.targetPartnerId || ''
  );
  const [myRequests, setMyRequests] = useState<ServiceRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<RequestStatus | 'all'>('all');

  const [description, setDescription] = useState(incomingState.draft || '');
  const [urgency, setUrgency] = useState<UrgencyLevel>('normale');
  const [contactPhone, setContactPhone] = useState<string>(() =>
    currentUser && isRealNigerPhone(currentUser.phone, currentUser.role, currentUser.syntheticEmail)
      ? currentUser.phone
      : ''
  );
  const [inlinePhoneInput, setInlinePhoneInput] = useState<string>('');
  const [savingInlinePhone, setSavingInlinePhone] = useState<boolean>(false);
  const [niameyZone, setNiameyZone] = useState<string>(() => {
    if (selectedLocation && (NIAMEY_ZONES as readonly string[]).includes(selectedLocation)) {
      return selectedLocation;
    }
    return currentUser?.niameyZone || NIAMEY_ZONES[0];
  });
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    whatsappUrl?: string;
    whatsappLabel?: string;
  } | null>(null);

  const [reviewTargetReq, setReviewTargetReq] = useState<ServiceRequest | null>(null);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState<string>('');

  const [disputeTargetReq, setDisputeTargetReq] = useState<ServiceRequest | null>(null);
  const [disputeReason, setDisputeReason] = useState<string>('');

  const [inspectReviewsPartner, setInspectReviewsPartner] = useState<{
    partner: PartnerPublicProfile;
    reviews: Review[];
  } | null>(null);
  const [loadingData, setLoadingData] = useState<boolean>(true);

  useEffect(() => {
    if (selectedLocation && (NIAMEY_ZONES as readonly string[]).includes(selectedLocation)) {
      setNiameyZone(selectedLocation);
    }
  }, [selectedLocation]);

  useEffect(() => {
    if (
      currentUser &&
      isRealNigerPhone(currentUser.phone, currentUser.role, currentUser.syntheticEmail)
    ) {
      setContactPhone((prev) => prev || currentUser.phone);
    }
  }, [currentUser]);

  useEffect(() => {
    if (searchQuery.trim() && activeView !== 'nouvelle') {
      setActiveView('nouvelle');
    }
  }, [searchQuery, activeView]);

  const loadData = () => {
    const visible = getVisiblePartnersForClient(selectedVertical);
    setPartners(visible);
    if (visible.length > 0 && !visible.some((p) => p.uid === selectedPartnerId)) {
      setSelectedPartnerId(visible[0].uid);
    }
    if (currentUser) {
      setMyRequests(getRequestsForUser(currentUser, { statusFilter }));
    }
  };

  useEffect(() => {
    setLoadingData(true);
    loadData();
    const timer = setTimeout(() => setLoadingData(false), 260);
    const unsubServices = subscribeServices((list) => setServices(list));
    const unsubCategories = subscribeServiceCategories((cats) => setServiceCategories(cats));

    let unsubRequests: (() => void) | undefined;
    if (currentUser) {
      unsubRequests = subscribeRequestsForUser(currentUser, (reqs: ServiceRequest[]) => {
        if (statusFilter === 'all') {
          setMyRequests(reqs);
        } else {
          setMyRequests(reqs.filter((r: ServiceRequest) => r.status === statusFilter));
        }
      });
    }

    if (getServices().length === 0) {
      fetchServicesCatalogFromFirestore()
        .then((res) => {
          setServices(res.services);
          setServiceCategories(res.categories);
        })
        .catch(() => {});
    }

    const handler = () => loadData();
    window.addEventListener('bukata-db-updated', handler);
    return () => {
      clearTimeout(timer);
      unsubServices();
      unsubCategories();
      if (unsubRequests) unsubRequests();
      window.removeEventListener('bukata-db-updated', handler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVertical, currentUser, statusFilter]);

  useEffect(() => {
    if (catalogServices.length === 0) {
      if (selectedVertical) setSelectedVertical('');
      return;
    }
    if (!catalogServices.some((s) => s.id === selectedVertical)) {
      setSelectedVertical(catalogServices[0].id);
    }
  }, [catalogServices, selectedVertical]);

  const filteredCatalogServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogServices
      .filter((svc) => {
        const matchCat =
          selectedCategory === 'all' || (svc.categoryId || 'autres') === selectedCategory;
        if (!matchCat) return false;
        if (!q) return true;
        return (
          svc.title.toLowerCase().includes(q) ||
          svc.shortTitle.toLowerCase().includes(q) ||
          (svc.categoryLabel || '').toLowerCase().includes(q) ||
          svc.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }, [catalogServices, selectedCategory, searchQuery]);

  const activeService =
    catalogServices.find((s) => s.id === selectedVertical) || catalogServices[0];
  const selectedPartner = partners.find((p) => p.uid === selectedPartnerId) || partners[0];

  const activeRequestsCount = useMemo(
    () =>
      myRequests.filter(
        (r) => r.status === 'en_attente' || r.status === 'acceptee' || r.status === 'en_cours'
      ).length,
    [myRequests]
  );

  const completedRequestsCount = useMemo(
    () => myRequests.filter((r) => r.status === 'terminee').length,
    [myRequests]
  );

  const firstName = useMemo(() => {
    const raw = currentUser?.fullName?.trim();
    if (!raw) return 'Client';
    return raw.split(/\s+/)[0];
  }, [currentUser?.fullName]);

  const getVisualForVertical = (verticalId: VerticalId) =>
    servicesCatalog.find((item) => item.verticalId === verticalId);

  const handleSelectVertical = (verticalId: VerticalId) => {
    setSelectedVertical(verticalId);
    window.setTimeout(() => {
      requestSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackBanner(null);

    if (!currentUser || currentUser.role !== 'client') {
      setFeedbackBanner({
        type: 'error',
        text: 'Veuillez vous connecter avec un compte client pour envoyer une demande.',
      });
      return;
    }

    if (!activeService) {
      setFeedbackBanner({
        type: 'error',
        text: 'Aucun service disponible dans la base de données pour le moment.',
      });
      return;
    }

    if (!selectedPartner) {
      setFeedbackBanner({
        type: 'error',
        text: 'Veuillez sélectionner un partenaire actif.',
      });
      return;
    }

    const normContact = normalizeNigerPhone(contactPhone);
    const hasValidContact = isRealNigerPhone(normContact, currentUser.role);
    const hasProfilePhone = isRealNigerPhone(
      currentUser.phone,
      currentUser.role,
      currentUser.syntheticEmail
    );
    const effectivePhone = hasValidContact
      ? normContact
      : hasProfilePhone
      ? normalizeNigerPhone(currentUser.phone)
      : '';

    if (!effectivePhone) {
      setFeedbackBanner({
        type: 'error',
        text: 'Veuillez saisir un numéro de téléphone nigérien valide (+227, 8 chiffres) pour que le prestataire puisse vous contacter.',
      });
      return;
    }

    try {
      let syncedClient = { ...currentUser, phone: effectivePhone };
      if (!hasProfilePhone || effectivePhone !== normalizeNigerPhone(currentUser.phone)) {
        try {
          syncedClient = await updateClientPhone(effectivePhone);
        } catch {
          // Continuer la création de demande avec le numéro saisi
        }
      }

      const created = await createServiceRequest({
        client: syncedClient,
        partnerId: selectedPartner.uid,
        verticalId: selectedVertical,
        description,
        urgency,
        niameyZone,
      });
      setDescription('');
      const supportWhatsAppUrl = buildAdminWhatsAppUrl(
        `Bonjour MS-Bukata, je viens d'envoyer la demande #${created.id} pour ${created.partnerBusinessName}.`
      );
      setFeedbackBanner({
        type: 'success',
        text: `Votre demande est envoyée (#${created.id}). Vous recevrez le contact du prestataire dès son acceptation.`,
        ...(supportWhatsAppUrl
          ? {
              whatsappUrl: supportWhatsAppUrl,
              whatsappLabel: 'Contacter le support MS-Bukata',
            }
          : {}),
      });
      loadData();
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleCancelRequest = async (req: ServiceRequest) => {
    if (!currentUser) return;
    try {
      await cancelRequestByClient(currentUser, req.id);
      setFeedbackBanner({
        type: 'success',
        text: `La demande #${req.id} a été annulée.`,
      });
      loadData();
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTargetReq || !currentUser) return;
    try {
      await submitClientReview({
        client: currentUser,
        requestId: reviewTargetReq.id,
        rating: ratingInput,
        comment: commentInput,
      });
      setReviewTargetReq(null);
      setCommentInput('');
      setFeedbackBanner({
        type: 'success',
        text: `Merci ! Votre note (${ratingInput}/5) a été enregistrée.`,
      });
      loadData();
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTargetReq || !currentUser) return;
    try {
      await createDispute({
        actor: currentUser,
        requestId: disputeTargetReq.id,
        reason: disputeReason,
      });
      setDisputeTargetReq(null);
      setDisputeReason('');
      setFeedbackBanner({
        type: 'success',
        text: `Signalement transmis à l’administrateur pour la demande #${disputeTargetReq.id}.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const activeServiceVisual = activeService ? getVisualForVertical(activeService.id) : undefined;

  return (
    <div className="bg-white min-h-full pb-28 lg:pb-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-6 lg:space-y-7">
        {/* 1. Bannière de bienvenue Client (fidèle à la charte MS-Bukata) */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#063868] via-[#0C74C9] to-[#0072CE] text-white p-5 sm:p-6 shadow-sm">
          <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10 pointer-events-none" />
          <div className="absolute right-8 -bottom-12 w-32 h-32 rounded-full bg-[#FF9800]/20 pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-semibold text-white/90">
                <ShieldCheck className="w-4 h-4 text-[#FF9800] shrink-0" />
                <span>Espace client · {niameyZone}</span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                Bonjour, {firstName}
              </h1>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                Sélectionnez un service vérifié, choisissez votre prestataire à Niamey et suivez vos interventions en direct.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-3 bg-white/12 backdrop-blur-xs rounded-xl px-3.5 py-2 text-xs">
                <div>
                  <span className="text-white/75 block text-[10px]">En cours</span>
                  <span className="font-bold tabular-nums text-sm">{activeRequestsCount}</span>
                </div>
                <div className="w-px h-6 bg-white/20" />
                <div>
                  <span className="text-white/75 block text-[10px]">Terminées</span>
                  <span className="font-bold tabular-nums text-sm">{completedRequestsCount}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Mot de passe</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  logout();
                  showToast('Déconnexion effectuée');
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shadow-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnexion</span>
              </button>
            </div>
          </div>
        </section>

        {/* 2. Switcher segmenté style Réservations */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F6FA] rounded-xl sm:max-w-md sm:mx-auto">
          <button
            type="button"
            onClick={() => setActiveView('nouvelle')}
            className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeView === 'nouvelle'
                ? 'bg-white text-[#0C74C9] shadow-xs'
                : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            Demander un service
          </button>
          <button
            type="button"
            onClick={() => setActiveView('suivi')}
            className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer tabular-nums whitespace-nowrap ${
              activeView === 'suivi'
                ? 'bg-white text-[#0C74C9] shadow-xs'
                : 'text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            Mes demandes ({myRequests.length})
          </button>
        </div>

        {/* Alerte si le client Google n'a pas encore enregistré son numéro +227 */}
        {currentUser &&
          currentUser.role === 'client' &&
          !isRealNigerPhone(currentUser.phone, currentUser.role, currentUser.syntheticEmail) && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <Phone className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Numéro de téléphone manquant sur votre profil</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Ajoutez votre numéro nigérien (+227) pour qu’il apparaisse auprès des prestataires et de l’administrateur.
                  </p>
                </div>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setFeedbackBanner(null);
                  setSavingInlinePhone(true);
                  try {
                    const updated = await updateClientPhone(inlinePhoneInput);
                    setContactPhone(updated.phone);
                    setInlinePhoneInput('');
                    setFeedbackBanner({
                      type: 'success',
                      text: `Numéro ${formatNigerPhoneDisplay(updated.phone)} enregistré sur votre profil.`,
                    });
                  } catch (err) {
                    setFeedbackBanner({
                      type: 'error',
                      text: err instanceof Error ? err.message : 'Numéro invalide.',
                    });
                  } finally {
                    setSavingInlinePhone(false);
                  }
                }}
                className="flex items-center gap-2 shrink-0"
              >
                <input
                  type="tel"
                  required
                  value={inlinePhoneInput}
                  onChange={(e) => setInlinePhoneInput(e.target.value)}
                  placeholder="96 11 22 33"
                  className="w-36 min-h-[38px] px-3 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded-xl text-[#1E293B] focus:outline-none focus:border-[#0C74C9]"
                />
                <button
                  type="submit"
                  disabled={savingInlinePhone}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {savingInlinePhone ? 'Enreg...' : 'Enregistrer'}
                </button>
              </form>
            </div>
          )}

        {/* Feedback Banner */}
        {feedbackBanner && (
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
              feedbackBanner.type === 'success'
                ? 'bg-[#EBF4FF] border-[#0C74C9]/25 text-[#1E293B]'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-[#0C74C9] shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {feedbackBanner.type === 'success' && activeView === 'nouvelle' && (
                <button
                  type="button"
                  onClick={() => setActiveView('suivi')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  Suivre ma demande
                </button>
              )}
              {feedbackBanner.whatsappUrl && (
                <a
                  href={feedbackBanner.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{feedbackBanner.whatsappLabel || 'Contacter le support MS-Bukata'}</span>
                </a>
              )}
            </div>
          </div>
        )}

        {/* =====================================================================
            ONGLET 1 : DEMANDER UN SERVICE (Cartes visuelles HomeScreen)
           ===================================================================== */}
        {activeView === 'nouvelle' && (
          <div className="space-y-7">
            <section id="client-services-section" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E293B]">
                    Choisir une prestation
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {filteredCatalogServices.length} prestation{filteredCatalogServices.length > 1 ? 's' : ''} disponible{filteredCatalogServices.length > 1 ? 's' : ''} à Niamey
                  </p>
                </div>

                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[36px] px-3 rounded-xl bg-[#F2F6FA] hover:bg-slate-200/70 text-[#0C74C9] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Réinitialiser « {searchQuery.trim()} »</span>
                  </button>
                )}
              </div>

              {/* Filtres catégories horizontaux */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-[#0C74C9] text-white shadow-xs'
                      : 'bg-[#F2F6FA] text-[#1E293B] hover:bg-[#EBF4FF] hover:text-[#0C74C9]'
                  }`}
                >
                  Toutes ({catalogServices.length})
                </button>
                {categoriesList.map((cat) => {
                  const count = catalogServices.filter(
                    (s) => (s.categoryId || 'autres') === cat.id
                  ).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        selectedCategory === cat.id
                          ? 'bg-[#0C74C9] text-white shadow-xs'
                          : 'bg-[#F2F6FA] text-[#1E293B] hover:bg-[#EBF4FF] hover:text-[#0C74C9]'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Grille de cartes visuelles identique à HomeScreen */}
              {filteredCatalogServices.length === 0 ? (
                <div className="bg-[#F2F6FA] rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#1E293B]">
                    Aucune prestation trouvée
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Modifiez votre recherche ou sélectionnez une autre catégorie.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {filteredCatalogServices.map((service) => {
                    const isSelected = service.id === selectedVertical;
                    const visualItem = getVisualForVertical(service.id);

                    return (
                      <div
                        key={service.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectVertical(service.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectVertical(service.id);
                          }
                        }}
                        className={`bg-white rounded-2xl border overflow-hidden flex flex-col justify-between transition-all active:scale-[0.99] cursor-pointer text-left ${
                          isSelected
                            ? 'border-[#0C74C9] ring-2 ring-[#0C74C9]/25 shadow-[0_6px_18px_rgba(12,116,201,0.14)]'
                            : 'border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_6px_18px_rgba(15,23,42,0.08)]'
                        }`}
                      >
                        <div>
                          <div className="relative">
                            {visualItem ? (
                              <ServiceVisual
                                service={visualItem}
                                className="aspect-[4/3] w-full"
                              />
                            ) : (
                              <div className="aspect-[4/3] w-full relative overflow-hidden bg-gradient-to-br from-[#F2F6FA] via-[#E8F1FA] to-[#DCEBFA] flex items-center justify-center p-3">
                                <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center">
                                  {getServiceIcon(service.id, service.categoryId)}
                                </div>
                              </div>
                            )}
                            {isSelected && (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0C74C9] text-white text-[10px] font-bold shadow-xs">
                                <Check className="w-3 h-3 stroke-[2.8]" />
                                <span>Sélectionné</span>
                              </span>
                            )}
                          </div>

                          <div className="p-2.5 sm:p-3 pb-1.5 space-y-1">
                            <div className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate">
                              {service.categoryLabel || 'Prestation'}
                            </div>
                            <h3 className="font-display text-[13px] sm:text-sm font-bold text-[#1E293B] leading-snug line-clamp-2 min-h-[36px] sm:min-h-[40px]">
                              {service.title}
                            </h3>
                            <div className="flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#1E293B] tabular-nums">
                              <Star className="w-3.5 h-3.5 text-[#FF9800] fill-[#FF9800] shrink-0" />
                              <span>
                                {visualItem && visualItem.rating > 0
                                  ? visualItem.rating.toFixed(1)
                                  : '4.8'}
                              </span>
                              <span className="text-[10px] sm:text-[11px] text-[#64748B] font-normal truncate">
                                · {service.targetPartnerCapacity}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3 pt-1.5 flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[13px] sm:text-sm font-bold text-[#0C74C9] tabular-nums leading-tight truncate">
                              {visualItem && visualItem.priceFcfa > 0
                                ? formatCfa(visualItem.priceFcfa)
                                : service.billingModelLabel || 'Sur devis'}
                            </div>
                            <div className="text-[10px] sm:text-[11px] text-[#64748B] truncate">
                              {visualItem ? visualItem.unitLabel : service.settlementCycleLabel}
                            </div>
                          </div>

                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs transition-colors ${
                              isSelected
                                ? 'bg-[#FF9800] text-white'
                                : 'bg-[#0C74C9] text-white'
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[2.5]" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Partenaires actifs + Formulaire de demande */}
            <section
              id="client-request-section"
              ref={requestSectionRef}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start pt-2"
            >
              {/* Colonne gauche : Partenaires disponibles */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E293B]">
                      Partenaires disponibles
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Pour :{' '}
                      <span className="font-semibold text-[#0C74C9]">
                        {activeService?.title || 'Prestation sélectionnée'}
                      </span>
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#0C74C9] font-bold shrink-0">
                    {partners.length} actif{partners.length > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="space-y-3">
                  {loadingData ? (
                    <div className="space-y-3">
                      <CardSkeleton rows={2} />
                      <CardSkeleton rows={2} />
                    </div>
                  ) : partners.length === 0 ? (
                    <div className="p-8 text-center bg-[#F2F6FA] rounded-2xl space-y-2">
                      <p className="text-sm font-bold text-[#1E293B]">
                        Aucun partenaire disponible pour cette prestation
                      </p>
                      <p className="text-xs text-[#64748B]">
                        Sélectionnez une autre prestation ci-dessus ou utilisez le panier depuis l’accueil.
                      </p>
                    </div>
                  ) : (
                    partners.map((partner) => {
                      const isChosen = partner.uid === selectedPartner?.uid;
                      const initials = partner.businessName
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0]?.toUpperCase() || '')
                        .join('');

                      return (
                        <div
                          key={partner.uid}
                          onClick={() => setSelectedPartnerId(partner.uid)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedPartnerId(partner.uid);
                            }
                          }}
                          className={`p-4 sm:p-5 rounded-2xl bg-white border transition-all cursor-pointer ${
                            isChosen
                              ? 'border-[#0C74C9] ring-2 ring-[#0C74C9]/20 shadow-[0_6px_18px_rgba(12,116,201,0.12)]'
                              : 'border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:border-[#0C74C9]/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-2xl bg-[#EBF4FF] text-[#0C74C9] font-display font-bold text-sm flex items-center justify-center shrink-0">
                                {initials || 'MS'}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="font-display text-sm sm:text-base font-bold text-[#1E293B]">
                                    {partner.businessName}
                                  </h3>
                                  {partner.isExclusive && (
                                    <span className="text-[11px] font-bold text-[#FF9800]">
                                      · Agréé
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex items-center flex-wrap gap-1.5 text-xs text-[#64748B]">
                                  <span className="font-mono tabular-nums font-semibold text-[#1E293B]">
                                    {partner.stats.averageRating !== null ? (
                                      <>
                                        <span className="text-[#FF9800]">★</span>{' '}
                                        {partner.stats.averageRating}/5 ({partner.stats.reviewCount})
                                      </>
                                    ) : (
                                      'Nouveau'
                                    )}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {partner.stats.completedCount} mission
                                    {partner.stats.completedCount > 1 ? 's' : ''}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <p className="text-xs font-mono tabular-nums font-bold text-[#0C74C9] shrink-0 text-right">
                              {partner.indicativePriceLabel}
                            </p>
                          </div>

                          <p className="mt-3 text-xs text-[#64748B] leading-relaxed">
                            {partner.bio}
                          </p>

                          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
                            <div className="flex items-center gap-1 min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-[#0C74C9] shrink-0" />
                              <span className="truncate">
                                {partner.zones.slice(0, 3).join(' · ')}
                                {partner.zones.length > 3 ? ` +${partner.zones.length - 3}` : ''}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              {partner.stats.reviewCount > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInspectReviewsPartner({
                                      partner,
                                      reviews: getReviewsForPartner(partner.uid),
                                    });
                                  }}
                                  className="text-xs font-semibold text-[#0C74C9] hover:underline cursor-pointer"
                                >
                                  Voir les avis ({partner.stats.reviewCount})
                                </button>
                              )}
                              <span
                                className={`font-bold px-2.5 py-1 rounded-lg ${
                                  isChosen
                                    ? 'bg-[#0C74C9] text-white'
                                    : 'bg-[#F2F6FA] text-[#1E293B]'
                                }`}
                              >
                                {isChosen ? '✓ Sélectionné' : 'Choisir'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Colonne droite : Formulaire compact */}
              <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#1E293B]">
                    Envoyer votre demande
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Règlement direct après intervention.
                  </p>
                </div>

                {/* Récapitulatif visuel service + partenaire */}
                <div className="bg-[#F2F6FA] rounded-xl p-3 flex items-center gap-3">
                  {activeServiceVisual ? (
                    <ServiceVisual
                      service={activeServiceVisual}
                      className="w-14 h-14 rounded-xl shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-white flex items-center justify-center shrink-0">
                      {activeService &&
                        getServiceIcon(activeService.id, activeService.categoryId)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-[#64748B] truncate">
                      {activeService?.title || 'Prestation'}
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[#0C74C9] truncate">
                      {selectedPartner ? selectedPartner.businessName : 'Aucun partenaire'}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleCreateRequest} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#1E293B] mb-1.5">
                      Quartier / Commune à Niamey *
                    </label>
                    <select
                      value={niameyZone}
                      onChange={(e) => setNiameyZone(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-[#F2F6FA] text-[#1E293B] focus:outline-none focus:bg-white focus:border-[#0C74C9]"
                    >
                      {NIAMEY_ZONES.map((zone) => (
                        <option key={zone} value={zone}>
                          {zone}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1E293B] mb-1.5">
                      Délai souhaité *
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F2F6FA] rounded-xl">
                      {(['normale', 'urgente', 'critique'] as UrgencyLevel[]).map((level) => (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setUrgency(level)}
                          className={`min-h-[38px] text-xs font-bold rounded-lg capitalize transition-all cursor-pointer ${
                            urgency === level
                              ? 'bg-white text-[#0C74C9] shadow-xs'
                              : 'text-[#64748B] hover:text-[#1E293B]'
                          }`}
                        >
                          {level}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1E293B] mb-1.5">
                      Téléphone de contact (+227) *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3.5" />
                      <input
                        type="tel"
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="Ex: 96 11 22 33"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-[#F2F6FA] text-[#1E293B] font-mono focus:outline-none focus:bg-white focus:border-[#0C74C9]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1E293B] mb-1.5">
                      Description de votre besoin *
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Décrivez précisément votre problème ou besoin..."
                      className="w-full p-3.5 text-sm border border-slate-200 bg-[#F2F6FA] text-[#1E293B] rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] transition-colors"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-[#64748B]">
                      <span>Minimum 10 caractères</span>
                      <span className="font-mono tabular-nums">{description.length} / 1200</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[48px] px-4 py-3 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-sm font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                  >
                    <Send className="w-4 h-4" />
                    <span>Envoyer la demande</span>
                  </button>
                </form>
              </div>
            </section>
          </div>
        )}

        {/* =====================================================================
            ONGLET 2 : SUIVI DE MES DEMANDES (Grille style BookingsScreen)
           ===================================================================== */}
        {activeView === 'suivi' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E293B]">
                  Suivi de vos demandes
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Historique de vos interventions et évaluations en temps réel.
                </p>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    ['all', 'Toutes'],
                    ['en_attente', 'En attente'],
                    ['en_cours', 'En cours'],
                    ['terminee', 'Terminées'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      statusFilter === val
                        ? 'bg-[#0C74C9] text-white'
                        : 'bg-[#F2F6FA] text-[#64748B] hover:text-[#1E293B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {myRequests.length === 0 ? (
              <div className="bg-[#F2F6FA] rounded-2xl p-8 sm:p-12 text-center space-y-3 max-w-lg mx-auto">
                <div className="w-14 h-14 rounded-full bg-[#E5F2FC] text-[#0C74C9] flex items-center justify-center mx-auto">
                  <Calendar className="w-6 h-6" />
                </div>
                <p className="text-sm sm:text-base font-bold text-[#1E293B]">
                  Aucune demande enregistrée
                </p>
                <p className="text-xs sm:text-sm text-[#64748B]">
                  Choisissez une prestation vérifiée et envoyez votre première demande à un partenaire à Niamey.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView('nouvelle')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  Demander un service
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myRequests.map((req) => {
                  const badge = STATUS_BADGES[req.status];
                  const svcTitle =
                    catalogServices.find((s) => s.id === req.verticalId)?.title ||
                    req.verticalId;

                  return (
                    <div
                      key={req.id}
                      className="bg-white rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] p-4 sm:p-5 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#1E293B]">
                            #{req.id}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <div>
                          <div className="text-[11px] font-medium text-[#0C74C9] truncate">
                            {svcTitle}
                          </div>
                          <p className="font-display text-sm sm:text-base font-bold text-[#1E293B] truncate">
                            {req.partnerName && req.partnerName !== req.partnerBusinessName
                              ? `${req.partnerBusinessName} (${req.partnerName})`
                              : req.partnerBusinessName}
                          </p>
                        </div>

                        <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                          {req.description}
                        </p>

                        <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-2 border-t border-slate-100">
                          <span className="flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 text-[#0C74C9] shrink-0" />
                            <span className="truncate">{req.niameyZone}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0 capitalize">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Urgence {req.urgency}</span>
                          </span>
                        </div>

                        {req.status === 'terminee' && req.declaredAmount !== null && (
                          <div className="bg-[#F2F6FA] rounded-xl px-3 py-2 text-xs font-mono tabular-nums text-[#0C74C9] font-semibold">
                            Montant déclaré :{' '}
                            <strong>{req.declaredAmount.toLocaleString('fr-FR')} FCFA</strong>
                            {req.hasReview ? ' · ✓ Évaluation publiée' : ' · À évaluer'}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-2 pt-1">
                        {canClientContactPartner(req) && (
                          <a
                            href={getClientToPartnerWhatsAppUrl(req)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}

                        {req.status === 'en_attente' && (
                          <button
                            type="button"
                            onClick={() => handleCancelRequest(req)}
                            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Annuler</span>
                          </button>
                        )}

                        {req.status === 'terminee' && !req.hasReview && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewTargetReq(req);
                              setRatingInput(5);
                              setCommentInput('');
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold text-white bg-[#FF9800] hover:bg-[#F59E0B] rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Star className="w-3.5 h-3.5 fill-white" />
                            <span>Noter</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setDisputeTargetReq(req);
                            setDisputeReason('');
                          }}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#64748B] bg-[#F2F6FA] hover:bg-slate-200/70 rounded-xl inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Litige</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Modal Mot de passe */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      {/* Modal Avis */}
      {reviewTargetReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-100 shadow-2xl">
            <h3 className="font-display text-base font-bold text-[#1E293B]">
              Évaluer {reviewTargetReq.partnerBusinessName}
            </h3>
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1E293B] mb-2">
                  Note (1 à 5 étoiles)
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingInput(star)}
                      className={`min-h-[44px] min-w-[44px] rounded-xl border font-mono text-sm font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        ratingInput >= star
                          ? 'bg-amber-50 border-[#FF9800] text-[#FF9800]'
                          : 'bg-[#F2F6FA] border-slate-200 text-slate-400'
                      }`}
                    >
                      <span>{star}</span>
                      <Star
                        className={`w-3.5 h-3.5 ${
                          ratingInput >= star ? 'fill-[#FF9800] text-[#FF9800]' : ''
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E293B] mb-1">
                  Commentaire *
                </label>
                <textarea
                  rows={3}
                  required
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Qualité, ponctualité, respect du devis..."
                  className="w-full p-3 text-sm bg-[#F2F6FA] border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewTargetReq(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#64748B] bg-[#F2F6FA] hover:bg-slate-200/70 rounded-xl cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#0C74C9] hover:bg-[#0072CE] rounded-xl cursor-pointer"
                >
                  Publier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Litige */}
      {disputeTargetReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-100 shadow-2xl">
            <h3 className="font-display text-base font-bold text-[#1E293B]">
              Signaler un litige sur #{disputeTargetReq.id}
            </h3>
            <form onSubmit={handleDisputeSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1E293B] mb-1">
                  Motif *
                </label>
                <textarea
                  rows={3}
                  required
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Écart de montant, prestation incomplète..."
                  className="w-full p-3 text-sm bg-[#F2F6FA] border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9]"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeTargetReq(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#64748B] bg-[#F2F6FA] hover:bg-slate-200/70 rounded-xl cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  Transmettre
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Consultation des Avis */}
      {inspectReviewsPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 border border-slate-100 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-[#1E293B]">
                Avis — {inspectReviewsPartner.partner.businessName}
              </h3>
              <button
                type="button"
                onClick={() => setInspectReviewsPartner(null)}
                className="min-h-[40px] px-3 text-xs font-bold text-[#0C74C9] bg-[#EBF4FF] rounded-xl cursor-pointer"
              >
                Fermer
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {inspectReviewsPartner.reviews.map((rev) => (
                <div key={rev.id} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#1E293B]">{rev.clientName}</span>
                    <span className="font-mono tabular-nums text-[#FF9800] font-bold">
                      ★ {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
