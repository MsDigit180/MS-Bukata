import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Database,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useAuth } from '../context/AuthContext';
import { ServiceVisual } from '../components/ServiceVisual';
import { formatCfa } from '../data/mobileCatalog';
import {
  fetchServicesCatalogFromFirestore,
  getServiceCategories,
  getServices,
  getVisiblePartnersForClient,
  initializeAllBaseCollections,
  subscribePartnerPublic,
  subscribeServiceCategories,
  subscribeServices,
} from '../services/dataService';
import {
  PartnerPublicProfile,
  ServiceCategory,
  ServiceVertical,
  VerticalId,
} from '../types/models';
import {
  buildServiceCategoriesList,
  getServiceIcon,
  groupServicesByCategory,
} from '../utils/serviceCatalog';

export const ServicesCatalogPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { searchQuery: headerSearchQuery, setSearchQuery: setHeaderSearchQuery, servicesCatalog } = useAppStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState<ServiceCategory[]>(() => getServiceCategories());
  const [services, setServices] = useState<ServiceVertical[]>(() => getServices());
  const [partners, setPartners] = useState<PartnerPublicProfile[]>(() =>
    getVisiblePartnersForClient()
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => searchParams.get('categorie') || 'all'
  );
  const [loading, setLoading] = useState<boolean>(services.length === 0);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [initializingAdminCatalog, setInitializingAdminCatalog] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadFromFirestore = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading((prev) => prev || getServices().length === 0);
    }
    setErrorMessage(null);
    try {
      const result = await fetchServicesCatalogFromFirestore();
      setCategories(result.categories);
      setServices(result.services);
      setPartners(result.partners);
    } catch (err) {
      let friendly = 'Impossible de charger les catégories et services depuis Firestore.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed.error) friendly = parsed.error;
        } catch {
          friendly = err.message;
        }
      }
      setErrorMessage(friendly);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFromFirestore(false);
    const unsubCats = subscribeServiceCategories((cats) => setCategories(cats));
    const unsubServices = subscribeServices((list) => setServices(list));
    const unsubPartners = subscribePartnerPublic((list) => setPartners(list));

    return () => {
      unsubCats();
      unsubServices();
      unsubPartners();
    };
  }, [loadFromFirestore]);

  useEffect(() => {
    const paramCat = searchParams.get('categorie');
    if (paramCat) {
      setSelectedCategoryId(paramCat);
    }
  }, [searchParams]);

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    if (categoryId === 'all') {
      searchParams.delete('categorie');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ categorie: categoryId }, { replace: true });
    }
  };

  const activeCategories = useMemo(
    () => buildServiceCategoriesList(services, categories),
    [services, categories]
  );

  const inactiveCategoryIds = useMemo(
    () => new Set(categories.filter((c) => c.isActive === false).map((c) => c.id)),
    [categories]
  );

  const visibleServices = useMemo(
    () =>
      services.filter((svc) => !inactiveCategoryIds.has(svc.categoryId)),
    [services, inactiveCategoryIds]
  );

  const filteredServices = useMemo(() => {
    const q = headerSearchQuery.trim().toLowerCase();
    return visibleServices.filter((svc) => {
      const matchCat =
        selectedCategoryId === 'all' ||
        (svc.categoryId || 'autres') === selectedCategoryId;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        svc.title.toLowerCase().includes(q) ||
        svc.shortTitle.toLowerCase().includes(q) ||
        (svc.categoryLabel || '').toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q) ||
        svc.examples.some((ex) => ex.toLowerCase().includes(q))
      );
    });
  }, [visibleServices, selectedCategoryId, headerSearchQuery]);

  const groupedServices = useMemo(
    () => groupServicesByCategory(filteredServices, categories),
    [filteredServices, categories]
  );

  const activePartnersCount = useMemo(
    () => partners.filter((p) => p.status === 'actif').length,
    [partners]
  );

  const getActivePartnersCountForService = (serviceId: VerticalId): number =>
    partners.filter((p) => p.status === 'actif' && p.verticalId === serviceId).length;

  const handleRequestService = (verticalId: VerticalId) => {
    if (!currentUser) {
      navigate('/connexion', {
        state: {
          from: '/client',
          verticalId,
        },
      });
    } else if (currentUser.role === 'client') {
      navigate('/client', {
        state: {
          targetVertical: verticalId,
        },
      });
    } else if (currentUser.role === 'partner') {
      navigate('/partenaire');
    } else if (currentUser.role === 'admin') {
      navigate('/admin');
    }
  };

  const handleInitializeCatalogAsAdmin = async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setInitializingAdminCatalog(true);
    setErrorMessage(null);
    try {
      await initializeAllBaseCollections(currentUser);
      await loadFromFirestore(true);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erreur lors de la synchronisation Firestore.'
      );
    } finally {
      setInitializingAdminCatalog(false);
    }
  };

  return (
    <div className="bg-white min-h-full pb-28 lg:pb-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-6 lg:space-y-8">
        {/* Navigation de retour */}
        <div className="flex items-center justify-between gap-4">
          <Link
            to="/"
            className="text-xs font-semibold text-[#0C74C9] hover:underline inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Retour à l’accueil</span>
          </Link>

          <button
            type="button"
            onClick={() => loadFromFirestore(true)}
            disabled={refreshing}
            className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-[#0C74C9] bg-[#F2F6FA] hover:bg-[#EBF4FF] rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Actualisation...' : 'Actualiser'}</span>
          </button>
        </div>

        {/* En-tête héro MS-Bukata */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#063868] via-[#0C74C9] to-[#0072CE] text-white p-5 sm:p-8 shadow-sm space-y-5">
          <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-white/10 pointer-events-none" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#FF9800]">
                Niamey, République du Niger · Catalogue en direct Firestore
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance leading-tight">
                Nos services & filières vérifiées
              </h1>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                Consultez l’ensemble des catégories et prestations disponibles sur MS-Bukata avec des modalités claires et un règlement direct après intervention.
              </p>
            </div>

            <div className="relative w-full lg:w-80 shrink-0">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={headerSearchQuery}
                onChange={(e) => setHeaderSearchQuery(e.target.value)}
                placeholder="Rechercher un service ou mot-clé..."
                aria-label="Rechercher dans nos services ou filières"
                className="w-full min-h-[44px] pl-10 pr-4 py-2 text-xs bg-white rounded-full text-[#1E293B] placeholder:text-[#64748B] focus:outline-none shadow-sm"
              />
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-3 pt-4 border-t border-white/15">
            <div>
              <span className="text-[11px] text-white/75 block">Catégories actives</span>
              <p className="font-display text-lg sm:text-2xl font-bold font-mono tabular-nums">
                {activeCategories.filter((c) =>
                  visibleServices.some((s) => (s.categoryId || 'autres') === c.id)
                ).length}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-white/75 block">Services</span>
              <p className="font-display text-lg sm:text-2xl font-bold font-mono tabular-nums">
                {visibleServices.length}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-white/75 block">Partenaires actifs</span>
              <p className="font-display text-lg sm:text-2xl font-bold font-mono tabular-nums text-[#FF9800]">
                {activePartnersCount}
              </p>
            </div>
          </div>
        </section>

        {/* Barre de filtrage par catégorie */}
        {activeCategories.length > 0 && visibleServices.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => handleSelectCategory('all')}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-[#0C74C9] text-white shadow-xs'
                  : 'bg-[#F2F6FA] text-[#1E293B] hover:bg-[#EBF4FF] hover:text-[#0C74C9]'
              }`}
            >
              Toutes ({visibleServices.length})
            </button>
            {activeCategories.map((cat) => {
              const count = visibleServices.filter(
                (s) => (s.categoryId || 'autres') === cat.id
              ).length;
              if (count === 0) return null;
              const isSelected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0C74C9] text-white shadow-xs'
                      : 'bg-[#F2F6FA] text-[#1E293B] hover:bg-[#EBF4FF] hover:text-[#0C74C9]'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* État d'erreur */}
        {errorMessage && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-rose-900">
                Erreur de lecture Cloud Firestore
              </p>
              <p className="text-xs text-rose-700">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => loadFromFirestore(true)}
              className="min-h-[40px] px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shrink-0 cursor-pointer"
            >
              Réessayer
            </button>
          </div>
        )}

        {/* État de chargement initial */}
        {loading && services.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-slate-100 shadow-xs p-5 space-y-4 animate-pulse"
              >
                <div className="h-32 w-full rounded-xl bg-slate-100" />
                <div className="h-5 w-3/4 rounded bg-slate-100" />
                <div className="h-10 w-full rounded-xl bg-slate-100" />
              </div>
            ))}
          </div>
        ) : visibleServices.length === 0 ? (
          <section className="bg-[#F2F6FA] rounded-2xl p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EBF4FF] text-[#0C74C9] flex items-center justify-center mx-auto">
              <Database className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h2 className="font-display text-lg font-bold text-[#1E293B]">
                Aucun service ou catégorie enregistré dans Firestore
              </h2>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Les collections Firestore « serviceCategories » et « services » ne contiennent pas encore de documents publiés.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  onClick={handleInitializeCatalogAsAdmin}
                  disabled={initializingAdminCatalog}
                  className="min-h-[42px] px-5 py-2 bg-[#FF9800] hover:bg-[#F59E0B] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {initializingAdminCatalog
                    ? 'Initialisation en cours...'
                    : 'Initialiser les catégories et services dans Firestore'}
                </button>
              )}
              <button
                type="button"
                onClick={() => loadFromFirestore(true)}
                className="min-h-[42px] px-5 py-2 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                Actualiser depuis Firestore
              </button>
            </div>
          </section>
        ) : groupedServices.length === 0 ? (
          <section className="bg-[#F2F6FA] rounded-2xl p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[#1E293B]">
              Aucun service ou filière ne correspond à votre recherche.
            </p>
            <button
              type="button"
              onClick={() => {
                setHeaderSearchQuery('');
                handleSelectCategory('all');
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-bold text-[#0C74C9] hover:underline cursor-pointer"
            >
              Afficher toutes les catégories
            </button>
          </section>
        ) : (
          <div id="catalog-services-section" className="space-y-10">
            {groupedServices.map(({ category, services: categoryServices }) => (
              <section key={category.id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="space-y-0.5 max-w-2xl">
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight">
                      {category.label}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      {category.description}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-bold text-[#0C74C9] shrink-0">
                    {categoryServices.length} prestation{categoryServices.length > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                  {categoryServices.map((svc) => {
                    const activeForSvc = getActivePartnersCountForService(svc.id);
                    const visualItem = servicesCatalog.find((m) => m.verticalId === svc.id);

                    return (
                      <article
                        key={svc.id}
                        className="bg-white rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_6px_18px_rgba(15,23,42,0.08)] overflow-hidden flex flex-col justify-between transition-all"
                      >
                        <div>
                          {visualItem ? (
                            <ServiceVisual service={visualItem} className="aspect-[16/9] w-full" />
                          ) : (
                            <div className="aspect-[16/9] w-full bg-gradient-to-br from-[#F2F6FA] via-[#E8F1FA] to-[#DCEBFA] flex items-center justify-center">
                              <div className="w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center">
                                {getServiceIcon(svc.id, svc.categoryId)}
                              </div>
                            </div>
                          )}

                          <div className="p-4 sm:p-5 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="font-display text-base font-bold text-[#1E293B] leading-snug">
                                {svc.title}
                              </h3>
                              {visualItem && (
                                <span className="text-xs font-bold text-[#0C74C9] tabular-nums shrink-0">
                                  {formatCfa(visualItem.priceFcfa)}
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-[#64748B] leading-relaxed">
                              {svc.description}
                            </p>

                            <div className="space-y-1.5 pt-2.5 border-t border-slate-100">
                              {svc.examples.slice(0, 3).map((example, exIdx) => (
                                <div
                                  key={exIdx}
                                  className="text-xs text-[#1E293B] flex items-start gap-2"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0C74C9] shrink-0 mt-0.5" />
                                  <span>{example}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-slate-100 space-y-3">
                          <div className="flex items-center justify-between text-xs text-[#64748B]">
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-[#0C74C9]" />
                              <span className="font-mono tabular-nums font-semibold text-[#1E293B]">
                                {activeForSvc}
                              </span>{' '}
                              partenaire{activeForSvc > 1 ? 's' : ''} actif{activeForSvc > 1 ? 's' : ''}
                            </span>
                            <span className="text-[#0C74C9] font-semibold">
                              {svc.targetPartnerCapacity}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRequestService(svc.id)}
                            className="w-full min-h-[42px] px-4 py-2 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Demander ce service</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* Section d'engagement et orientation */}
        <section className="bg-gradient-to-r from-[#063868] to-[#0C74C9] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-sm">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[#FF9800] text-xs font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>Prestataires vérifiés à Niamey · Règlement direct</span>
            </div>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Besoin d’un professionnel dès aujourd’hui ?
            </h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              Sélectionnez un service ci-dessus ou explorez directement les prestations populaires depuis l’accueil.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/"
              className="min-h-[42px] px-5 py-2.5 bg-[#FF9800] hover:bg-[#F59E0B] text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-xs"
            >
              <span>Retour à l’accueil</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
