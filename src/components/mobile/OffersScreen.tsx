import React from 'react';
import { Percent, Sparkles, Tag } from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import {
  DEMO_OFFERS,
  OFFERS_BANNER_IMAGE,
  formatCfa,
} from '../../data/mobileCatalog';

export const OffersScreen: React.FC = () => {
  const {
    showDemoOffers,
    setShowDemoOffers,
    applyCouponCode,
    appliedCoupon,
    addToCart,
    cart,
    setActiveTab,
    setBookingsSubTab,
  } = useAppStore();

  const handleUseOffer = (offer: (typeof DEMO_OFFERS)[number]) => {
    if (offer.targetServiceId && !cart.some((i) => i.serviceId === offer.targetServiceId)) {
      addToCart(offer.targetServiceId);
    }
    applyCouponCode(offer.code);
    setActiveTab('reservations');
    setBookingsSubTab('panier');
  };

  return (
    <div className="bg-white min-h-full pb-28 lg:pb-14">
      {/* Bannière supérieure "Offres actuelles" avec visuel assombri pour contraste maximal */}
      <div className="max-w-5xl mx-auto sm:px-6 lg:px-8 sm:pt-5">
        <div className="relative h-36 sm:h-44 lg:h-52 sm:rounded-2xl overflow-hidden shadow-xs">
          <img
            src={OFFERS_BANNER_IMAGE}
            alt="Offres actuelles MS-Bukata"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/65 to-slate-900/45 flex flex-col items-center justify-center px-4 text-center">
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white tracking-tight">
              Offres actuelles
            </h2>
            <p className="text-xs sm:text-sm text-white/90 mt-1.5 max-w-md">
              Remises partenaires et codes promotionnels valables à Niamey
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 lg:pt-8">
        {!showDemoOffers ? (
          /* État vide fidèle aux captures */
          <div className="py-12 lg:py-16 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-20 h-20 rounded-full bg-[#EBF4FF] flex items-center justify-center">
              <Percent className="w-9 h-9 text-[#0C74C9]" strokeWidth={2.2} />
            </div>

            <div className="space-y-1.5 max-w-sm">
              <h3 className="font-display text-base sm:text-lg font-bold text-[#1E293B]">
                Aucune offre trouvée
              </h3>
              <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                Il n’y a aucune promotion active pour votre zone en ce moment.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowDemoOffers(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F2F6FA] hover:bg-[#E5F0FA] text-[#0C74C9] text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Tester avec des offres de démonstration</span>
            </button>
          </div>
        ) : (
          /* Jeu d'offres promotionnelles de démonstration */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-bold text-[#1E293B]">
                {DEMO_OFFERS.length} offres promotionnelles actives
              </span>
              <button
                type="button"
                onClick={() => setShowDemoOffers(false)}
                className="text-xs font-semibold text-[#64748B] hover:text-[#1E293B] underline cursor-pointer"
              >
                Afficher l’état vide
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {DEMO_OFFERS.map((offer) => {
                const isApplied = appliedCoupon?.code === offer.code;
                return (
                  <div
                    key={offer.id}
                    className="rounded-2xl border border-slate-100 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.05)] p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#EBF4FF] text-[#0C74C9] flex items-center justify-center font-display font-bold text-sm shrink-0 tabular-nums">
                          -{offer.discountPercent}%
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[#64748B]">
                            {offer.categoryLabel} · Valable jusqu’au {offer.validUntil}
                          </div>
                          <h3 className="font-display text-sm font-bold text-[#1E293B] mt-0.5">
                            {offer.title}
                          </h3>
                        </div>
                      </div>

                      <p className="text-xs text-[#64748B] leading-relaxed">
                        {offer.description} (Min. {formatCfa(offer.minOrderFcfa)}, max -
                        {formatCfa(offer.maxDiscountFcfa)}).
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#0C74C9] bg-[#F2F6FA] px-2.5 py-1.5 rounded-lg">
                        <Tag className="w-3.5 h-3.5" />
                        <span>{offer.code}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleUseOffer(offer)}
                        className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          isApplied
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#0C74C9] hover:bg-[#0072CE] text-white'
                        }`}
                      >
                        {isApplied ? 'Appliquée' : 'Profiter de l’offre'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
