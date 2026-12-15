import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Lock,
  LogIn,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { useAuth } from '../../context/AuthContext';
import { formatCfa } from '../../data/mobileCatalog';
import { isRealNigerPhone, normalizeNigerPhone } from '../../services/firebaseClient';
import { NIAMEY_ZONES, UrgencyLevel } from '../../types/models';
import { ServiceVisual } from '../ServiceVisual';

interface CartCheckoutPanelProps {
  layout?: 'drawer' | 'page';
  onExploreServices?: () => void;
  onBookingCompleted?: () => void;
}

export const CartCheckoutPanel: React.FC<CartCheckoutPanelProps> = ({
  layout = 'page',
  onExploreServices,
  onBookingCompleted,
}) => {
  const navigate = useNavigate();
  const { currentUser, firebaseUser } = useAuth();
  const isAuthenticated = Boolean(currentUser && firebaseUser);

  const {
    setActiveTab,
    setIsCartDrawerOpen,
    cart,
    servicesCatalog,
    addToCart,
    decrementCartItem,
    removeFromCart,
    cartSubtotalFcfa,
    cartDiscountFcfa,
    cartFinalTotalFcfa,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    selectedLocation,
    placeBooking,
  } = useAppStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);

  const [zone, setZone] = useState<string>(
    selectedLocation && selectedLocation !== 'Choisir une localisation'
      ? selectedLocation
      : NIAMEY_ZONES[0]
  );
  const [urgency, setUrgency] = useState<UrgencyLevel>('normale');
  const [contactPhone, setContactPhone] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedLocation && selectedLocation !== 'Choisir une localisation') {
      setZone(selectedLocation);
    }
  }, [selectedLocation]);

  useEffect(() => {
    if (
      isAuthenticated &&
      currentUser &&
      isRealNigerPhone(currentUser.phone, currentUser.role, currentUser.syntheticEmail) &&
      !contactPhone
    ) {
      setContactPhone(currentUser.phone);
    }
  }, [isAuthenticated, currentUser, contactPhone]);

  const handleGoToLogin = () => {
    setIsCartDrawerOpen(false);
    navigate('/connexion', { state: { from: '/reservations' } });
  };

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    const res = applyCouponCode(couponInput);
    setCouponFeedback(res.message);
    if (res.ok) setCouponInput('');
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (!isAuthenticated) {
      handleGoToLogin();
      return;
    }
    if (cart.length === 0) return;
    const normContact = normalizeNigerPhone(contactPhone);
    if (!isRealNigerPhone(normContact, currentUser?.role)) {
      setCheckoutError(
        'Veuillez saisir un numéro de téléphone nigérien valide à 8 chiffres (ex: 96 11 22 33).'
      );
      return;
    }
    setSubmitting(true);
    try {
      await placeBooking({
        location: zone,
        urgency,
        note,
        contactPhone: normContact,
      });
      setNote('');
      onBookingCompleted?.();
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Impossible de finaliser la réservation pour le moment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="bg-[#F2F6FA] rounded-2xl p-8 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-[#E5F2FC] text-[#0C74C9] flex items-center justify-center mx-auto">
          <ShoppingBag className="w-7 h-7" />
        </div>
        <div className="space-y-1 max-w-sm mx-auto">
          <h2 className="font-display text-base font-bold text-[#1E293B]">
            Votre panier est vide
          </h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Ajoutez des services depuis l’accueil avec le bouton bleu + pour préparer votre réservation à Niamey.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (onExploreServices) {
              onExploreServices();
            } else {
              setActiveTab('accueil');
              navigate('/');
            }
          }}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer transition-colors"
        >
          Explorer les services
        </button>
      </div>
    );
  }

  const isTwoCol = layout === 'page';

  return (
    <div
      className={
        isTwoCol
          ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start'
          : 'space-y-4'
      }
    >
      {/* Colonne gauche : Services sélectionnés + Coupon */}
      <div className={isTwoCol ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
        <div className="space-y-2.5">
          {cart.map((item) => {
            const svc = servicesCatalog.find((s) => s.id === item.serviceId);
            if (!svc) return null;
            return (
              <div
                key={item.serviceId}
                className="bg-white rounded-2xl border border-slate-100 shadow-xs p-3 flex items-center gap-3"
              >
                <ServiceVisual
                  service={svc}
                  className="w-16 h-16 rounded-xl shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-[10px] font-medium text-[#64748B] truncate">
                    {svc.categoryLabel}
                  </div>
                  <h3 className="font-display text-xs sm:text-sm font-bold text-[#1E293B] truncate">
                    {svc.title}
                  </h3>
                  <div className="text-xs sm:text-sm font-bold text-[#0C74C9] tabular-nums">
                    {svc.priceFcfa > 0 ? formatCfa(svc.priceFcfa * item.quantity) : 'Sur devis'}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => removeFromCart(svc.id)}
                    aria-label={`Supprimer ${svc.title}`}
                    className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-1.5 bg-[#F2F6FA] rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => decrementCartItem(svc.id)}
                      aria-label="Diminuer la quantité"
                      className="w-7 h-7 rounded-md bg-white text-[#1E293B] flex items-center justify-center shadow-2xs cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-[#1E293B] tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => addToCart(svc.id)}
                      aria-label="Augmenter la quantité"
                      className="w-7 h-7 rounded-md bg-[#0C74C9] text-white flex items-center justify-center shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleApplyCoupon}
          className="bg-[#F2F6FA] rounded-2xl p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#1E293B] flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#0C74C9]" />
              Code promo / Coupon
            </span>
            {appliedCoupon && (
              <button
                type="button"
                onClick={removeCoupon}
                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Retirer ({appliedCoupon.code})
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Ex: NIAMEY10 ou CLIM20"
              className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-white border border-slate-200 text-xs text-[#1E293B] focus:outline-none focus:border-[#0C74C9]"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer shrink-0 transition-colors"
            >
              Appliquer
            </button>
          </div>
          {couponFeedback && (
            <p className="text-[11px] text-[#0C74C9] font-medium">{couponFeedback}</p>
          )}
        </form>
      </div>

      {/* Colonne droite : Résumé & Validation (connecté uniquement) */}
      <div
        className={`${
          isTwoCol ? 'lg:col-span-5 lg:sticky lg:top-24' : ''
        } bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5`}
      >
        <div className="bg-[#F2F6FA] rounded-xl p-3 space-y-1.5 text-xs">
          <div className="flex justify-between text-[#64748B]">
            <span>Sous-total</span>
            <span className="tabular-nums font-medium">{formatCfa(cartSubtotalFcfa)}</span>
          </div>
          {cartDiscountFcfa > 0 && (
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>Réduction ({appliedCoupon?.code})</span>
              <span className="tabular-nums">- {formatCfa(cartDiscountFcfa)}</span>
            </div>
          )}
          <div className="flex justify-between items-center pt-1.5 border-t border-slate-200">
            <span className="font-bold text-[#1E293B]">Total estimé</span>
            <span className="text-sm font-bold text-[#0C74C9] tabular-nums">
              {formatCfa(cartFinalTotalFcfa)}
            </span>
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="bg-[#EBF4FF] border border-[#0C74C9]/20 rounded-2xl p-4 space-y-3 text-center">
            <div className="w-11 h-11 rounded-full bg-white text-[#0C74C9] flex items-center justify-center mx-auto shadow-2xs">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold text-[#1E293B]">
                Connexion requise pour réserver
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Connectez-vous ou créez un compte client gratuit pour confirmer votre intervention. Votre panier reste enregistré.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGoToLogin}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white font-bold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Se connecter pour réserver</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="space-y-3.5">
            <h3 className="font-display text-sm font-bold text-[#1E293B]">
              Détails de l’intervention
            </h3>

            {checkoutError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                Quartier / Commune à Niamey
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F2F6FA] text-xs font-medium text-[#1E293B]"
              >
                {NIAMEY_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                Délai souhaité
              </label>
              <div className="grid grid-cols-3 gap-1.5 bg-[#F2F6FA] p-1 rounded-xl">
                {(
                  [
                    ['normale', 'Normale'],
                    ['urgente', 'Urgente'],
                    ['critique', 'Immédiate'],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setUrgency(val)}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      urgency === val
                        ? 'bg-white text-[#0C74C9] shadow-2xs'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                Téléphone de contact (+227)
              </label>
              <input
                type="tel"
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="Ex: 96 11 22 33"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-[#F2F6FA] text-xs text-[#1E293B] font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                Précisions (optionnel)
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Disponibilités, repères de quartier..."
                className="w-full p-3 rounded-xl border border-slate-200 bg-[#F2F6FA] text-xs text-[#1E293B]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white font-bold text-sm shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Envoi en cours...' : 'Valider la réservation'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
