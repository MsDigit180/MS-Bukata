import {
  CommissionSettings,
  NIAMEY_ZONES,
  NiameyZoneDoc,
  PlatformSettingsDoc,
  ServiceCategory,
  ServiceVertical,
} from '../types/models';
import { getConfiguredAdminWhatsApp } from '../utils/whatsapp';

/**
 * Configuration par défaut des commissions de la plateforme MS-Bukata
 * Stockée et synchronisée dans le document Firestore `settings/commissions`.
 */
export const DEFAULT_COMMISSION_SETTINGS: CommissionSettings = {
  it_services: {
    defaultRate: 12,
    settlementCycle: 'hebdomadaire',
  },
  tutoring: {
    defaultRate: 10,
    settlementCycle: 'mensuel',
  },
  electrical: {
    minRate: 10,
    maxRate: 12,
    defaultRate: 11,
    settlementCycle: 'apres_intervention',
  },
  updatedAt: new Date().toISOString(),
  updatedByUid: 'system',
};

/**
 * Paramètres généraux de la plateforme MS-Bukata
 * Stockés dans le document Firestore `settings/platform`.
 */
export const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsDoc = {
  platformName: 'MS-Bukata Niamey',
  city: 'Niamey, Niger',
  supportPhone: getConfiguredAdminWhatsApp() || '',
  slaHours: 48,
  updatedAt: new Date().toISOString(),
  updatedByUid: 'system',
};

/**
 * Catégories officielles de classement des prestations MS-Bukata.
 */
export const SERVICE_CATEGORIES = [
  {
    id: 'tech_digital',
    label: 'Informatique & Numérique',
    description: 'Maintenance PC, téléphonie, réseaux, sécurité électronique et web.',
  },
  {
    id: 'home_building',
    label: 'Bâtiment, Énergie & Dépannage',
    description: 'Électricité, solaire, plomberie, climatisation, menuiserie et rénovation.',
  },
  {
    id: 'education_training',
    label: 'Éducation, Tutorat & Formation',
    description: 'Soutien scolaire à domicile, préparation aux examens et formations métiers.',
  },
  {
    id: 'home_daily',
    label: 'Maison, Entretien & Couture',
    description: 'Nettoyage, désinsectisation, jardinage, blanchisserie et couture.',
  },
  {
    id: 'auto_logistics',
    label: 'Automobile, Transport & Livraison',
    description: 'Mécanique auto/moto, dépannage routier, déménagement et courses.',
  },
  {
    id: 'events_wellness',
    label: 'Événements, Traiteur & Bien-être',
    description: 'Service traiteur, décoration, coiffure et esthétique à domicile.',
  },
] as const;

export const DEFAULT_SERVICE_CATEGORIES: ServiceCategory[] = SERVICE_CATEGORIES.map((cat, idx) => ({
  id: cat.id,
  label: cat.label,
  description: cat.description,
  order: idx + 1,
  isActive: true,
  createdAt: new Date().toISOString(),
}));

/**
 * Catalogue complet des prestations classées par catégorie dans `services/{serviceId}`.
 */
export const DEFAULT_SERVICES: ServiceVertical[] = [
  // 1. Informatique & Numérique
  {
    id: 'it_services',
    categoryId: 'tech_digital',
    categoryLabel: 'Informatique & Numérique',
    title: 'Services informatiques & Réseaux',
    shortTitle: 'Informatique',
    billingModelLabel: 'Prestation ponctuelle',
    commissionRuleLabel: '12 % du montant déclaré',
    settlementCycle: 'hebdomadaire',
    settlementCycleLabel: 'Règlement hebdomadaire',
    targetPartnerCapacity: 'Partenaires vérifiés',
    description:
      'Maintenance PC/Mac, installation réseau Wi-Fi & fibre, sauvegarde de données, configuration PME et dépannage logiciel à domicile ou au bureau à Niamey.',
    examples: [
      'Diagnostic & réparation ordinateur portable',
      'Déploiement réseau local / routeur Mikrotik PME',
      'Installation parc informatique & imprimantes',
    ],
  },
  {
    id: 'phone_repair',
    categoryId: 'tech_digital',
    categoryLabel: 'Informatique & Numérique',
    title: 'Réparation téléphones & Tablettes',
    shortTitle: 'Téléphonie',
    billingModelLabel: 'Prestation ponctuelle',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'hebdomadaire',
    settlementCycleLabel: 'Règlement hebdomadaire',
    targetPartnerCapacity: 'Techniciens certifiés',
    description:
      'Remplacement d’écran, batterie, connecteur de charge, déblocage logiciel et sauvegarde sécurisée pour smartphones iOS et Android.',
    examples: [
      'Remplacement écran et vitre tactile',
      'Changement de batterie et connecteur USB-C',
      'Récupération de données et réinitialisation',
    ],
  },
  {
    id: 'cctv_security',
    categoryId: 'tech_digital',
    categoryLabel: 'Informatique & Numérique',
    title: 'Vidéosurveillance, Alarme & Domotique',
    shortTitle: 'Vidéosurveillance',
    billingModelLabel: 'Sur devis selon équipement',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après intervention',
    targetPartnerCapacity: 'Installateurs agréés',
    description:
      'Installation de caméras IP/solaires, contrôle d’accès, alarmes anti-intrusion et accès à distance sur smartphone pour villas et commerces.',
    examples: [
      'Kit caméras de surveillance HD avec vision nocturne',
      'Configuration contrôle d’accès et interphone vidéo',
      'Maintenance enregistreur NVR et stockage',
    ],
  },
  {
    id: 'web_design',
    categoryId: 'tech_digital',
    categoryLabel: 'Informatique & Numérique',
    title: 'Création Web, Infographie & Bureautique',
    shortTitle: 'Web & Design',
    billingModelLabel: 'Forfait ou sur devis',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'hebdomadaire',
    settlementCycleLabel: 'Règlement hebdomadaire',
    targetPartnerCapacity: 'Freelances & agences',
    description:
      'Conception de sites vitrines, identité visuelle, supports imprimés, mise en page de rapports et gestion de présence digitale pour PME locales.',
    examples: [
      'Création site web vitrine ou e-catalogue',
      'Logo, charte graphique et affiches événementielles',
      'Saisie, mise en forme de mémoires et présentations',
    ],
  },

  // 2. Bâtiment, Énergie & Dépannage
  {
    id: 'electrical',
    categoryId: 'home_building',
    categoryLabel: 'Bâtiment, Énergie & Dépannage',
    title: 'Dépannage électrique & Solaire',
    shortTitle: 'Électricité',
    billingModelLabel: 'Sur devis variable selon intervention',
    commissionRuleLabel: '10 à 12 % du montant réel',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après chaque intervention',
    targetPartnerCapacity: 'Partenaire agréé',
    description:
      'Recherche de panne franche ou court-circuit, mise en sécurité tableau électrique, équilibrage de phases NIGELEC, installation inverseur groupe électrogène et kit solaire.',
    examples: [
      'Dépannage coupure interne & court-circuit urgent',
      'Remplacement disjoncteur & sécurisation tableau',
      'Installation régulateur de tension & inverseur solaire',
    ],
  },
  {
    id: 'plumbing',
    categoryId: 'home_building',
    categoryLabel: 'Bâtiment, Énergie & Dépannage',
    title: 'Plomberie, Sanitaire & Fuites',
    shortTitle: 'Plomberie',
    billingModelLabel: 'Intervention ou devis',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après intervention',
    targetPartnerCapacity: 'Plombiers qualifiés',
    description:
      'Réparation de fuites d’eau, débouchage de canalisations, pose de chauffe-eau, surpresseur, château d’eau et équipements sanitaires.',
    examples: [
      'Recherche et réparation de fuite encastrée ou apparente',
      'Installation de surpresseur et réservoir d’eau',
      'Pose de robinetterie, lavabo, WC et chauffe-eau',
    ],
  },
  {
    id: 'ac_cooling',
    categoryId: 'home_building',
    categoryLabel: 'Bâtiment, Énergie & Dépannage',
    title: 'Froid, Climatisation & Électroménager',
    shortTitle: 'Climatisation',
    billingModelLabel: 'Forfait entretien ou devis',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après intervention',
    targetPartnerCapacity: 'Frigoristes certifiés',
    description:
      'Pose, nettoyage complet, recharge de gaz frigorifique pour splits et armoires, ainsi que réparation de réfrigérateurs, congélateurs et machines à laver.',
    examples: [
      'Entretien et lavage haute pression climatiseur split',
      'Recharge gaz R410A / R32 et contrôle compresseur',
      'Dépannage réfrigérateur, congélateur et lave-linge',
    ],
  },
  {
    id: 'carpentry_welding',
    categoryId: 'home_building',
    categoryLabel: 'Bâtiment, Énergie & Dépannage',
    title: 'Menuiserie Bois, Aluminium & Soudure',
    shortTitle: 'Menuiserie',
    billingModelLabel: 'Sur devis sur mesure',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après intervention',
    targetPartnerCapacity: 'Artisans menuisiers',
    description:
      'Fabrication et réparation de portes, fenêtres vitrées aluminium, portails métalliques, grilles de protection, placards et mobilier sur mesure.',
    examples: [
      'Pose ou réparation de porte, serrure et fenêtre alu',
      'Soudure portail métallique, grille antivol et auvent',
      'Réparation et vernissage de meubles et placards',
    ],
  },
  {
    id: 'painting_masonry',
    categoryId: 'home_building',
    categoryLabel: 'Bâtiment, Énergie & Dépannage',
    title: 'Peinture, Carrelage & Maçonnerie',
    shortTitle: 'Maçonnerie & Peinture',
    billingModelLabel: 'Sur devis au m² ou forfait',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après intervention',
    targetPartnerCapacity: 'Équipes bâtiment',
    description:
      'Travaux de peinture intérieure/extérieure, étanchéité toiture avant hivernage, pose de carrelage, faux-plafonds et petites réparations de maçonnerie.',
    examples: [
      'Peinture complète appartement, villa ou bureau',
      'Étanchéité terrasse et reprise fissures toiture',
      'Pose de carrelage, faïence et enduit décoratif',
    ],
  },

  // 3. Éducation, Tutorat & Formation
  {
    id: 'tutoring',
    categoryId: 'education_training',
    categoryLabel: 'Éducation, Tutorat & Formation',
    title: 'Encadrement scolaire (Tutorat)',
    shortTitle: 'Tutorat scolaire',
    billingModelLabel: 'Abonnement mensuel récurrent',
    commissionRuleLabel: "10 % de l'abonnement mensuel",
    settlementCycle: 'mensuel',
    settlementCycleLabel: 'Règlement mensuel',
    targetPartnerCapacity: 'Partenaires pédagogiques',
    description:
      'Soutien scolaire à domicile du primaire à la Terminale (Séries C, D, A4), préparation intensive au BEPC et au Baccalauréat avec suivi mensuel.',
    examples: [
      'Mathématiques & Physique-Chimie (3ème & Terminale C/D)',
      'Français, Philosophie & Méthodologie de rédaction',
      'Suivi complet primaire & collège (3 séances / semaine)',
    ],
  },
  {
    id: 'pro_training',
    categoryId: 'education_training',
    categoryLabel: 'Éducation, Tutorat & Formation',
    title: 'Formation Bureautique, Langues & Concours',
    shortTitle: 'Formations & Langues',
    billingModelLabel: 'Forfait module ou mensuel',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'mensuel',
    settlementCycleLabel: 'Règlement mensuel',
    targetPartnerCapacity: 'Formateurs qualifiés',
    description:
      'Cours particuliers d’anglais professionnel, arabe, bureautique (Excel, Word, PowerPoint), comptabilité pratique et préparation aux concours administratifs.',
    examples: [
      'Anglais conversationnel & professionnel à domicile',
      'Maîtrise Excel avancé, Word et outils collaboratifs',
      'Préparation concours, tests d’entrée et prise de parole',
    ],
  },

  // 4. Maison, Entretien & Couture
  {
    id: 'cleaning_hygiene',
    categoryId: 'home_daily',
    categoryLabel: 'Maison, Entretien & Couture',
    title: 'Nettoyage, Ménage & Désinsectisation',
    shortTitle: 'Nettoyage & Hygiène',
    billingModelLabel: 'Forfait par passage',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'hebdomadaire',
    settlementCycleLabel: 'Règlement hebdomadaire',
    targetPartnerCapacity: 'Agents vérifiés',
    description:
      'Grand nettoyage de villas, appartements ou bureaux, nettoyage après chantier, lavage de tapis/canapés et traitement anti-nuisibles (moustiques, cafards, termites).',
    examples: [
      'Grand ménage complet villa ou bureaux professionnels',
      'Désinsectisation, dératisation et assainissement',
      'Shampouinage canapés, matelas et tapis à domicile',
    ],
  },
  {
    id: 'gardening_outdoor',
    categoryId: 'home_daily',
    categoryLabel: 'Maison, Entretien & Couture',
    title: 'Jardinage & Entretien d’espaces verts',
    shortTitle: 'Jardinage',
    billingModelLabel: 'Passage ponctuel ou mensuel',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'hebdomadaire',
    settlementCycleLabel: 'Règlement hebdomadaire',
    targetPartnerCapacity: 'Jardiniers paysagistes',
    description:
      'Aménagement de cours et jardins, taille de haies et arbres, entretien de pelouse, plantation ornementale et arrosage automatique.',
    examples: [
      'Taille d’arbres, haies et désherbage complet',
      'Création de massif floral et pose de gazon',
      'Entretien hebdomadaire cour et jardin résidentiel',
    ],
  },
  {
    id: 'tailoring_laundry',
    categoryId: 'home_daily',
    categoryLabel: 'Maison, Entretien & Couture',
    title: 'Couture sur mesure & Pressing à domicile',
    shortTitle: 'Couture & Pressing',
    billingModelLabel: 'À la pièce ou forfait',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'hebdomadaire',
    settlementCycleLabel: 'Règlement hebdomadaire',
    targetPartnerCapacity: 'Ateliers & tailleurs',
    description:
      'Prise de mesures à domicile pour tenues traditionnelles ou modernes, retouches rapides, broderie, et collecte/livraison de linge repassé.',
    examples: [
      'Confection boubous, costumes et tenues de cérémonie',
      'Retouches express et ajustements de vêtements',
      'Collecte pressing, lavage délicat et repassage',
    ],
  },

  // 5. Automobile, Transport & Livraison
  {
    id: 'auto_mechanics',
    categoryId: 'auto_logistics',
    categoryLabel: 'Automobile, Transport & Livraison',
    title: 'Mécanique Auto/Moto & Dépannage route',
    shortTitle: 'Mécanique Auto',
    billingModelLabel: 'Intervention ou devis',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après intervention',
    targetPartnerCapacity: 'Mécaniciens mobiles',
    description:
      'Diagnostic électronique valise OBD, vidange et révision à domicile, changement batterie, électricité automobile et dépannage sur place à Niamey.',
    examples: [
      'Diagnostic panne moteur & batterie à domicile',
      'Vidange complète, filtres et contrôle freinage',
      'Recharge climatisation automobile & électricité auto',
    ],
  },
  {
    id: 'moving_delivery',
    categoryId: 'auto_logistics',
    categoryLabel: 'Automobile, Transport & Livraison',
    title: 'Déménagement, Transport & Livraison express',
    shortTitle: 'Déménagement & Courses',
    billingModelLabel: 'Forfait trajet ou volume',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après intervention',
    targetPartnerCapacity: 'Transporteurs vérifiés',
    description:
      'Déménagement clé en main avec manutentionnaires et véhicule utilitaire, transport de matériel encombrant et courses urgentes dans les 5 communes.',
    examples: [
      'Déménagement appartement ou bureau avec emballage',
      'Transport de meubles, électroménager ou marchandises',
      'Livraison express de colis et plis à Niamey',
    ],
  },

  // 6. Événements, Traiteur & Bien-être
  {
    id: 'catering_events',
    categoryId: 'events_wellness',
    categoryLabel: 'Événements, Traiteur & Bien-être',
    title: 'Traiteur, Décoration & Événementiel',
    shortTitle: 'Traiteur & Événements',
    billingModelLabel: 'Sur devis selon convives',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après prestation',
    targetPartnerCapacity: 'Traiteurs & décorateurs',
    description:
      'Organisation de buffets d’entreprise, réceptions familiales (baptêmes, mariages), location de matériel, décoration de salle et couverture photo/vidéo.',
    examples: [
      'Pause-café et buffet déjeuner pour séminaire',
      'Service traiteur complet pour cérémonie familiale',
      'Décoration florale, sonorisation et reportage photo',
    ],
  },
  {
    id: 'beauty_wellness',
    categoryId: 'events_wellness',
    categoryLabel: 'Événements, Traiteur & Bien-être',
    title: 'Coiffure, Esthétique & Soins à domicile',
    shortTitle: 'Beauté à domicile',
    billingModelLabel: 'À la prestation',
    commissionRuleLabel: '10 % du montant déclaré',
    settlementCycle: 'hebdomadaire',
    settlementCycleLabel: 'Règlement hebdomadaire',
    targetPartnerCapacity: 'Prestataires certifiés',
    description:
      'Coiffure femme/homme à domicile, tresses, maquillage professionnel pour cérémonies, manucure/pédicure et soins relaxants sur rendez-vous.',
    examples: [
      'Coiffure et maquillage pour mariage ou soirée',
      'Coiffure homme et taille de barbe à domicile',
      'Soins esthétiques, manucure et henné',
    ],
  },
];

function buildZoneId(name: string, idx: number): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `zone_${idx + 1}_${slug}`;
}

function extractCommune(name: string): string {
  const match = name.match(/\(([^)]+)\)/);
  return match ? match[1] : 'Niamey';
}

/**
 * Zones géographiques officielles de Niamey stockées dans `zones/{zoneId}`.
 */
export const DEFAULT_NIAMEY_ZONES: NiameyZoneDoc[] = NIAMEY_ZONES.map((name, idx) => ({
  id: buildZoneId(name, idx),
  name,
  commune: extractCommune(name),
  isActive: true,
  order: idx + 1,
  createdAt: new Date().toISOString(),
}));

/**
 * Catalogue complet des 11 collections Firestore définies dans l'architecture MS-Bukata.
 */
export const FIRESTORE_COLLECTIONS_CATALOG = [
  {
    name: 'users',
    label: 'Utilisateurs (users)',
    description: 'Profils des clients, partenaires et administrateurs (PII protégée).',
    category: 'security' as const,
  },
  {
    name: 'admins',
    label: 'Administrateurs (admins)',
    description: 'Registre explicite des comptes administrateurs autorisés.',
    category: 'security' as const,
  },
  {
    name: 'settings',
    label: 'Paramètres (settings)',
    description: 'Grille de commissions (1 seul document : commissions).',
    category: 'config' as const,
  },
  {
    name: 'serviceCategories',
    label: 'Catégories de services (serviceCategories)',
    description: 'Catégories officielles utilisées pour classer et regrouper les prestations.',
    category: 'config' as const,
  },
  {
    name: 'services',
    label: 'Prestations & Filières (services)',
    description: 'Catalogue complet des prestations classées par catégories métiers.',
    category: 'config' as const,
  },
  {
    name: 'zones',
    label: 'Zones de Niamey (zones)',
    description: 'Communes et quartiers couverts à Niamey.',
    category: 'config' as const,
  },
  {
    name: 'partners',
    label: 'Partenaires privés (partners)',
    description: 'Données privées des prestataires (téléphone, nom complet, commissions, avertissements).',
    category: 'business' as const,
  },
  {
    name: 'partnerPublic',
    label: 'Catalogue public prestataires (partnerPublic)',
    description: 'Fiches publiques sans téléphone ni nom civil pour l’accueil et la recherche client.',
    category: 'business' as const,
  },
  {
    name: 'requests',
    label: 'Demandes (requests)',
    description: 'Demandes de prestations clients, statuts et commissions.',
    category: 'business' as const,
  },
  {
    name: 'reviews',
    label: 'Avis clients (reviews)',
    description: 'Évaluations vérifiées (1 avis par prestation terminée).',
    category: 'business' as const,
  },
  {
    name: 'disputes',
    label: 'Litiges (disputes)',
    description: 'Dossiers de médiation et arbitrage administratif.',
    category: 'business' as const,
  },
  {
    name: 'notifications',
    label: 'Notifications (notifications)',
    description: 'Alertes temps réel pour clients, partenaires et administrateurs.',
    category: 'business' as const,
  },
  {
    name: 'auditLogs',
    label: 'Journal d’audit (auditLogs)',
    description: 'Historique immuable des opérations administratives.',
    category: 'security' as const,
  },
  {
    name: 'fcmTokens',
    label: 'Jetons Push FCM (fcmTokens)',
    description: 'Jetons Firebase Cloud Messaging enregistrés pour les alertes push temps réel.',
    category: 'security' as const,
  },
  {
    name: 'logs',
    label: 'Traçabilité des actions (logs)',
    description: 'Traçabilité complète des actions critiques (création utilisateurs, statuts, commissions).',
    category: 'security' as const,
  },
];
