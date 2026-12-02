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
import { useAuth } from '../context/AuthContext';
import {
  fetchServicesCatalogFromFirestore,
  getServiceCategories,
  getServices,
  getVisiblePartnersForClient,
  initializeAllBaseCollections,
  subscribePartners,
  subscribeServiceCategories,
  subscribeServices,
} from '../services/dataService';
import {
  PartnerProfile,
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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState<ServiceCategory[]>(() => getServiceCategories());
  const [services, setServices] = useState<ServiceVertical[]>(() => getServices());
  const [partners, setPartners] = useState<PartnerProfile[]>(() =>
    getVisiblePartnersForClient()
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => searchParams.get('categorie') || 'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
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
    const unsubPartners = subscribePartners((list) => setPartners(list));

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
    const q = searchQuery.trim().toLowerCase();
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
  }, [visibleServices, selectedCategoryId, searchQuery]);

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
    <div className="max-w-6xl mx-auto space-y-10 pb-16">
      {/* Navigation de retour */}
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/"
          className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour à l’accueil</span>
        </Link>

        <button
          type="button"
          onClick={() => loadFromFirestore(true)}
          disabled={refreshing}
          className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-400 rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Actualisation...' : 'Actualiser le catalogue'}</span>
        </button>
      </div>

      {/* En-tête éditorial */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium text-emerald-700">
              Niamey, République du Niger · Catalogue en direct Firestore
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight text-balance leading-tight">
              Nos services ou filières
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Consultez l’ensemble des catégories et prestations disponibles sur MS-Bukata. Chaque filière réunit des professionnels vérifiés à Niamey avec des modalités claires et un règlement direct après intervention.
            </p>
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un service ou mot-clé..."
              aria-label="Rechercher dans nos services ou filières"
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900"
            />
          </div>
        </div>

        {/* Métriques tabulaires */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-100">
          <div className="flex items-baseline justify-between sm:block">
            <span className="text-xs text-slate-500">Catégories actives</span>
            <p className="font-display text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {activeCategories.filter((c) =>
                visibleServices.some((s) => (s.categoryId || 'autres') === c.id)
              ).length}
            </p>
          </div>
          <div className="flex items-baseline justify-between sm:block">
            <span className="text-xs text-slate-500">Services ou filières</span>
            <p className="font-display text-2xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
              {visibleServices.length}
            </p>
          </div>
          <div className="flex items-baseline justify-between sm:block">
            <span className="text-xs text-slate-500">Partenaires certifiés actifs</span>
            <p className="font-display text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {activePartnersCount}
            </p>
          </div>
        </div>

        {/* Barre de filtrage par catégorie */}
        {activeCategories.length > 0 && visibleServices.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pt-2 pb-1">
            <button
              type="button"
              onClick={() => handleSelectCategory('all')}
              className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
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
                  className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* État d'erreur */}
      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-red-900">
              Erreur de lecture Cloud Firestore
            </p>
            <p className="text-xs text-red-700">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => loadFromFirestore(true)}
            className="min-h-[40px] px-4 py-2 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold rounded-xl shrink-0 cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* État de chargement initial */}
      {loading && services.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-slate-200" />
                <div className="h-3 w-28 rounded bg-slate-200" />
              </div>
              <div className="h-5 w-3/4 rounded bg-slate-200" />
              <div className="h-12 w-full rounded bg-slate-100" />
              <div className="h-10 w-full rounded-xl bg-slate-200" />
            </div>
          ))}
        </div>
      ) : visibleServices.length === 0 ? (
        /* État vide : aucune donnée encore enregistrée dans Firestore */
        <section className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Database className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Aucun service ou catégorie enregistré dans Firestore
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Les collections Firestore « serviceCategories » et « services » ne contiennent pas encore de documents publiés.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {currentUser?.role === 'admin' && (
              <button
                type="button"
                onClick={handleInitializeCatalogAsAdmin}
                disabled={initializingAdminCatalog}
                className="min-h-[42px] px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {initializingAdminCatalog
                  ? 'Initialisation en cours...'
                  : 'Initialiser les catégories et services dans Firestore'}
              </button>
            )}
            <button
              type="button"
              onClick={() => loadFromFirestore(true)}
              className="min-h-[42px] px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl cursor-pointer"
            >
              Actualiser depuis Firestore
            </button>
          </div>
        </section>
      ) : groupedServices.length === 0 ? (
        /* Aucun résultat après recherche */
        <section className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            Aucun service ou filière ne correspond à votre recherche.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              handleSelectCategory('all');
            }}
            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            Afficher toutes les catégories
          </button>
        </section>
      ) : (
        /* Liste structurée des catégories et services Firestore */
        <div className="space-y-12">
          {groupedServices.map(({ category, services: categoryServices }, catIndex) => {
            const indexLabel = String(catIndex + 1).padStart(2, '0');
            return (
              <section key={category.id} className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="space-y-1 max-w-2xl">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                      {indexLabel}. {category.label}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {category.description}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                    {categoryServices.length} prestation{categoryServices.length > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {categoryServices.map((svc) => {
                    const activeForSvc = getActivePartnersCountForService(svc.id);
                    return (
                      <article
                        key={svc.id}
                        className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between hover:border-slate-300 transition-colors"
                      >
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                              {getServiceIcon(svc.id, svc.categoryId)}
                            </div>
                            <div className="text-right text-[11px] text-slate-500 font-medium leading-snug">
                              <span>{svc.billingModelLabel}</span>
                              <span className="block text-slate-400">
                                {svc.settlementCycleLabel}
                              </span>
                            </div>
                          </div>

                          <div>
                            <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                              {svc.title}
                            </h3>
                            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                              {svc.description}
                            </p>
                          </div>

                          <div className="space-y-1.5 pt-3 border-t border-slate-100">
                            <p className="text-[11px] font-semibold text-slate-500">
                              Exemples d’interventions
                            </p>
                            {svc.examples.slice(0, 4).map((example, exIdx) => (
                              <div
                                key={exIdx}
                                className="text-xs text-slate-700 flex items-start gap-2"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                <span>{example}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="pt-5 mt-5 border-t border-slate-100 space-y-3">
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-slate-400" />
                              <span className="font-mono tabular-nums font-semibold text-slate-900">
                                {activeForSvc}
                              </span>{' '}
                              partenaire{activeForSvc > 1 ? 's' : ''} actif{activeForSvc > 1 ? 's' : ''}
                            </span>
                            <span className="text-emerald-700 font-medium">
                              {svc.targetPartnerCapacity}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRequestService(svc.id)}
                            className="w-full min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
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
            );
          })}
        </div>
      )}

      {/* Section d'engagement et orientation */}
      <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            <span>Prestataires vérifiés à Niamey · Règlement direct</span>
          </div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Besoin d’un professionnel dès aujourd’hui ?
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Sélectionnez un service ci-dessus ou consultez directement les fiches détaillées de nos partenaires certifiés actifs par quartier à Niamey.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/#partenaires"
            className="min-h-[42px] px-5 py-2.5 bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>Voir les partenaires</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
};
