import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  Crosshair,
  Heart,
  MapPin,
  Plus,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { useAuth } from '../../context/AuthContext';
import { formatCfa } from '../../data/mobileCatalog';
import { getVisiblePartnersForClient } from '../../services/dataService';
import { NIAMEY_ZONES } from '../../types/models';
import { ServiceVisual } from '../ServiceVisual';

export const MobileOverlays: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, firebaseUser } = useAuth();
  const isAuthenticated = Boolean(currentUser && firebaseUser);
  const {
    isLocationPickerOpen,
    setIsLocationPickerOpen,
    selectedLocation,
    setSelectedLocation,
    detectUserLocation,
    detectingLocation,

    isNotificationsOpen,
    setIsNotificationsOpen,
    notifications,
    unreadNotificationsCount,
    markAllLocalNotifsRead,
    markLocalNotifRead,

    selectedServiceDetail,
    setSelectedServiceDetail,
    addToCart,
    favorites,
    toggleFavorite,
    setActiveTab,
    setBookingsSubTab,
    toastMessage,
    showToast,
    clientRequests,
    openReviewModalForRequest,
  } = useAppStore();

  const matchingPartners = selectedServiceDetail
    ? getVisiblePartnersForClient(selectedServiceDetail.verticalId)
    : [];

  return (
    <>
      {/* 1. Toast discret */}
      {toastMessage && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1E293B] text-white text-xs font-semibold shadow-lg whitespace-nowrap pointer-events-none">
          {toastMessage}
        </div>
      )}

      {/* 2. Sélecteur de Localisation (Bottom Sheet mobile / Modale centrée tablette & bureau) */}
      {isLocationPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sélectionner votre localisation"
        >
          <div
            onClick={() => setIsLocationPickerOpen(false)}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 bg-white rounded-t-[28px] sm:rounded-3xl sm:w-full sm:max-w-md p-4 sm:p-5 pb-6 max-h-[82vh] flex flex-col gap-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-[#1E293B]">
                Choisir une localisation
              </h3>
              <button
                type="button"
                onClick={() => setIsLocationPickerOpen(false)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-[#F2F6FA] text-[#64748B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={async () => {
                await detectUserLocation();
                setIsLocationPickerOpen(false);
              }}
              disabled={detectingLocation}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#EBF4FF] hover:bg-[#DCEBFA] text-[#0C74C9] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Crosshair className="w-4 h-4" />
              <span>
                {detectingLocation
                  ? 'Détection GPS en cours...'
                  : 'Détecter ma position automatiquement'}
              </span>
            </button>

            <div className="overflow-y-auto space-y-1.5 pr-1">
              {['Niamey', ...NIAMEY_ZONES].map((zone) => {
                const active = selectedLocation === zone;
                return (
                  <button
                    key={zone}
                    type="button"
                    onClick={() => {
                      setSelectedLocation(zone);
                      setIsLocationPickerOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between text-left text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0C74C9] text-white font-bold'
                        : 'bg-[#F2F6FA] text-[#1E293B] font-medium hover:bg-[#E5F0FA]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{zone}</span>
                    </span>
                    {active && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Tiroir Notifications */}
      {isNotificationsOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
        >
          <div
            onClick={() => setIsNotificationsOpen(false)}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 bg-white rounded-t-[28px] sm:rounded-3xl sm:w-full sm:max-w-md p-4 sm:p-5 pb-6 max-h-[82vh] flex flex-col gap-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#0C74C9]" />
                <h3 className="font-display text-base font-bold text-[#1E293B]">
                  Notifications
                </h3>
                {unreadNotificationsCount > 0 && (
                  <span className="text-[11px] font-bold text-[#0C74C9] bg-[#EBF4FF] px-2 py-0.5 rounded-full tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(false)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-[#F2F6FA] text-[#64748B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {unreadNotificationsCount > 0 && (
              <button
                type="button"
                onClick={markAllLocalNotifsRead}
                className="text-xs font-semibold text-[#0C74C9] hover:underline flex items-center gap-1.5 self-start cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Tout marquer comme lu</span>
              </button>
            )}

            <div className="overflow-y-auto space-y-2 pr-1">
              {notifications.length === 0 ? (
                <p className="text-xs text-[#64748B] text-center py-8">
                  Aucune notification pour le moment.
                </p>
              ) : (
                notifications.map((n) => {
                  const linkedReq =
                    currentUser?.role === 'client' && n.requestId
                      ? clientRequests.find((r) => r.id === n.requestId)
                      : undefined;
                  const canRate = Boolean(
                    linkedReq && linkedReq.status === 'terminee' && !linkedReq.hasReview
                  );
                  const alreadyRated = Boolean(
                    linkedReq && linkedReq.status === 'terminee' && linkedReq.hasReview
                  );
                  return (
                    <div
                      key={n.id}
                      onClick={() => markLocalNotifRead(n.id)}
                      className={`p-3 rounded-2xl border space-y-2 cursor-pointer ${
                        n.read ? 'bg-white border-slate-100' : 'bg-[#EBF4FF] border-[#0C74C9]/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1E293B]">{n.title}</span>
                        <span className="text-[10px] text-[#64748B] tabular-nums shrink-0">
                          {new Date(n.createdAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] leading-relaxed">{n.message}</p>

                      {canRate && linkedReq && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsNotificationsOpen(false);
                            openReviewModalForRequest(linkedReq.id, n.id);
                          }}
                          className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Star className="w-3.5 h-3.5 fill-white" />
                          <span>Évaluer le service</span>
                        </button>
                      )}

                      {alreadyRated && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                          <Check className="w-3 h-3" />
                          <span>Évaluation publiée</span>
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Fiche Détail d'un Service */}
      {selectedServiceDetail && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedServiceDetail.title}
        >
          <div
            onClick={() => setSelectedServiceDetail(null)}
            className="absolute inset-0 bg-slate-900/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10 bg-white rounded-t-[28px] sm:rounded-3xl sm:w-full sm:max-w-lg overflow-hidden max-h-[88vh] flex flex-col shadow-2xl">
            <div className="relative">
              <ServiceVisual service={selectedServiceDetail} className="h-44 sm:h-52 w-full" />
              <button
                type="button"
                onClick={() => setSelectedServiceDetail(null)}
                aria-label="Fermer la fiche"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 text-[#1E293B] flex items-center justify-center shadow-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => toggleFavorite(selectedServiceDetail.id)}
                aria-label="Basculer favori"
                className="absolute top-3 left-3 w-9 h-9 rounded-full bg-white/95 text-slate-600 flex items-center justify-center shadow-md cursor-pointer"
              >
                <Heart
                  className={`w-4 h-4 ${
                    favorites.includes(selectedServiceDetail.id)
                      ? 'fill-rose-500 text-rose-500'
                      : ''
                  }`}
                />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span className="font-semibold text-[#0C74C9]">
                    {selectedServiceDetail.categoryLabel}
                  </span>
                  <span className="flex items-center gap-1 font-bold text-[#1E293B] tabular-nums">
                    <Star className="w-3.5 h-3.5 text-[#FF9800] fill-[#FF9800]" />
                    {selectedServiceDetail.rating > 0
                      ? selectedServiceDetail.rating.toFixed(1)
                      : '0.0'}
                    {selectedServiceDetail.reviewCount > 0 && (
                      <span className="text-[#64748B] font-normal">
                        ({selectedServiceDetail.reviewCount} avis)
                      </span>
                    )}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-[#1E293B]">
                  {selectedServiceDetail.title}
                </h3>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-bold text-[#0C74C9] tabular-nums">
                    {selectedServiceDetail.priceFcfa > 0
                      ? formatCfa(selectedServiceDetail.priceFcfa)
                      : 'Sur devis'}
                  </span>
                  <span className="text-xs text-[#64748B]">
                    · {selectedServiceDetail.unitLabel}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#64748B] leading-relaxed">
                {selectedServiceDetail.description}
              </p>

              <div className="bg-[#F2F6FA] rounded-2xl p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#1E293B]">
                  <span>Inclus dans la prestation</span>
                  <span className="flex items-center gap-1 text-[#64748B] font-medium">
                    <Clock className="w-3.5 h-3.5" />
                    {selectedServiceDetail.duration}
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {selectedServiceDetail.included.map((item, idx) => (
                    <li key={idx} className="text-xs text-[#1E293B] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0C74C9] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {matchingPartners.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-[#1E293B] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0C74C9]" />
                    <span>
                      {matchingPartners.length} partenaire(s) vérifié(s) à Niamey
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {matchingPartners
                      .slice(0, 2)
                      .map((p) => p.businessName)
                      .join(' · ')}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 pt-2 border-t border-slate-100 flex items-center gap-2.5 bg-white shrink-0">
              <button
                type="button"
                onClick={() => {
                  addToCart(selectedServiceDetail.id);
                  setSelectedServiceDetail(null);
                  if (!isAuthenticated) {
                    showToast('Connectez-vous pour finaliser votre réservation');
                    navigate('/connexion', { state: { from: '/reservations' } });
                    return;
                  }
                  setActiveTab('reservations');
                  setBookingsSubTab('panier');
                  navigate('/reservations');
                }}
                className="flex-1 min-h-[46px] rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-white text-xs font-bold cursor-pointer"
              >
                Réserver maintenant
              </button>
              <button
                type="button"
                onClick={() => {
                  addToCart(selectedServiceDetail.id);
                  setSelectedServiceDetail(null);
                }}
                className="min-h-[46px] px-4 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
