import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Globe,
  Heart,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  User,
} from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { useAuth } from '../../context/AuthContext';
import { Language, useLanguage } from '../../context/LanguageContext';
import { DEMO_OFFERS, formatCfa } from '../../data/mobileCatalog';
import { formatNigerPhoneDisplay, isRealNigerPhone } from '../../services/firebaseClient';
import {
  buildAdminWhatsAppUrl,
  getAdminWhatsAppDisplay,
  getPlatformAddress,
} from '../../utils/whatsapp';
import { PWAInstallButton } from '../PWAInstallButton';
import { ServiceVisual } from '../ServiceVisual';

const SECTION_TITLES: Record<string, string> = {
  profil: 'Mon Profil',
  inbox: 'Boîte de réception',
  langue: 'Langue de l’application',
  parametres: 'Paramètres',
  coupons: 'Mes Coupons & Promos',
  favoris: 'Mes Favoris',
  about: 'À propos de nous',
  support: 'Aide et support',
  privacy: 'Politique de confidentialité',
  terms: 'Conditions générales',
};

export const MoreSectionModal: React.FC = () => {
  const {
    activeMoreSection,
    setActiveMoreSection,
    notifications,
    markAllLocalNotifsRead,
    markLocalNotifRead,
    favorites,
    toggleFavorite,
    servicesCatalog,
    addToCart,
    appliedCoupon,
    applyCouponCode,
    setActiveTab,
    setBookingsSubTab,
    selectedLocation,
    setIsLocationPickerOpen,
    showToast,
    clientRequests,
    openReviewModalForRequest,
  } = useAppStore();

  const { currentUser, logout, updateClientPhone } = useAuth();
  const { language, setLanguage } = useLanguage();
  const navigate = useNavigate();

  const [editingPhone, setEditingPhone] = React.useState(false);
  const [phoneDraft, setPhoneDraft] = React.useState('');
  const [savingPhone, setSavingPhone] = React.useState(false);
  const [phoneError, setPhoneError] = React.useState<string | null>(null);

  if (!activeMoreSection) return null;

  const favoriteServices = servicesCatalog.filter((s) => favorites.includes(s.id));

  return (
    <div
      className="fixed inset-0 z-50 bg-white lg:bg-slate-900/50 lg:backdrop-blur-[2px] flex flex-col lg:items-center lg:justify-center lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={SECTION_TITLES[activeMoreSection] || 'Détails'}
    >
      <div className="w-full h-full lg:h-auto lg:max-h-[85vh] lg:max-w-2xl lg:rounded-3xl lg:overflow-hidden lg:shadow-2xl bg-white flex flex-col">
        {/* Top Bar */}
        <header className="bg-[#0C74C9] text-white h-14 px-3 sm:px-4 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveMoreSection(null)}
            aria-label="Retour"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-display text-base font-bold truncate">
            {SECTION_TITLES[activeMoreSection] || 'Détails'}
          </h2>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 pb-10">
        {/* PROFIL */}
        {activeMoreSection === 'profil' && (
          <div className="space-y-4">
            <div className="bg-[#F2F6FA] rounded-2xl p-4 flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full bg-[#0C74C9] text-white flex items-center justify-center shrink-0">
                <User className="w-7 h-7" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-base font-bold text-[#1E293B] truncate">
                  {currentUser ? currentUser.fullName : 'Visiteur MS-Bukata'}
                </div>
                <div className="text-xs text-[#64748B] truncate">
                  {currentUser
                    ? `${
                        isRealNigerPhone(
                          currentUser.phone,
                          currentUser.role,
                          currentUser.syntheticEmail
                        )
                          ? formatNigerPhoneDisplay(currentUser.phone)
                          : 'Numéro non renseigné'
                      } · Rôle ${currentUser.role}`
                    : 'Connectez-vous pour synchroniser vos réservations'}
                </div>
              </div>
            </div>

            {currentUser && (
              <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-[#64748B] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#0C74C9]" />
                    <span>Téléphone (+227)</span>
                  </span>
                  {!editingPhone ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#1E293B]">
                        {isRealNigerPhone(
                          currentUser.phone,
                          currentUser.role,
                          currentUser.syntheticEmail
                        )
                          ? formatNigerPhoneDisplay(currentUser.phone)
                          : 'Non renseigné'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneError(null);
                          setPhoneDraft(
                            isRealNigerPhone(
                              currentUser.phone,
                              currentUser.role,
                              currentUser.syntheticEmail
                            )
                              ? currentUser.phone
                              : ''
                          );
                          setEditingPhone(true);
                        }}
                        className="text-[11px] font-bold text-[#0C74C9] hover:underline cursor-pointer"
                      >
                        Modifier
                      </button>
                    </div>
                  ) : null}
                </div>
                {editingPhone && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setPhoneError(null);
                      setSavingPhone(true);
                      try {
                        await updateClientPhone(phoneDraft);
                        setEditingPhone(false);
                        showToast('Numéro de téléphone enregistré');
                      } catch (err) {
                        setPhoneError(
                          err instanceof Error ? err.message : 'Numéro invalide.'
                        );
                      } finally {
                        setSavingPhone(false);
                      }
                    }}
                    className="space-y-2 pt-1"
                  >
                    {phoneError && (
                      <p className="text-[11px] text-rose-600 font-medium">{phoneError}</p>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="tel"
                        required
                        value={phoneDraft}
                        onChange={(e) => setPhoneDraft(e.target.value)}
                        placeholder="Ex: 96 11 22 33"
                        className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F2F6FA] border border-slate-200 text-xs font-mono text-[#1E293B]"
                      />
                      <button
                        type="submit"
                        disabled={savingPhone}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0C74C9] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {savingPhone ? '...' : 'Sauver'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPhone(false)}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs text-[#64748B] cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#64748B]">Zone active</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMoreSection(null);
                    setIsLocationPickerOpen(true);
                  }}
                  className="font-bold text-[#0C74C9] flex items-center gap-1 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{selectedLocation}</span>
                </button>
              </div>
              <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                <span className="text-[#64748B]">Services favoris</span>
                <span className="font-bold text-[#1E293B] tabular-nums">{favorites.length}</span>
              </div>
            </div>

            {!currentUser ? (
              <button
                type="button"
                onClick={() => {
                  setActiveMoreSection(null);
                  navigate('/connexion');
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Se connecter / Créer un compte</span>
              </button>
            ) : (
              <div className="space-y-2.5">
                {currentUser.role === 'client' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMoreSection(null);
                      navigate('/client');
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#F2F6FA] text-[#0C74C9] text-xs font-bold cursor-pointer"
                  >
                    Ouvrir mon espace client complet
                  </button>
                )}
                {currentUser.role === 'partner' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMoreSection(null);
                      navigate('/partenaire');
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#F2F6FA] text-[#0C74C9] text-xs font-bold cursor-pointer"
                  >
                    Ouvrir le tableau de bord partenaire
                  </button>
                )}
                {currentUser.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMoreSection(null);
                      navigate('/admin');
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#F2F6FA] text-[#0C74C9] text-xs font-bold cursor-pointer"
                  >
                    Ouvrir la console administrateur
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    showToast('Déconnexion effectuée');
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-rose-50 text-rose-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* BOÎTE DE RÉCEPTION */}
        {activeMoreSection === 'inbox' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#1E293B]">
                Messages & Alertes ({notifications.length})
              </span>
              <button
                type="button"
                onClick={markAllLocalNotifsRead}
                className="text-xs font-semibold text-[#0C74C9] hover:underline cursor-pointer"
              >
                Tout marquer comme lu
              </button>
            </div>
            {notifications.map((n) => {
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
                  className={`p-3.5 rounded-2xl border space-y-2 cursor-pointer ${
                    n.read ? 'bg-white border-slate-100' : 'bg-[#EBF4FF] border-[#0C74C9]/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1E293B]">{n.title}</span>
                    <span className="text-[10px] text-[#64748B] tabular-nums shrink-0">
                      {new Date(n.createdAt).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] leading-relaxed">{n.message}</p>

                  {canRate && linkedReq && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMoreSection(null);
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
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Évaluation publiée</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* LANGUE */}
        {activeMoreSection === 'langue' && (
          <div className="space-y-3">
            <p className="text-xs text-[#64748B]">
              Choisissez la langue d’affichage de MS-Bukata :
            </p>
            {(
              [
                { code: 'fr' as Language, label: 'Français (Niger)', sub: 'Langue par défaut' },
                { code: 'ha' as Language, label: 'Hausa', sub: 'Harshen Hausa — Yamai' },
                { code: 'en' as Language, label: 'English', sub: 'International' },
              ]
            ).map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    setLanguage(opt.code);
                    showToast(`Langue sélectionnée : ${opt.label}`);
                  }}
                  className={`w-full p-4 rounded-2xl border flex items-center justify-between cursor-pointer ${
                    active
                      ? 'bg-[#EBF4FF] border-[#0C74C9]'
                      : 'bg-white border-slate-200 hover:bg-[#F2F6FA]'
                  }`}
                >
                  <div className="flex items-center gap-3 text-left">
                    <Globe className="w-5 h-5 text-[#0C74C9]" />
                    <div>
                      <div className="text-sm font-bold text-[#1E293B]">{opt.label}</div>
                      <div className="text-xs text-[#64748B]">{opt.sub}</div>
                    </div>
                  </div>
                  {active && (
                    <span className="w-6 h-6 rounded-full bg-[#0C74C9] text-white flex items-center justify-center">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* PARAMÈTRES */}
        {activeMoreSection === 'parametres' && (
          <div className="space-y-4">
            <div className="bg-[#F2F6FA] rounded-2xl p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#1E293B]">
                Application Progressive (PWA)
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Installez MS-Bukata sur votre écran d’accueil pour un accès rapide même avec une connexion faible à Niamey.
              </p>
              <PWAInstallButton />
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#1E293B]">
                Données locales de l’appareil
              </h3>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('msbukata_cart_v3');
                  localStorage.removeItem('msbukata_bookings_v3');
                  localStorage.removeItem('msbukata_favorites_v3');
                  showToast('Cache local réinitialisé');
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Réinitialiser le panier et l’historique local</span>
              </button>
            </div>
          </div>
        )}

        {/* COUPONS */}
        {activeMoreSection === 'coupons' && (
          <div className="space-y-3">
            <p className="text-xs text-[#64748B]">
              Sélectionnez un coupon pour l’appliquer directement à votre panier :
            </p>
            {DEMO_OFFERS.map((offer) => {
              const isApplied = appliedCoupon?.code === offer.code;
              return (
                <div
                  key={offer.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#0C74C9] bg-[#EBF4FF] px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5" />
                      {offer.code}
                    </span>
                    <span className="text-xs font-bold text-[#FF9800] tabular-nums">
                      -{offer.discountPercent}%
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#1E293B]">{offer.title}</div>
                  <p className="text-xs text-[#64748B]">{offer.description}</p>
                  <button
                    type="button"
                    onClick={() => {
                      applyCouponCode(offer.code);
                      setActiveMoreSection(null);
                      setActiveTab('reservations');
                      setBookingsSubTab('panier');
                      navigate('/reservations');
                    }}
                    className={`w-full min-h-[40px] rounded-xl text-xs font-bold cursor-pointer ${
                      isApplied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0C74C9] hover:bg-[#0072CE] text-white'
                    }`}
                  >
                    {isApplied ? 'Coupon appliqué' : 'Appliquer au panier'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* MES FAVORIS */}
        {activeMoreSection === 'favoris' && (
          <div className="space-y-3">
            {favoriteServices.length === 0 ? (
              <div className="bg-[#F2F6FA] rounded-2xl p-8 text-center space-y-3">
                <Heart className="w-10 h-10 text-rose-400 mx-auto" />
                <p className="text-sm font-bold text-[#1E293B]">Aucun service favori</p>
                <p className="text-xs text-[#64748B]">
                  Appuyez sur le cœur sur n’importe quel service de l’accueil pour le retrouver ici.
                </p>
              </div>
            ) : (
              favoriteServices.map((svc) => (
                <div
                  key={svc.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-xs p-3 flex items-center gap-3"
                >
                  <ServiceVisual service={svc} className="w-16 h-16 rounded-xl shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] text-[#64748B]">{svc.categoryLabel}</div>
                    <div className="text-xs font-bold text-[#1E293B] truncate">{svc.title}</div>
                    <div className="text-xs font-bold text-[#0C74C9] tabular-nums mt-0.5">
                      {svc.priceFcfa > 0 ? formatCfa(svc.priceFcfa) : 'Sur devis'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(svc.id)}
                      aria-label="Retirer des favoris"
                      className="w-9 h-9 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center cursor-pointer"
                    >
                      <Heart className="w-4 h-4 fill-rose-500" />
                    </button>
                    <button
                      type="button"
                      onClick={() => addToCart(svc.id)}
                      aria-label="Ajouter au panier"
                      className="w-9 h-9 rounded-xl bg-[#0C74C9] text-white flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* À PROPOS */}
        {activeMoreSection === 'about' && (
          <div className="space-y-4">
            <div className="bg-[#0C74C9] text-white rounded-2xl p-5 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-white/90">
                <ShieldCheck className="w-4 h-4" />
                <span>MS-Bukata Niamey</span>
              </div>
              <h3 className="font-display text-lg font-bold">
                Les services vérifiés du quotidien au Niger
              </h3>
              <p className="text-xs text-white/90 leading-relaxed">
                MS-Bukata connecte les particuliers et entreprises des 5 communes de Niamey à des professionnels rigoureusement audités : électricité, climatisation, ménage, bricolage, BTP, transport, informatique et encadrement scolaire.
              </p>
            </div>
            <div className="bg-[#F2F6FA] rounded-2xl p-4 space-y-2 text-xs text-[#1E293B]">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-[#0C74C9]" />
                <span>Prestataires vérifiés sur pièce d’identité</span>
              </div>
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-[#0C74C9]" />
                <span>Tarifs transparents en FCFA et règlement direct</span>
              </div>
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-[#0C74C9]" />
                <span>Médiation et suivi local basés au Plateau, Commune I</span>
              </div>
            </div>
          </div>
        )}

        {/* AIDE ET SUPPORT */}
        {activeMoreSection === 'support' && (() => {
          const supportWaUrl = buildAdminWhatsAppUrl(
            'Bonjour MS-Bukata, j’ai besoin d’aide concernant un service.'
          );
          const supportPhoneDisplay = getAdminWhatsAppDisplay();
          const platformAddress = getPlatformAddress();
          const contactParts = [supportPhoneDisplay, platformAddress].filter(
            (part): part is string => Boolean(part)
          );

          return (
            <div className="space-y-4">
              <div className="bg-[#F2F6FA] rounded-2xl p-4 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#1E293B]">
                  Contacter l’équipe MS-Bukata à Niamey
                </h3>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Notre service client local est joignable du lundi au samedi de 08h00 à 19h30 pour toute urgence ou assistance sur votre réservation.
                </p>
                {supportWaUrl && (
                  <a
                    href={supportWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Discuter sur WhatsApp (+227)</span>
                  </a>
                )}
                {contactParts.length > 0 && (
                  <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#1E293B] pt-1">
                    {supportPhoneDisplay ? (
                      <Phone className="w-3.5 h-3.5 text-[#0C74C9]" />
                    ) : (
                      <MapPin className="w-3.5 h-3.5 text-[#0C74C9]" />
                    )}
                    <span>{contactParts.join(' · ')}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* POLITIQUE DE CONFIDENTIALITÉ */}
        {activeMoreSection === 'privacy' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs text-[#1E293B] leading-relaxed">
            <h3 className="font-display text-sm font-bold">
              Protection de vos données personnelles
            </h3>
            <p className="text-[#64748B]">
              Les informations collectées (nom, numéro de téléphone +227, quartier d’intervention à Niamey et historique de réservations) sont utilisées exclusivement pour assurer l’exécution et le suivi qualité de vos prestations.
            </p>
            <p className="text-[#64748B]">
              Aucune donnée n’est vendue ou transmise à des tiers publicitaires. Vous pouvez demander la suppression de votre compte ou réinitialiser votre cache local à tout moment depuis les Paramètres.
            </p>
          </div>
        )}

        {/* CONDITIONS GÉNÉRALES */}
        {activeMoreSection === 'terms' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs text-[#1E293B] leading-relaxed">
            <h3 className="font-display text-sm font-bold">
              Conditions Générales d’Utilisation (CGU)
            </h3>
            <p className="text-[#64748B]">
              1. Le règlement de la prestation s’effectue directement auprès du prestataire après validation du travail effectué (espèces ou Mobile Money local).
            </p>
            <p className="text-[#64748B]">
              2. Clause de fidélité (6 mois) : tout client ayant sollicité un partenaire via MS-Bukata s’engage à faire transiter ses futures demandes avec ce partenaire par la plateforme pendant 6 mois.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveMoreSection(null);
                navigate('/cgu');
              }}
              className="text-xs font-bold text-[#0C74C9] hover:underline cursor-pointer"
            >
              Lire la charte complète →
            </button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
