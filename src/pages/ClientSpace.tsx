import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageCircle,
  Search,
  Send,
  Star,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_SERVICES } from '../data/seedData';
import {
  cancelRequestByClient,
  createDispute,
  createServiceRequest,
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
  NIAMEY_ZONES,
  PartnerAggregatedStats,
  PartnerProfile,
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
import { getClientToPartnerWhatsAppUrl } from '../utils/whatsapp';
import { CardSkeleton } from '../components/Skeleton';

const STATUS_LABELS: Record<RequestStatus, string> = {
  en_attente: 'En attente de réponse',
  acceptee: 'Acceptée par le partenaire',
  refusee: 'Refusée',
  en_cours: 'Intervention en cours',
  terminee: 'Terminée',
  annulee: 'Annulée',
};

export const ClientSpace: React.FC = () => {
  const { currentUser } = useAuth();
  const location = useLocation();
  const incomingState = (location.state as {
    targetVertical?: VerticalId;
    targetPartnerId?: string;
    draft?: string;
  }) || {};

  const [services, setServices] = useState<ServiceVertical[]>(() => getServices());
  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>(() =>
    getServiceCategories()
  );
  const catalogServices = useMemo(
    () => (services.length > 0 ? services : DEFAULT_SERVICES),
    [services]
  );
  const categoriesList = useMemo(
    () => buildServiceCategoriesList(catalogServices, serviceCategories),
    [catalogServices, serviceCategories]
  );

  const [selectedVertical, setSelectedVertical] = useState<VerticalId>(
    incomingState.targetVertical || 'it_services'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (!incomingState.targetVertical) return 'all';
    const match = (getServices().length > 0 ? getServices() : DEFAULT_SERVICES).find(
      (s) => s.id === incomingState.targetVertical
    );
    return match?.categoryId || 'all';
  });
  const [serviceSearch, setServiceSearch] = useState<string>('');
  const [partners, setPartners] = useState<Array<PartnerProfile & { stats: PartnerAggregatedStats }>>([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(
    incomingState.targetPartnerId || ''
  );
  const [myRequests, setMyRequests] = useState<ServiceRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<RequestStatus | 'all'>('all');

  const [description, setDescription] = useState(incomingState.draft || '');
  const [urgency, setUrgency] = useState<UrgencyLevel>('normale');
  const [niameyZone, setNiameyZone] = useState<string>(
    currentUser?.niameyZone || NIAMEY_ZONES[0]
  );
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    whatsappUrl?: string;
  } | null>(null);

  const [reviewTargetReq, setReviewTargetReq] = useState<ServiceRequest | null>(null);
  const [ratingInput, setRatingInput] = useState<number>(5);
  const [commentInput, setCommentInput] = useState<string>('');

  const [disputeTargetReq, setDisputeTargetReq] = useState<ServiceRequest | null>(null);
  const [disputeReason, setDisputeReason] = useState<string>('');

  const [inspectReviewsPartner, setInspectReviewsPartner] = useState<{
    partner: PartnerProfile;
    reviews: Review[];
  } | null>(null);
  const [loadingData, setLoadingData] = useState<boolean>(true);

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
    const timer = setTimeout(() => setLoadingData(false), 300);
    const unsubServices = subscribeServices((list) => setServices(list));
    const unsubCategories = subscribeServiceCategories((cats) => setServiceCategories(cats));

    // Abonnement en direct aux demandes Firestore du client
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

    const handler = () => loadData();
    window.addEventListener('bukata-db-updated', handler);
    return () => {
      clearTimeout(timer);
      unsubServices();
      unsubCategories();
      if (unsubRequests) unsubRequests();
      window.removeEventListener('bukata-db-updated', handler);
    };
  }, [selectedVertical, currentUser, statusFilter]);

  const filteredCatalogServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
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
  }, [catalogServices, selectedCategory, serviceSearch]);

  const activeService =
    catalogServices.find((s) => s.id === selectedVertical) || catalogServices[0];
  const selectedPartner = partners.find((p) => p.uid === selectedPartnerId) || partners[0];

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackBanner(null);

    const effectiveClient =
      currentUser?.role === 'client'
        ? currentUser
        : {
            uid: 'client-amini-001',
            phone: '22796112233',
            syntheticEmail: '22796112233@bukata.app',
            fullName: 'Aminatou Mahamadou',
            role: 'client' as const,
            niameyZone,
            createdAt: new Date().toISOString(),
          };

    if (!selectedPartner) {
      setFeedbackBanner({
        type: 'error',
        text: 'Veuillez sélectionner un partenaire actif.',
      });
      return;
    }

    try {
      const created = await createServiceRequest({
        client: effectiveClient,
        partnerId: selectedPartner.uid,
        verticalId: selectedVertical,
        description,
        urgency,
        niameyZone,
      });
      setDescription('');
      setFeedbackBanner({
        type: 'success',
        text: `Demande #${created.id} transmise à ${created.partnerBusinessName}.`,
        whatsappUrl: getClientToPartnerWhatsAppUrl(created),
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

  return (
    <div className="space-y-8">
      {/* En-tête éditorial */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <p className="text-xs font-medium text-emerald-700">
              Niamey (Communes I à V) · {catalogServices.length} prestations · {categoriesList.length} catégories
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Trouvez un professionnel vérifié à Niamey
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Filtrez par catégorie de prestation, sélectionnez le service adapté puis un partenaire actif et décrivez votre besoin. Le règlement s’effectue directement auprès du partenaire après intervention.
            </p>
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={serviceSearch}
              onChange={(e) => setServiceSearch(e.target.value)}
              placeholder="Rechercher une prestation..."
              aria-label="Rechercher une prestation"
              className="w-full min-h-[40px] pl-10 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900"
            />
          </div>
        </div>

        {/* Sélecteur de catégories */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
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
                className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Sélecteur des prestations */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCatalogServices.length === 0 ? (
            <div className="col-span-full py-8 text-center text-xs text-slate-500">
              Aucune prestation ne correspond à votre filtre.
            </div>
          ) : (
            filteredCatalogServices.map((service) => {
              const isSelected = service.id === selectedVertical;
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => setSelectedVertical(service.id)}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50/70 text-slate-900 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`text-[11px] font-medium block ${
                            isSelected ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        >
                          {service.categoryLabel || 'Prestation'}
                        </span>
                        <span className="text-sm font-bold leading-snug block mt-0.5">
                          {service.title}
                        </span>
                      </div>
                      <span className="shrink-0 mt-0.5">
                        {getServiceIcon(service.id, service.categoryId)}
                      </span>
                    </div>
                    <p
                      className={`mt-2 text-xs leading-relaxed line-clamp-2 ${
                        isSelected ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {service.description}
                    </p>
                  </div>
                  <div
                    className={`mt-3 pt-2.5 border-t text-[11px] flex items-center flex-wrap gap-1.5 ${
                      isSelected
                        ? 'border-slate-800 text-slate-300'
                        : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    <span>{service.billingModelLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{service.targetPartnerCapacity}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {feedbackBanner && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm font-medium">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          {feedbackBanner.whatsappUrl && (
            <a
              href={feedbackBanner.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Notifier le partenaire sur WhatsApp</span>
            </a>
          )}
        </div>
      )}

      {/* Grille : Partenaires actifs + Formulaire */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                01. Partenaires actifs — {activeService?.title || 'Prestation sélectionnée'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Seuls les partenaires statut actif sont affichés.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {partners.length} disponible{partners.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="space-y-3">
            {loadingData ? (
              <div className="space-y-3">
                <CardSkeleton rows={2} />
                <CardSkeleton rows={2} />
              </div>
            ) : partners.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  Aucun partenaire disponible pour le moment
                </p>
                <p className="text-xs text-slate-500">
                  Aucun prestataire actif n’est enregistré pour cette filière dans la base Firestore.
                </p>
              </div>
            ) : (
              partners.map((partner) => {
              const isChosen = partner.uid === selectedPartner?.uid;
              return (
                <div
                  key={partner.uid}
                  onClick={() => setSelectedPartnerId(partner.uid)}
                  className={`p-5 rounded-2xl bg-white border transition-colors cursor-pointer ${
                    isChosen
                      ? 'border-slate-900 ring-1 ring-slate-900'
                      : 'border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900">
                          {partner.businessName}
                        </h3>
                        {partner.isExclusive && (
                          <span className="text-xs font-semibold text-amber-700">
                            · Partenaire Exclusif Agréé
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center flex-wrap gap-1.5 text-xs text-slate-500">
                        <span>Responsable : {partner.fullName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {partner.stats.averageRating !== null
                            ? `★ ${partner.stats.averageRating}/5 (${partner.stats.reviewCount} avis)`
                            : 'Nouveau partenaire'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {partner.stats.completedCount} terminée{partner.stats.completedCount > 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs font-mono tabular-nums font-semibold text-emerald-800 shrink-0">
                      {partner.indicativePriceLabel}
                    </p>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                    {partner.bio}
                  </p>

                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                    <div>
                      <span>Zones : {partner.zones.slice(0, 3).join(' · ')}</span>
                      {partner.zones.length > 3 && (
                        <span> · +{partner.zones.length - 3} autres</span>
                      )}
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
                          className="text-xs font-medium text-slate-700 underline hover:text-slate-900 cursor-pointer"
                        >
                          Avis ({partner.stats.reviewCount})
                        </button>
                      )}
                      <span
                        className={`font-semibold ${
                          isChosen ? 'text-emerald-700' : 'text-slate-700'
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

        {/* Formulaire de demande */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-lg font-bold text-slate-900">
            02. Envoyer votre demande
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Destinataire :{' '}
            <strong className="text-slate-900">
              {selectedPartner ? selectedPartner.businessName : 'Aucun'}
            </strong>
          </p>

          <form onSubmit={handleCreateRequest} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Quartier / Commune à Niamey *
              </label>
              <select
                value={niameyZone}
                onChange={(e) => setNiameyZone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {NIAMEY_ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Niveau d’urgence *
              </label>
              <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-lg">
                {(['normale', 'urgente', 'critique'] as UrgencyLevel[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setUrgency(level)}
                    className={`min-h-[38px] text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer ${
                      urgency === level
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Description de votre besoin *
              </label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Décrivez précisément votre problème ou besoin..."
                className="w-full p-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                <span>Minimum 10 caractères</span>
                <span className="font-mono tabular-nums">{description.length} / 1200</span>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] px-4 py-3 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Envoyer la demande</span>
            </button>
          </form>
        </div>
      </div>

      {/* Suivi des demandes */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              03. Suivi de vos demandes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Historique de vos interventions et évaluations.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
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
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === val
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {myRequests.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Aucune demande enregistrée.
            </p>
          ) : (
            myRequests.map((req) => (
              <div key={req.id} className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                      #{req.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-900">
                      {STATUS_LABELS[req.status]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{req.niameyZone}</span>
                    <span aria-hidden="true">·</span>
                    <span>Urgence {req.urgency}</span>
                  </div>

                  <p className="text-sm font-bold text-slate-900">
                    {req.partnerBusinessName} ({req.partnerName})
                  </p>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {req.description}
                  </p>

                  {req.status === 'terminee' && req.declaredAmount !== null && (
                    <p className="text-xs font-mono tabular-nums text-emerald-800 pt-1">
                      Montant déclaré :{' '}
                      <strong>{req.declaredAmount.toLocaleString('fr-FR')} FCFA</strong>
                      {req.hasReview ? ' · ✓ Évaluation publiée' : ' · En attente de votre note'}
                    </p>
                  )}
                </div>

                <div className="flex items-center flex-wrap gap-2 shrink-0">
                  <a
                    href={getClientToPartnerWhatsAppUrl(req)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>

                  {req.status === 'en_attente' && (
                    <button
                      type="button"
                      onClick={() => handleCancelRequest(req)}
                      className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-200 hover:bg-red-50 rounded-lg flex items-center gap-1 cursor-pointer"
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
                      className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      <span>Noter</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setDisputeTargetReq(req);
                      setDisputeReason('');
                    }}
                    className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Litige</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Modal Avis */}
      {reviewTargetReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-200 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Évaluer {reviewTargetReq.partnerBusinessName}
            </h3>
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Note (1 à 5 étoiles)
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRatingInput(star)}
                      className={`min-h-[44px] min-w-[44px] rounded-lg border font-mono text-sm font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        ratingInput >= star
                          ? 'bg-amber-50 border-amber-400 text-amber-800'
                          : 'bg-white border-slate-200 text-slate-400'
                      }`}
                    >
                      <span>{star}</span>
                      <Star
                        className={`w-3.5 h-3.5 ${
                          ratingInput >= star ? 'fill-amber-400 text-amber-500' : ''
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Commentaire *
                </label>
                <textarea
                  rows={3}
                  required
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Qualité, ponctualité, respect du devis..."
                  className="w-full p-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewTargetReq(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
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
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-200 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Signaler un litige sur #{disputeTargetReq.id}
            </h3>
            <form onSubmit={handleDisputeSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motif *
                </label>
                <textarea
                  rows={3}
                  required
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Écart de montant, prestation incomplète..."
                  className="w-full p-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeTargetReq(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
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
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 border border-slate-200 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Avis — {inspectReviewsPartner.partner.businessName}
              </h3>
              <button
                type="button"
                onClick={() => setInspectReviewsPartner(null)}
                className="min-h-[40px] px-3 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Fermer
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {inspectReviewsPartner.reviews.map((rev) => (
                <div key={rev.id} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{rev.clientName}</span>
                    <span className="font-mono tabular-nums text-amber-700 font-bold">
                      ★ {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{rev.comment}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
