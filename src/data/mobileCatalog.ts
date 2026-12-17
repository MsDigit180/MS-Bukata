import promoBannerHomeImg from '../assets/images/promo_banner_home_1796416431588.webp';
import promoBannerCleaningImg from '../assets/images/promo_banner_cleaning_1796416432008.webp';
import offersHeaderBannerImg from '../assets/images/offers_header_banner_1796416430762.webp';
import serviceElectricalImg from '../assets/images/service_electrical_repair_1796416432048.webp';
import serviceAcCleaningImg from '../assets/images/service_ac_cleaning_1796416432056.webp';
import serviceBeautyCareImg from '../assets/images/service_beauty_care_1796416432425.webp';

export const OFFERS_BANNER_IMAGE = offersHeaderBannerImg;

export function formatCfa(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FCFA`;
}

export type MobileCategoryId =
  | 'entretien_corporel'
  | 'administratif_freelance'
  | 'transport_logistique'
  | 'menage_entretien'
  | 'bricolage'
  | 'electricite'
  | 'btp'
  | 'academique';

export interface MobileCategory {
  id: MobileCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  firestoreCategoryId: string;
}

export const MOBILE_CATEGORIES: MobileCategory[] = [
  {
    id: 'entretien_corporel',
    label: 'Entretien Corporel',
    shortLabel: 'Entretien Corporel',
    description: 'Coiffure, soins esthétiques et bien-être à domicile à Niamey.',
    firestoreCategoryId: 'events_wellness',
  },
  {
    id: 'administratif_freelance',
    label: 'Administratif & Freelance',
    shortLabel: 'Administratif & Freelance',
    description: 'Bureautique, informatique, rédaction, infographie et web.',
    firestoreCategoryId: 'tech_digital',
  },
  {
    id: 'transport_logistique',
    label: 'Transport & Logistique',
    shortLabel: 'Transport & Logistique',
    description: 'Déménagement, courses express et dépannage auto/moto.',
    firestoreCategoryId: 'auto_logistics',
  },
  {
    id: 'menage_entretien',
    label: 'Ménage & Entretien',
    shortLabel: 'Ménage & Entretien',
    description: 'Nettoyage complet, désinsectisation, jardinage et pressing.',
    firestoreCategoryId: 'home_daily',
  },
  {
    id: 'bricolage',
    label: 'Bricolage',
    shortLabel: 'Bricolage',
    description: 'Plomberie, entretien climatiseur, menuiserie et petites réparations.',
    firestoreCategoryId: 'home_building',
  },
  {
    id: 'electricite',
    label: 'Électricité',
    shortLabel: 'Électricité',
    description: 'Dépannage électrique urgent, tableau NIGELEC et kits solaires.',
    firestoreCategoryId: 'home_building',
  },
  {
    id: 'btp',
    label: 'BTP',
    shortLabel: 'BTP',
    description: 'Peinture, carrelage, maçonnerie et étanchéité de toiture.',
    firestoreCategoryId: 'home_building',
  },
  {
    id: 'academique',
    label: 'Académique',
    shortLabel: 'Académique',
    description: 'Soutien scolaire, tutorat à domicile et préparation aux examens.',
    firestoreCategoryId: 'education_training',
  },
];

export interface PromoBannerItem {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  image?: string;
  gradientClass: string;
  targetCategory?: MobileCategoryId | 'offres';
}

export const PROMO_BANNERS: PromoBannerItem[] = [
  {
    id: 'promo_elec_solaire',
    title: 'Dépannage Électrique & Solaire',
    subtitle: 'Techniciens certifiés à Niamey sous 2h · Devis transparent',
    ctaLabel: 'Explorer',
    image: promoBannerHomeImg,
    gradientClass: 'from-[#063868]/90 via-[#0C74C9]/70 to-transparent',
    targetCategory: 'electricite',
  },
  {
    id: 'promo_menage_clim',
    title: 'Maison Propre & Climatisée',
    subtitle: 'Ménage complet, désinsectisation et entretien split dès 5 000 FCFA',
    ctaLabel: 'Voir les services',
    image: promoBannerCleaningImg,
    gradientClass: 'from-[#0F172A]/85 via-[#0C74C9]/60 to-transparent',
    targetCategory: 'menage_entretien',
  },
  {
    id: 'promo_offres',
    title: 'Offres & Coupons Niamey',
    subtitle: 'Économisez jusqu’à 20 % sur vos réservations groupées',
    ctaLabel: 'Voir les offres',
    image: offersHeaderBannerImg,
    gradientClass: 'from-[#1E293B]/90 via-[#0C74C9]/65 to-transparent',
    targetCategory: 'offres',
  },
];

export interface MobileServiceItem {
  id: string;
  verticalId: string;
  categoryId: MobileCategoryId;
  firestoreCategoryId?: string;
  categoryLabel: string;
  title: string;
  priceFcfa: number;
  unitLabel: string;
  rating: number;
  reviewCount: number;
  duration: string;
  isPopular: boolean;
  image?: string;
  visualType:
    | 'photo'
    | 'haircut'
    | 'skincare'
    | 'laptop'
    | 'admin_docs'
    | 'delivery'
    | 'auto_repair'
    | 'cleaning'
    | 'laundry'
    | 'plumbing'
    | 'solar'
    | 'painting'
    | 'masonry'
    | 'tutoring'
    | 'languages';
  description: string;
  included: string[];
}

export const MOBILE_SERVICES: MobileServiceItem[] = [
  {
    id: 'srv_elec_depannage',
    verticalId: 'electrical',
    categoryId: 'electricite',
    categoryLabel: 'Électricité',
    title: 'Dépannage électrique urgent',
    priceFcfa: 5000,
    unitLabel: 'diagnostic & base',
    rating: 4.9,
    reviewCount: 42,
    duration: '1h – 2h',
    isPopular: true,
    image: serviceElectricalImg,
    visualType: 'photo',
    description:
      'Recherche de panne, court-circuit, remplacement de disjoncteur ou sécurisation de tableau électrique à domicile ou au bureau à Niamey.',
    included: [
      'Diagnostic complet du circuit et tableau NIGELEC',
      'Vérification de mise à la terre et disjoncteur différentiel',
      'Devis détaillé avant tout remplacement de pièce',
    ],
  },
  {
    id: 'srv_clim_entretien',
    verticalId: 'ac_cooling',
    categoryId: 'bricolage',
    categoryLabel: 'Bricolage',
    title: 'Entretien climatiseur split',
    priceFcfa: 7500,
    unitLabel: 'par appareil',
    rating: 4.8,
    reviewCount: 38,
    duration: '1h',
    isPopular: true,
    image: serviceAcCleaningImg,
    visualType: 'photo',
    description:
      'Nettoyage haute pression de l’unité intérieure et extérieure, désinfection des filtres et contrôle de pression du gaz R410A/R32.',
    included: [
      'Lavage complet turbine, bac et condenseur',
      'Désinfection antibactérienne des filtres',
      'Contrôle température et débit d’air froid',
    ],
  },
  {
    id: 'srv_coiffure_soins',
    verticalId: 'beauty_wellness',
    categoryId: 'entretien_corporel',
    categoryLabel: 'Entretien Corporel',
    title: 'Coiffure & Soins à domicile',
    priceFcfa: 5000,
    unitLabel: 'par séance',
    rating: 4.9,
    reviewCount: 29,
    duration: '1h – 1h30',
    isPopular: true,
    image: serviceBeautyCareImg,
    visualType: 'photo',
    description:
      'Coupe soignée, taille de barbe, tresses ou mise en beauté réalisée directement chez vous par un professionnel équipé et ponctuel.',
    included: [
      'Matériel désinfecté avant chaque prestation',
      'Déplacement inclus dans les 5 communes de Niamey',
      'Finitions et soins adaptés inclus',
    ],
  },
  {
    id: 'srv_soutien_scolaire',
    verticalId: 'tutoring',
    categoryId: 'academique',
    categoryLabel: 'Académique',
    title: 'Soutien scolaire Maths & PC',
    priceFcfa: 25000,
    unitLabel: 'forfait mensuel',
    rating: 4.9,
    reviewCount: 34,
    duration: '3 séances / sem.',
    isPopular: true,
    visualType: 'tutoring',
    description:
      'Encadrement personnalisé du primaire à la Terminale (Séries C, D, A4) avec préparation intensive aux devoirs, BEPC et Baccalauréat.',
    included: [
      'Bilan initial du niveau de l’élève',
      'Exercices corrigés et fiches de révision',
      'Compte-rendu mensuel aux parents',
    ],
  },
  {
    id: 'srv_menage_villa',
    verticalId: 'cleaning_hygiene',
    categoryId: 'menage_entretien',
    categoryLabel: 'Ménage & Entretien',
    title: 'Grand ménage villa & bureau',
    priceFcfa: 10000,
    unitLabel: 'par passage',
    rating: 4.7,
    reviewCount: 24,
    duration: '3h – 4h',
    isPopular: true,
    visualType: 'cleaning',
    description:
      'Nettoyage en profondeur des sols, vitres, sanitaires, cuisine et dépoussiérage complet avec produits adaptés.',
    included: [
      'Équipe de 2 agents vérifiés MS-Bukata',
      'Nettoyage vitres, sols, cuisine et salles d’eau',
      'Désinfection des surfaces fréquemment touchées',
    ],
  },
  {
    id: 'srv_it_maintenance',
    verticalId: 'it_services',
    categoryId: 'administratif_freelance',
    categoryLabel: 'Administratif & Freelance',
    title: 'Maintenance PC & Réseau Wi-Fi',
    priceFcfa: 10000,
    unitLabel: 'par intervention',
    rating: 4.8,
    reviewCount: 31,
    duration: '1h30',
    isPopular: true,
    visualType: 'laptop',
    description:
      'Réparation ordinateur portable, suppression de virus, installation système/bureautique, configuration routeur Wi-Fi et imprimante.',
    included: [
      'Diagnostic matériel & logiciel complet',
      'Optimisation vitesse et sauvegarde sécurisée',
      'Configuration réseau local ou partage imprimante',
    ],
  },
  {
    id: 'srv_esthetique_bien_etre',
    verticalId: 'beauty_wellness',
    categoryId: 'entretien_corporel',
    categoryLabel: 'Entretien Corporel',
    title: 'Soin visage, manucure & henné',
    priceFcfa: 7500,
    unitLabel: 'par séance',
    rating: 4.7,
    reviewCount: 18,
    duration: '1h30',
    isPopular: false,
    visualType: 'skincare',
    description:
      'Soins esthétiques complets à domicile : soin du visage purifiant, manucure/pédicure et pose de henné pour cérémonies.',
    included: [
      'Produits dermatologiques de qualité',
      'Kit stérile individuel fourni',
      'Rendez-vous flexible en semaine et week-end',
    ],
  },
  {
    id: 'srv_redaction_bureautique',
    verticalId: 'web_design',
    categoryId: 'administratif_freelance',
    categoryLabel: 'Administratif & Freelance',
    title: 'Saisie, CV & Design graphique',
    priceFcfa: 5000,
    unitLabel: 'par dossier',
    rating: 4.6,
    reviewCount: 15,
    duration: '24h',
    isPopular: false,
    visualType: 'admin_docs',
    description:
      'Mise en forme de mémoires, rapports, création de CV professionnels, logos et supports de communication pour entreprises.',
    included: [
      'Mise en page Word / PowerPoint / PDF prête à imprimer',
      '2 séries de révisions incluses',
      'Livraison numérique rapide ou remise en main propre',
    ],
  },
  {
    id: 'srv_demenagement_express',
    verticalId: 'moving_delivery',
    categoryId: 'transport_logistique',
    categoryLabel: 'Transport & Logistique',
    title: 'Déménagement & Transport colis',
    priceFcfa: 15000,
    unitLabel: 'par trajet',
    rating: 4.8,
    reviewCount: 22,
    duration: '2h – 4h',
    isPopular: false,
    visualType: 'delivery',
    description:
      'Transport sécurisé de meubles, électroménager et cartons entre tous les quartiers de Niamey avec manutention soignée.',
    included: [
      'Véhicule utilitaire adapté et sangles de protection',
      'Chargement et déchargement pris en charge',
      'Suivi téléphonique jusqu’à l’arrivée',
    ],
  },
  {
    id: 'srv_mecanique_mobile',
    verticalId: 'auto_mechanics',
    categoryId: 'transport_logistique',
    categoryLabel: 'Transport & Logistique',
    title: 'Mécanique auto & Vidange sur place',
    priceFcfa: 10000,
    unitLabel: 'main-d’œuvre',
    rating: 4.7,
    reviewCount: 19,
    duration: '1h30',
    isPopular: false,
    visualType: 'auto_repair',
    description:
      'Diagnostic panne voiture, changement batterie, vidange complète et contrôle freinage directement à votre domicile ou lieu de panne.',
    included: [
      'Valise de diagnostic OBD multimarque',
      'Contrôle niveaux, batterie et courroies',
      'Intervention rapide dans les 5 communes',
    ],
  },
  {
    id: 'srv_pressing_couture',
    verticalId: 'tailoring_laundry',
    categoryId: 'menage_entretien',
    categoryLabel: 'Ménage & Entretien',
    title: 'Pressing collecte & Couture express',
    priceFcfa: 5000,
    unitLabel: 'lot jusqu’à 10 pièces',
    rating: 4.6,
    reviewCount: 14,
    duration: '24h – 48h',
    isPopular: false,
    visualType: 'laundry',
    description:
      'Collecte de linge à domicile, lavage soigné, repassage vapeur et retouches de couture sur tenues traditionnelles ou modernes.',
    included: [
      'Collecte et retour à domicile inclus',
      'Traitement délicat des boubous et bazins',
      'Emballage individuel sur cintre',
    ],
  },
  {
    id: 'srv_plomberie_fuites',
    verticalId: 'plumbing',
    categoryId: 'bricolage',
    categoryLabel: 'Bricolage',
    title: 'Plomberie, Fuites & Débouchage',
    priceFcfa: 6000,
    unitLabel: 'par intervention',
    rating: 4.8,
    reviewCount: 27,
    duration: '1h – 2h',
    isPopular: false,
    visualType: 'plumbing',
    description:
      'Réparation de fuite d’eau, remplacement de robinet ou siphon, débouchage d’évier/WC et installation de surpresseur.',
    included: [
      'Détection de fuite et étanchéité raccords',
      'Débouchage mécanique haute efficacité',
      'Vérification pression château d’eau / surpresseur',
    ],
  },
  {
    id: 'srv_solaire_installation',
    verticalId: 'electrical',
    categoryId: 'electricite',
    categoryLabel: 'Électricité',
    title: 'Maintenance & Kit Solaire',
    priceFcfa: 15000,
    unitLabel: 'contrôle & pose',
    rating: 4.9,
    reviewCount: 21,
    duration: '2h – 3h',
    isPopular: false,
    visualType: 'solar',
    description:
      'Nettoyage et optimisation de panneaux solaires, raccordement onduleur/batteries et pose d’inverseur automatique groupe/NIGELEC.',
    included: [
      'Test de charge batteries et régulateur MPPT',
      'Nettoyage poussière des panneaux solaires',
      'Sécurisation câblage DC et parafoudre',
    ],
  },
  {
    id: 'srv_peinture_decoration',
    verticalId: 'painting_masonry',
    categoryId: 'btp',
    categoryLabel: 'BTP',
    title: 'Peinture intérieure & Façade',
    priceFcfa: 20000,
    unitLabel: 'à partir de (pièce)',
    rating: 4.7,
    reviewCount: 16,
    duration: '1 – 2 jours',
    isPopular: false,
    visualType: 'painting',
    description:
      'Rafraîchissement de murs, rebouchage de fissures, enduit lisse et application de peinture acrylique ou satinée lavable.',
    included: [
      'Protection des sols et meubles incluse',
      'Préparation des supports et sous-couche',
      'Finition soignée sans traces',
    ],
  },
  {
    id: 'srv_maconnerie_etancheite',
    verticalId: 'painting_masonry',
    categoryId: 'btp',
    categoryLabel: 'BTP',
    title: 'Maçonnerie, Carrelage & Toiture',
    priceFcfa: 25000,
    unitLabel: 'sur visite technique',
    rating: 4.8,
    reviewCount: 12,
    duration: 'Sur devis',
    isPopular: false,
    visualType: 'masonry',
    description:
      'Étanchéité dalle avant hivernage, pose de carrelage, reprise d’enduit et petites rénovations de bâtiment à Niamey.',
    included: [
      'Visite technique et métré sur place',
      'Conseil matériaux adaptés au climat sahélien',
      'Chantier nettoyé en fin d’intervention',
    ],
  },
  {
    id: 'srv_langues_bureautique',
    verticalId: 'pro_training',
    categoryId: 'academique',
    categoryLabel: 'Académique',
    title: 'Cours d’Anglais & Excel Pro',
    priceFcfa: 20000,
    unitLabel: 'forfait mensuel',
    rating: 4.8,
    reviewCount: 17,
    duration: '2 séances / sem.',
    isPopular: false,
    visualType: 'languages',
    description:
      'Formation pratique à domicile ou en ligne : anglais professionnel, Excel avancé et préparation aux concours et entretiens.',
    included: [
      'Programme adapté à votre objectif métier',
      'Supports numériques et exercices pratiques',
      'Horaires flexibles en soirée ou week-end',
    ],
  },
];

export interface DemoOffer {
  id: string;
  code: string;
  title: string;
  description: string;
  discountPercent: number;
  maxDiscountFcfa: number;
  minOrderFcfa: number;
  categoryLabel: string;
  validUntil: string;
  targetServiceId?: string;
}

export const DEMO_OFFERS: DemoOffer[] = [
  {
    id: 'offer_clim_20',
    code: 'CLIM20',
    title: '-20 % sur l’entretien climatisation',
    description: 'Valable pour tout lavage complet et contrôle de split à Niamey.',
    discountPercent: 20,
    maxDiscountFcfa: 5000,
    minOrderFcfa: 7500,
    categoryLabel: 'Bricolage',
    validUntil: '31 déc. 2026',
    targetServiceId: 'srv_clim_entretien',
  },
  {
    id: 'offer_niamey_10',
    code: 'NIAMEY10',
    title: '-10 % sur votre 1ère réservation',
    description: 'Réduction immédiate applicable sur l’ensemble du catalogue MS-Bukata.',
    discountPercent: 10,
    maxDiscountFcfa: 5000,
    minOrderFcfa: 5000,
    categoryLabel: 'Toutes catégories',
    validUntil: '31 déc. 2026',
  },
  {
    id: 'offer_bac_15',
    code: 'ACADEMIE15',
    title: '-15 % sur le tutorat & formations',
    description: 'Accompagnement scolaire Maths/PC, Anglais ou bureautique à domicile.',
    discountPercent: 15,
    maxDiscountFcfa: 6000,
    minOrderFcfa: 15000,
    categoryLabel: 'Académique',
    validUntil: '31 déc. 2026',
    targetServiceId: 'srv_soutien_scolaire',
  },
];
