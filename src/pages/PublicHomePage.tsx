import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  HelpCircle,
  Laptop,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getReviewsForPartner,
  getServices,
  getVisiblePartnersForClient,
  subscribePartners,
  subscribeServices,
} from '../services/dataService';
import {
  formatNigerPhoneDisplay,
} from '../services/firebaseClient';
import {
  NIAMEY_ZONES,
  PartnerAggregatedStats,
  PartnerProfile,
  Review,
  ServiceVertical,
  VerticalId,
} from '../types/models';
import { buildWhatsAppUrl } from '../utils/whatsapp';

export const PublicHomePage: React.FC = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [services, setServices] = useState<ServiceVertical[]>(() => getServices());
  const [allVisiblePartners, setAllVisiblePartners] = useState<
    Array<PartnerProfile & { stats: PartnerAggregatedStats }>
  >(() => getVisiblePartnersForClient());

  const [activeTab, setActiveTab] = useState<VerticalId | 'all'>('all');
  const [selectedZone, setSelectedZone] = useState<string>('all');
  const [inspectPartnerReviews, setInspectPartnerReviews] = useState<{
    partner: PartnerProfile & { stats: PartnerAggregatedStats };
    reviews: Review[];
  } | null>(null);

  useEffect(() => {
    const unsubServices = subscribeServices((list) => setServices(list));
    const unsubPartners = subscribePartners((list) => {
      setAllVisiblePartners(list.filter((p) => p.status === 'actif'));
    });
    return () => {
      unsubServices();
      unsubPartners();
    };
  }, []);

  const filteredPartners = allVisiblePartners.filter((p) => {
    const matchVertical = activeTab === 'all' || p.verticalId === activeTab;
    const matchZone =
      selectedZone === 'all' || p.zones.some((z) => z.includes(selectedZone));
    return matchVertical && matchZone;
  });

  const handleRequestService = (verticalId: VerticalId, partnerId?: string) => {
    if (!currentUser) {
      // Visiteur non connecté : redirection vers connexion en mémorisant l'intention
      navigate('/connexion', {
        state: {
          from: '/client',
          verticalId,
          partnerId,
        },
      });
    } else if (currentUser.role === 'client') {
      // Client déjà connecté : direction immédiate vers son formulaire pré-rempli
      navigate('/client', {
        state: {
          targetVertical: verticalId,
          targetPartnerId: partnerId,
        },
      });
    } else if (currentUser.role === 'partner') {
      navigate('/partenaire');
    } else if (currentUser.role === 'admin') {
      navigate('/admin');
    }
  };

  const handleOpenReviewsModal = (
    partner: PartnerProfile & { stats: PartnerAggregatedStats }
  ) => {
    const reviews = getReviewsForPartner(partner.uid, 10);
    setInspectPartnerReviews({ partner, reviews });
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-900 to-slate-800 text-white py-16 px-4 sm:px-8 -mx-4 sm:-mx-8">
        <div className="max-w-5xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            Pilote officiel à Niamey, Niger · 3 filières d’excellence
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight max-w-3xl mx-auto leading-tight">
            Trouvez un professionnel vérifié à Niamey en toute sérénité.
          </h1>

          <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            MS-Bukata sélectionne et certifie des prestataires établis pour vos besoins
            informatiques, l’encadrement scolaire de vos enfants et vos urgences électriques.
            Tarifs clairs, professionnels vérifiés et règlement direct après chaque intervention.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="#services"
              className="min-h-[44px] px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              Découvrir nos 3 services
            </a>
            <a
              href="#partenaires"
              className="min-h-[44px] px-6 py-2.5 bg-white/10 hover:bg-white/15 text-white text-sm font-semibold rounded-xl border border-white/10 transition-all flex items-center gap-2 cursor-pointer"
            >
              Consulter les partenaires ({allVisiblePartners.length})
            </a>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-8 max-w-4xl mx-auto border-t border-slate-700/60 text-left">
            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <div className="text-xs text-slate-400">Zone d’intervention</div>
              <div className="text-sm font-bold text-white mt-0.5">Niamey (5 communes)</div>
            </div>
            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <div className="text-xs text-slate-400">Partenaires vérifiés</div>
              <div className="text-sm font-bold text-white mt-0.5">Audités & certifiés</div>
            </div>
            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <div className="text-xs text-slate-400">Paiement direct</div>
              <div className="text-sm font-bold text-white mt-0.5">Espèces ou Mobile Money</div>
            </div>
            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <div className="text-xs text-slate-400">Garantie fidélité</div>
              <div className="text-sm font-bold text-white mt-0.5">Clause de 6 mois</div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Presentation Section */}
      <section id="services" className="max-w-6xl mx-auto px-4 scroll-mt-20 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Nos 3 filières spécialisées à Niamey
          </h2>
          <p className="text-sm text-slate-600">
            Chaque filière dispose d’une modalité tarifaire claire et d’un encadrement strict.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {services.length === 0 ? (
            <div className="col-span-full py-12 px-4 text-center bg-white rounded-2xl border border-slate-200">
              <p className="text-sm text-slate-500">Aucun service disponible pour le moment.</p>
            </div>
          ) : (
            services.map((svc) => {
            const icon =
              svc.id === 'it_services' ? (
                <Laptop className="w-5 h-5 text-blue-600" />
              ) : svc.id === 'tutoring' ? (
                <BookOpen className="w-5 h-5 text-amber-600" />
              ) : (
                <Zap className="w-5 h-5 text-emerald-600" />
              );

            const badgeColor =
              svc.id === 'it_services'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : svc.id === 'tutoring'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200';

            return (
              <div
                key={svc.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between hover:border-slate-300 hover:shadow-sm transition-all"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center">
                      {icon}
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${badgeColor}`}
                    >
                      {svc.billingModelLabel}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {svc.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {svc.description}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Exemples d’interventions :
                    </div>
                    {svc.examples.map((ex, idx) => (
                      <div
                        key={idx}
                        className="text-xs text-slate-700 flex items-start gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{ex}</span>
                      </div>
                    ))}
                  </div>

                  <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1 text-slate-600 border border-slate-100">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Règlement :</span>
                      <span className="font-medium text-slate-900">
                        {svc.settlementCycleLabel}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Mise en relation :</span>
                      <span className="font-semibold text-emerald-700">
                        Professionnels vérifiés
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-6">
                  <button
                    type="button"
                    onClick={() => handleRequestService(svc.id)}
                    className="w-full min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <span>Demander ce service</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
        </div>
      </section>

      {/* Verified Partners Catalog Section */}
      <section id="partenaires" className="max-w-6xl mx-auto px-4 scroll-mt-20 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Partenaires certifiés en activité
            </h2>
            <p className="text-sm text-slate-600">
              Consultez leurs compétences, notes vérifiées et grilles tarifaires indicatives.
            </p>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tous ({allVisiblePartners.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('it_services')}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'it_services'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Informatique
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tutoring')}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'tutoring'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tutorat
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('electrical')}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  activeTab === 'electrical'
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Électricité
              </button>
            </div>

            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-slate-900"
            >
              <option value="all">Tous les quartiers de Niamey</option>
              {NIAMEY_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Partners Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPartners.map((partner) => {
            const vertical = services.find((s) => s.id === partner.verticalId);

            return (
              <div
                key={partner.uid}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between hover:border-slate-300 hover:shadow-xs transition-all space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-display text-base font-bold text-slate-900">
                          {partner.businessName}
                        </h4>
                        <span title="Partenaire vérifié par MS-Bukata" className="inline-flex items-center">
                          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 font-medium mt-0.5">
                        {partner.fullName}
                      </div>
                    </div>

                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                      {vertical?.shortTitle}
                    </span>
                  </div>

                  {/* Rating & Reviews */}
                  <div className="flex items-center gap-2 text-xs">
                    <div className="flex items-center text-amber-500">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span className="ml-1 font-mono font-bold text-slate-900">
                        {partner.stats.averageRating !== null
                          ? partner.stats.averageRating.toFixed(1)
                          : 'Nouveau'}
                      </span>
                    </div>
                    <span className="text-slate-400">·</span>
                    <button
                      type="button"
                      onClick={() => handleOpenReviewsModal(partner)}
                      className="text-xs text-blue-600 hover:underline font-medium cursor-pointer"
                    >
                      {partner.stats.reviewCount} avis clients
                    </button>
                    <span className="text-slate-400">·</span>
                    <span className="text-xs text-slate-500">
                      {partner.stats.completedCount} missions
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                    {partner.bio}
                  </p>

                  <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-1 text-slate-700 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{partner.zones.join(', ')}</span>
                    </div>

                    <div className="flex items-center gap-1 text-slate-700 font-medium">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{partner.availabilityNote}</span>
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-2.5 text-xs text-slate-700 font-medium border border-slate-100 flex items-center justify-between">
                    <span className="text-slate-500">Tarif indicatif :</span>
                    <span className="font-semibold text-slate-900 font-mono">
                      {partner.indicativePriceLabel}
                    </span>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleRequestService(partner.verticalId, partner.uid)}
                    className="w-full min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <span>Demander ce partenaire</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {filteredPartners.length === 0 && (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
            <p className="text-sm text-slate-500">
              Aucun partenaire actif ne correspond à ce filtre pour le moment.
            </p>
          </div>
        )}
      </section>

      {/* How it Works Section */}
      <section id="comment-ca-marche" className="max-w-5xl mx-auto px-4 scroll-mt-20 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Comment fonctionne MS-Bukata ?
          </h2>
          <p className="text-sm text-slate-600">
            Un parcours simple et fluide conçu pour les usagers et professionnels de Niamey.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-display font-bold text-sm">
              1
            </div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Sélection & Demande
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Consultez nos 3 filières, choisissez votre partenaire en fonction de ses avis et
              de son quartier, puis décrivez votre besoin en 2 minutes.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-display font-bold text-sm">
              2
            </div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Intervention directe
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Le partenaire confirme sa disponibilité sous 3h à 12h. Vous échangez par
              téléphone ou WhatsApp et il intervient à votre domicile ou bureau.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-display font-bold text-sm">
              3
            </div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Règlement & Évaluation
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Vous réglez directement le partenaire (espèces ou Mobile Money). Le partenaire
              déclare le montant réel et vous notez la prestation pour la communauté.
            </p>
          </div>
        </div>
      </section>

      {/* Guarantees & Anti-Bypass Policy */}
      <section className="max-w-5xl mx-auto px-4 space-y-4">
        <div className="bg-emerald-950 text-white rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            Engagements réciproques & Clause de fidélité 6 mois
          </div>

          <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
            Transparence totale et respect des artisans locaux
          </h3>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
            La mise en relation par MS-Bukata garantit des intervenants identifiés, assurés et
            notés. Conformément à notre charte d'utilisation, tout client ayant découvert un
            professionnel via la plateforme s'engage à faire transiter ses futures demandes
            avec ce même professionnel par MS-Bukata pendant une durée minimale de 6 mois.
            Cette règle protège notre écosystème et garantit le maintien d'un service de haute
            qualité à Niamey.
          </p>

          <div className="pt-2 flex flex-wrap gap-4 text-xs text-emerald-200">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Partenaires vérifiés sur pièce d'identité
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Aucun frais d’inscription pour le client
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Médiation garantie en cas de réclamation
            </span>
          </div>
        </div>
      </section>

      {/* Contact & Support Section */}
      <section id="contact" className="max-w-5xl mx-auto px-4 scroll-mt-20 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="space-y-4">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                Support local à Niamey
              </span>

              <h2 className="font-display text-2xl font-bold text-slate-900">
                Une question ou un besoin urgent ?
              </h2>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Notre équipe est disponible pour vous assister, orienter votre demande vers le
                bon spécialiste ou résoudre une situation d'urgence à Niamey.
              </p>

              <div className="space-y-2 text-xs text-slate-700">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  <span>Quartier Plateau, Commune I, Niamey, République du Niger</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <span>Lundi au Samedi : 08h00 – 19h30</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-slate-400" />
                  <span>Assistance téléphonique : +227 96 11 22 33</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-6 border border-slate-200 space-y-4 text-center">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
                <MessageCircle className="w-6 h-6" />
              </div>

              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Assistance WhatsApp Bukata
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Échangez directement avec notre équipe locale en direct.
                </p>
              </div>

              <a
                href={buildWhatsAppUrl(
                  '22790000000',
                  'Bonjour MS-Bukata, je souhaite un renseignement sur vos services à Niamey.'
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs"
              >
                <MessageCircle className="w-4 h-4" />
                Ouvrir la discussion WhatsApp (+227)
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Reviews Modal */}
      {inspectPartnerReviews && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Avis clients · {inspectPartnerReviews.partner.businessName}
                </h3>
                <p className="text-xs text-slate-500">
                  {inspectPartnerReviews.partner.fullName} ({inspectPartnerReviews.reviews.length}{' '}
                  avis enregistrés)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPartnerReviews(null)}
                className="text-slate-400 hover:text-slate-600 p-1 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 pt-2">
              {inspectPartnerReviews.reviews.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-4 text-center">
                  Aucun avis rédigé pour le moment pour ce partenaire.
                </p>
              ) : (
                inspectPartnerReviews.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        {rev.clientName}
                      </span>
                      <div className="flex items-center text-amber-500 text-xs">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3 h-3 ${
                              i < rev.rating ? 'fill-current' : 'text-slate-300'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    {rev.comment && (
                      <p className="text-xs text-slate-700 italic">"{rev.comment}"</p>
                    )}
                    <div className="text-[10px] text-slate-400">
                      {new Date(rev.createdAt).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectPartnerReviews(null)}
                className="min-h-[40px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
