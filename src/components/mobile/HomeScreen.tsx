import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Heart,
  Plus,
  Star,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import {
  MobileServiceItem,
  PROMO_BANNERS,
  PromoBannerItem,
  formatCfa,
} from '../../data/mobileCatalog';
import { mapFirestoreCategoryToVisualId } from '../../utils/serviceCatalog';
import { CategoryIllustration, ServiceVisual } from '../ServiceVisual';

export const HomeScreen: React.FC = () => {
  const {
    searchQuery,
    setSearchQuery,
    selectedCategoryId,
    setSelectedCategoryId,
    serviceCategoriesList,
    catalogLoaded,
    servicesCatalog,
    setSelectedServiceDetail,
    addToCart,
    cart,
    favorites,
    toggleFavorite,
    setActiveTab,
    showAllCategoriesGrid,
    setShowAllCategoriesGrid,
  } = useAppStore();

  const [bannerIndex, setBannerIndex] = useState(0);
  const [showAllPopular, setShowAllPopular] = useState(false);
  const [showAllServices, setShowAllServices] = useState(true);
  const allServicesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % PROMO_BANNERS.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.serviceId, item.quantity);
    }
    return map;
  }, [cart]);

  const availableCategories = useMemo(
    () =>
      serviceCategoriesList.filter((cat) =>
        servicesCatalog.some((s) => (s.firestoreCategoryId || s.categoryId) === cat.id)
      ),
    [serviceCategoriesList, servicesCatalog]
  );

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return servicesCatalog.filter((svc) => {
      const catKey = svc.firestoreCategoryId || svc.categoryId;
      const catOk = selectedCategoryId === 'all' || catKey === selectedCategoryId;
      if (!catOk) return false;
      if (!q) return true;
      return (
        svc.title.toLowerCase().includes(q) ||
        svc.categoryLabel.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q)
      );
    });
  }, [servicesCatalog, selectedCategoryId, searchQuery]);

  const allPopularServices = useMemo(
    () => servicesCatalog.filter((s) => s.isPopular),
    [servicesCatalog]
  );

  const popularDesktopServices = useMemo(
    () => (showAllPopular ? allPopularServices : allPopularServices.slice(0, 4)),
    [allPopularServices, showAllPopular]
  );

  const popularMobileServices = useMemo(
    () => (showAllPopular ? allPopularServices : allPopularServices.slice(0, 5)),
    [allPopularServices, showAllPopular]
  );

  const displayedServices = useMemo(() => {
    if (showAllServices || searchQuery.trim() || selectedCategoryId !== 'all') {
      return filteredServices;
    }
    return filteredServices.slice(0, 8);
  }, [filteredServices, showAllServices, searchQuery, selectedCategoryId]);

  const activeCategoryObj = availableCategories.find((c) => c.id === selectedCategoryId);

  const handleCategoryClick = (catId: string) => {
    if (selectedCategoryId === catId) {
      setSelectedCategoryId('all');
    } else {
      setSelectedCategoryId(catId);
      setShowAllServices(true);
      allServicesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleBannerAction = (banner: PromoBannerItem) => {
    if (banner.targetCategory === 'offres') {
      setActiveTab('offres');
    } else if (banner.targetCategory) {
      const match = availableCategories.find(
        (c) =>
          c.id === banner.targetCategory ||
          mapFirestoreCategoryToVisualId(c.id) === banner.targetCategory
      );
      setSelectedCategoryId(match ? match.id : 'all');
      setShowAllServices(true);
      allServicesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderBannerCard = (banner: PromoBannerItem, heightClass = 'h-36 sm:h-40 lg:h-44') => (
    <div
      key={banner.id}
      onClick={() => handleBannerAction(banner)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleBannerAction(banner);
        }
      }}
      className={`relative ${heightClass} rounded-2xl overflow-hidden shadow-sm bg-[#0C74C9] cursor-pointer group`}
    >
      {banner.image && (
        <img
          src={banner.image}
          alt={banner.title}
          loading={banner.id === 'promo_elec_solaire' ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />
      )}
      <div
        className={`absolute inset-0 bg-gradient-to-r ${banner.gradientClass} p-4 sm:p-5 flex flex-col justify-between`}
      >
        <div className="space-y-1 max-w-[82%]">
          <h2 className="font-display text-base sm:text-[17px] font-bold text-white leading-tight">
            {banner.title}
          </h2>
          <p className="text-[11px] sm:text-xs text-white/90 leading-snug line-clamp-2">
            {banner.subtitle}
          </p>
        </div>
        <div>
          <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#FF9800] text-white text-[11px] font-bold shadow-xs">
            {banner.ctaLabel}
          </span>
        </div>
      </div>
    </div>
  );

  const renderServiceCard = (svc: MobileServiceItem, compactHorizontal = false) => {
    const qty = cartQtyMap.get(svc.id) || 0;
    const isFav = favorites.includes(svc.id);

    return (
      <div
        key={svc.id}
        onClick={() => setSelectedServiceDetail(svc)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedServiceDetail(svc);
          }
        }}
        className={`bg-white rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:shadow-[0_6px_18px_rgba(15,23,42,0.08)] overflow-hidden flex flex-col justify-between transition-all active:scale-[0.99] cursor-pointer text-left ${
          compactHorizontal ? 'w-[172px] shrink-0 snap-start' : 'w-full'
        }`}
      >
        <div>
          <div className="relative">
            <ServiceVisual
              service={svc}
              className={
                compactHorizontal
                  ? 'aspect-[4/3] w-full'
                  : 'aspect-[4/3] w-full'
              }
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(svc.id);
              }}
              aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/95 backdrop-blur-xs flex items-center justify-center shadow-xs text-slate-500 hover:text-rose-500 cursor-pointer"
            >
              <Heart
                className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`}
              />
            </button>
          </div>

          <div className="p-2.5 sm:p-3 pb-1.5 space-y-1">
            <div className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate">
              {svc.categoryLabel}
            </div>
            <h3 className="font-display text-[13px] sm:text-sm font-bold text-[#1E293B] leading-snug line-clamp-2 min-h-[36px] sm:min-h-[40px]">
              {svc.title}
            </h3>
            <div className="flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#1E293B] tabular-nums">
              <Star className="w-3.5 h-3.5 text-[#FF9800] fill-[#FF9800] shrink-0" />
              <span>{svc.rating > 0 ? svc.rating.toFixed(1) : '0.0'}</span>
              {svc.reviewCount > 0 && (
                <span className="text-[10px] sm:text-[11px] text-[#64748B] font-normal">
                  ({svc.reviewCount})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3 pt-1.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[13px] sm:text-sm font-bold text-[#0C74C9] tabular-nums leading-tight truncate">
              {svc.priceFcfa > 0 ? formatCfa(svc.priceFcfa) : 'Sur devis'}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#64748B] truncate">
              {svc.unitLabel}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              addToCart(svc.id);
            }}
            aria-label={`Ajouter ${svc.title} au panier`}
            className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-xs transition-all cursor-pointer"
          >
            {qty > 0 ? (
              <span className="text-xs font-bold tabular-nums">{qty}</span>
            ) : (
              <Plus className="w-4 h-4 stroke-[2.5]" />
            )}
          </button>
        </div>
      </div>
    );
  };

  const activeBanner = PROMO_BANNERS[bannerIndex];
  const nextBanner = PROMO_BANNERS[(bannerIndex + 1) % PROMO_BANNERS.length];

  return (
    <div className="bg-white min-h-full pb-28 lg:pb-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-6 lg:space-y-8">
        {/* Carrousel promotionnel adaptatif */}
        <section aria-label="Promotions en cours" className="space-y-2.5">
          {/* Mobile (< 768px) : 1 bannière pleine largeur avec pagination */}
          <div className="md:hidden">
            {renderBannerCard(activeBanner, 'h-36 sm:h-40')}
          </div>

          {/* Tablette (768px..1023px) : 2 bannières côte à côte */}
          <div className="hidden md:grid lg:hidden grid-cols-2 gap-4">
            {renderBannerCard(activeBanner, 'h-40')}
            {renderBannerCard(nextBanner, 'h-40')}
          </div>

          {/* Ordinateur (>= 1024px) : 3 bannières équilibrées */}
          <div className="hidden lg:grid grid-cols-3 gap-5">
            {PROMO_BANNERS.map((banner) => renderBannerCard(banner, 'h-44'))}
          </div>

          {/* Pagination Dots (Mobile & Tablette) */}
          <div className="flex lg:hidden items-center justify-center gap-1.5">
            {PROMO_BANNERS.map((banner, idx) => {
              const isActive = idx === bannerIndex;
              return (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => setBannerIndex(idx)}
                  aria-label={`Afficher la bannière ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    isActive ? 'w-5 bg-[#0C74C9]' : 'w-2 bg-slate-300 hover:bg-slate-400'
                  }`}
                />
              );
            })}
          </div>
        </section>

        {/* Section « Toutes les catégories » */}
        {availableCategories.length > 0 && (
          <section className="space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] sm:text-lg font-bold text-[#1E293B]">
                Toutes les catégories
              </h2>
              <button
                type="button"
                onClick={() => setShowAllCategoriesGrid(!showAllCategoriesGrid)}
                className="text-xs sm:text-sm font-semibold text-[#0C74C9] hover:underline cursor-pointer"
              >
                {showAllCategoriesGrid ? 'Réduire' : 'Voir tout'}
              </button>
            </div>

            <div className="grid grid-cols-3 min-[380px]:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 min-[380px]:gap-2.5 sm:gap-3 lg:gap-4">
              {availableCategories.map((cat) => {
                const isSelected = selectedCategoryId === cat.id;
                const visualCatId = mapFirestoreCategoryToVisualId(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryClick(cat.id)}
                    className="flex flex-col items-center gap-1.5 group cursor-pointer focus:outline-none min-w-0"
                  >
                    <div
                      className={`w-full aspect-square rounded-2xl flex items-center justify-center p-2 sm:p-3 transition-all relative ${
                        isSelected
                          ? 'bg-[#E5F2FC] ring-2 ring-[#0C74C9]'
                          : 'bg-[#F2F6FA] group-hover:bg-[#E7F0F9]'
                      }`}
                    >
                      <CategoryIllustration
                        categoryId={visualCatId}
                        className="w-9 h-9 min-[380px]:w-10 min-[380px]:h-10 sm:w-11 sm:h-11"
                      />
                      {isSelected && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#0C74C9] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11px] sm:text-xs text-center leading-tight line-clamp-2 w-full break-words ${
                        isSelected ? 'font-bold text-[#0C74C9]' : 'font-medium text-[#1E293B]'
                      }`}
                    >
                      {cat.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {showAllCategoriesGrid && (
              <div className="bg-[#F2F6FA] rounded-2xl p-3 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs sm:text-sm font-bold text-[#1E293B]">
                    Détail des {availableCategories.length} catégorie
                    {availableCategories.length > 1 ? 's' : ''} à Niamey
                  </span>
                  {selectedCategoryId !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId('all')}
                      className="text-xs font-semibold text-[#0C74C9] hover:underline cursor-pointer"
                    >
                      Tout afficher
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {availableCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setShowAllCategoriesGrid(false);
                        allServicesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="w-full text-left bg-white rounded-xl p-2.5 sm:p-3 flex items-center gap-2.5 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <CategoryIllustration
                        categoryId={mapFirestoreCategoryToVisualId(cat.id)}
                        className="w-9 h-9 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#1E293B] truncate">
                          {cat.label}
                        </div>
                        <div className="text-[11px] text-[#64748B] line-clamp-1">
                          {cat.description}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Section « Services populaires » */}
        {!searchQuery.trim() && selectedCategoryId === 'all' && allPopularServices.length > 0 && (
          <section className="space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[15px] sm:text-lg font-bold text-[#1E293B]">
                Services populaires
              </h2>
              <button
                type="button"
                onClick={() => setShowAllPopular(!showAllPopular)}
                className="text-xs sm:text-sm font-semibold text-[#0C74C9] hover:underline cursor-pointer"
              >
                {showAllPopular ? 'Réduire' : 'Voir tout'}
              </button>
            </div>

            {/* Mobile (< 768px) : Carrousel horizontal */}
            <div className="flex md:hidden gap-3 overflow-x-auto no-scrollbar snap-x pb-1">
              {popularMobileServices.map((svc) => renderServiceCard(svc, true))}
            </div>

            {/* Tablette & Ordinateur (>= 768px) : Grille fluide 3 ou 4 colonnes */}
            <div className="hidden md:grid md:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-5">
              {popularDesktopServices.map((svc) => renderServiceCard(svc, false))}
            </div>
          </section>
        )}

        {/* Section « Tous les services » */}
        <section
          id="all-services-section"
          ref={allServicesRef}
          className="space-y-3 sm:space-y-4 scroll-mt-24"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-[15px] sm:text-lg font-bold text-[#1E293B] truncate">
                {activeCategoryObj ? activeCategoryObj.label : 'Tous les services'}
              </h2>
              {(selectedCategoryId !== 'all' || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('all');
                    setSearchQuery('');
                  }}
                  className="text-xs font-semibold text-[#0C74C9] hover:underline cursor-pointer"
                >
                  Réinitialiser le filtre ({filteredServices.length} résultat
                  {filteredServices.length > 1 ? 's' : ''})
                </button>
              )}
            </div>
            {filteredServices.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllServices(!showAllServices)}
                className="text-xs sm:text-sm font-semibold text-[#0C74C9] hover:underline shrink-0 cursor-pointer"
              >
                {showAllServices ? 'Afficher moins' : 'Voir tout'}
              </button>
            )}
          </div>

          {!catalogLoaded && servicesCatalog.length === 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-slate-100 p-3 space-y-3 animate-pulse"
                >
                  <div className="aspect-[4/3] w-full rounded-xl bg-slate-100" />
                  <div className="h-4 w-3/4 rounded bg-slate-100" />
                  <div className="h-4 w-1/2 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : displayedServices.length === 0 ? (
            <div className="bg-[#F2F6FA] rounded-2xl p-8 sm:p-10 text-center space-y-3">
              <p className="text-sm sm:text-base font-bold text-[#1E293B]">
                {servicesCatalog.length === 0
                  ? 'Aucun service enregistré dans la base de données'
                  : 'Aucun service trouvé'}
              </p>
              <p className="text-xs sm:text-sm text-[#64748B]">
                {servicesCatalog.length === 0
                  ? 'Les services ajoutés dans la base de données s’afficheront ici automatiquement.'
                  : 'Essayez un autre mot-clé ou affichez toutes les catégories.'}
              </p>
              {(selectedCategoryId !== 'all' || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategoryId('all');
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-semibold cursor-pointer"
                >
                  Tout afficher
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
              {displayedServices.map((svc) => renderServiceCard(svc, false))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
