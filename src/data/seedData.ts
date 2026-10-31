import { CommissionSettings, ServiceVertical } from '../types/models';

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
