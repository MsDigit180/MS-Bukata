import {
  CommissionSettings,
  NIAMEY_ZONES,
  NiameyZoneDoc,
  PlatformSettingsDoc,
  ServiceVertical,
} from '../types/models';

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
  supportPhone: '22790000000',
  slaHours: 48,
  updatedAt: new Date().toISOString(),
  updatedByUid: 'system',
};

/**
 * Configuration des 3 filières d'excellence du MVP Niamey
 * Stockée et administrable dans la collection Firestore `services/{serviceId}`.
 */
export const DEFAULT_SERVICES: ServiceVertical[] = [
  {
    id: 'it_services',
    title: 'Services informatiques',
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
    id: 'tutoring',
    title: 'Encadrement scolaire (Tutorat)',
    shortTitle: 'Encadrement scolaire',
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
    id: 'electrical',
    title: 'Dépannage électrique',
    shortTitle: 'Électricité',
    billingModelLabel: 'Sur devis variable selon intervention',
    commissionRuleLabel: '10 à 12 % du montant réel',
    settlementCycle: 'apres_intervention',
    settlementCycleLabel: 'Règlement après chaque intervention',
    targetPartnerCapacity: 'Partenaire agréé',
    description:
      'Recherche de panne franche ou court-circuit, mise en sécurité tableau électrique, équilibrage de phases NIGELEC, installation inverseur groupe électrogène / solaire.',
    examples: [
      'Dépannage coupure interne & court-circuit urgent',
      'Remplacement disjoncteur & sécurisation tableau',
      'Installation régulateur de tension & inverseur solaire',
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
    description: 'Grille de commissions (commissions) et configuration globale (platform).',
    category: 'config' as const,
  },
  {
    name: 'services',
    label: 'Filières de services (services)',
    description: 'Catalogue des filières spécialisées (Informatique, Tutorat, Électricité).',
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
    label: 'Partenaires (partners)',
    description: 'Fiches publiques des prestataires audités et certifiés.',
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
];
