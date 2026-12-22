export const NOW = '2026-12-22T12:00:00Z';

export const ADMIN_USER = {
  uid: 'admin1',
  phone: '22790001001',
  syntheticEmail: 'ops-admin@example.com',
  fullName: 'Admin Plateforme',
  role: 'admin',
  niameyZone: 'Plateau (Commune I)',
  createdAt: NOW,
};

export const ADMIN_DOC = {
  uid: 'admin1',
  email: 'ops-admin@example.com',
  fullName: 'Admin Plateforme',
  role: 'admin',
  createdAt: NOW,
};

export const CLIENT_1 = {
  uid: 'client1',
  phone: '22796001001',
  syntheticEmail: '22796001001@bukata.app',
  fullName: 'Amadou Diallo',
  role: 'client',
  niameyZone: 'Plateau (Commune I)',
  createdAt: NOW,
};

export const CLIENT_2 = {
  uid: 'client2',
  phone: '22796001002',
  syntheticEmail: '22796001002@bukata.app',
  fullName: 'Fatouma Moussa',
  role: 'client',
  niameyZone: 'Lazaret (Commune II)',
  createdAt: NOW,
};

export const PARTNER_USER_ACTIVE_IT = {
  uid: 'partnerActiveIt',
  phone: '22796002001',
  syntheticEmail: '22796002001@bukata.app',
  fullName: 'Moussa Issa',
  role: 'partner',
  niameyZone: 'Plateau (Commune I)',
  createdAt: NOW,
};

export const PARTNER_USER_ELEC = {
  uid: 'partnerElec',
  phone: '22796002002',
  syntheticEmail: '22796002002@bukata.app',
  fullName: 'Ibrahim Garba',
  role: 'partner',
  niameyZone: 'Kouara Kano (Commune I)',
  createdAt: NOW,
};

export const PARTNER_USER_OTHER = {
  uid: 'partnerOther',
  phone: '22796002003',
  syntheticEmail: '22796002003@bukata.app',
  fullName: 'Oumarou Sani',
  role: 'partner',
  niameyZone: 'Yantala (Commune I)',
  createdAt: NOW,
};

export const PARTNER_USER_SUSPENDED = {
  uid: 'partnerSuspended',
  phone: '22796002004',
  syntheticEmail: '22796002004@bukata.app',
  fullName: 'Hassane Adamou',
  role: 'partner',
  niameyZone: 'Wadata (Commune III)',
  createdAt: NOW,
};

export const PARTNER_USER_EN_VALIDATION = {
  uid: 'partnerEnValidation',
  phone: '22796002005',
  syntheticEmail: '22796002005@bukata.app',
  fullName: 'Salifou Mahaman',
  role: 'partner',
  niameyZone: 'Dar Es Salam (Commune II)',
  createdAt: NOW,
};

export const PARTNER_ACTIVE_IT = {
  uid: 'partnerActiveIt',
  fullName: 'Moussa Issa',
  businessName: 'Sahel Tech Niamey',
  phone: '22796002001',
  verticalId: 'it_services',
  status: 'actif',
  isExclusive: false,
  indicativePriceLabel: '15 000 FCFA',
  basePriceFcfa: 15000,
  zones: ['Plateau (Commune I)'],
  bio: 'Maintenance informatique et réseaux à Niamey.',
  availabilityNote: 'Lun-Sam 08h-19h',
  warningCount: 0,
  antiBypassAcceptedAt: NOW,
  createdAt: NOW,
};

export const PARTNER_ELEC = {
  uid: 'partnerElec',
  fullName: 'Ibrahim Garba',
  businessName: 'Niger Elec Pro',
  phone: '22796002002',
  verticalId: 'electrical',
  status: 'actif',
  isExclusive: false,
  indicativePriceLabel: 'Sur devis',
  basePriceFcfa: 0,
  zones: ['Kouara Kano (Commune I)'],
  bio: 'Installations électriques et dépannage urgent.',
  availabilityNote: '7j/7 urgences',
  customCommissionRate: 15,
  warningCount: 0,
  antiBypassAcceptedAt: NOW,
  createdAt: NOW,
};

export const PARTNER_OTHER = {
  uid: 'partnerOther',
  fullName: 'Oumarou Sani',
  businessName: 'Info Express Niger',
  phone: '22796002003',
  verticalId: 'it_services',
  status: 'actif',
  isExclusive: false,
  indicativePriceLabel: '12 000 FCFA',
  basePriceFcfa: 12000,
  zones: ['Yantala (Commune I)'],
  bio: 'Support informatique rapide.',
  availabilityNote: 'Lun-Ven 08h-18h',
  warningCount: 0,
  antiBypassAcceptedAt: NOW,
  createdAt: NOW,
};

export const PARTNER_SUSPENDED = {
  uid: 'partnerSuspended',
  fullName: 'Hassane Adamou',
  businessName: 'Wadata Services',
  phone: '22796002004',
  verticalId: 'it_services',
  status: 'suspendu',
  isExclusive: false,
  indicativePriceLabel: '10 000 FCFA',
  basePriceFcfa: 10000,
  zones: ['Wadata (Commune III)'],
  bio: 'Compte actuellement suspendu.',
  availabilityNote: 'Indisponible',
  warningCount: 2,
  antiBypassAcceptedAt: NOW,
  createdAt: NOW,
};

export const PARTNER_EN_VALIDATION = {
  uid: 'partnerEnValidation',
  fullName: 'Salifou Mahaman',
  businessName: 'Dar Elec Test',
  phone: '22796002005',
  verticalId: 'it_services',
  status: 'en_validation',
  isExclusive: false,
  indicativePriceLabel: '10 000 FCFA',
  basePriceFcfa: 10000,
  zones: ['Dar Es Salam (Commune II)'],
  bio: 'Partenaire en attente de validation.',
  availabilityNote: 'Bientôt disponible',
  warningCount: 0,
  antiBypassAcceptedAt: NOW,
  createdAt: NOW,
};

export function toPartnerPublic(p: typeof PARTNER_ACTIVE_IT) {
  return {
    uid: p.uid,
    businessName: p.businessName,
    verticalId: p.verticalId,
    status: p.status,
    isExclusive: p.isExclusive,
    indicativePriceLabel: p.indicativePriceLabel,
    basePriceFcfa: p.basePriceFcfa,
    zones: [...p.zones],
    bio: p.bio,
    availabilityNote: p.availabilityNote,
    createdAt: p.createdAt,
  };
}

export const PARTNER_PUBLIC_ACTIVE_IT = toPartnerPublic(PARTNER_ACTIVE_IT);
export const PARTNER_PUBLIC_ELEC = toPartnerPublic(PARTNER_ELEC);
export const PARTNER_PUBLIC_OTHER = toPartnerPublic(PARTNER_OTHER);
export const PARTNER_PUBLIC_SUSPENDED = toPartnerPublic(PARTNER_SUSPENDED);
export const PARTNER_PUBLIC_EN_VALIDATION = toPartnerPublic(PARTNER_EN_VALIDATION);

export const COMMISSION_SETTINGS = {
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
    maxRate: 20,
    defaultRate: 15,
    settlementCycle: 'apres_intervention',
  },
  updatedAt: NOW,
  updatedByUid: 'admin1',
};

export const CATEGORY_1 = {
  id: 'cat1',
  label: 'Services numériques',
  description: 'Maintenance PC, réseaux et assistance informatique à Niamey.',
  order: 1,
  isActive: true,
  createdAt: NOW,
};

export const SERVICE_IT = {
  id: 'it_services',
  categoryId: 'cat1',
  categoryLabel: 'Services numériques',
  order: 1,
  title: 'Dépannage & Maintenance Informatique',
  shortTitle: 'Informatique',
  billingModelLabel: 'Tarif forfaitaire',
  commissionRuleLabel: '12 % par intervention',
  settlementCycle: 'hebdomadaire',
  settlementCycleLabel: 'Hebdomadaire',
  targetPartnerCapacity: '10 partenaires',
  description: 'Réparation, formatage et maintenance de postes et réseaux à Niamey.',
  examples: ['Formatage Windows', 'Installation Wi-Fi'],
};

export const ZONE_1 = {
  id: 'zone1',
  name: 'Plateau (Commune I)',
  commune: 'Commune I',
  isActive: true,
  order: 1,
  createdAt: NOW,
};

export const PARTNER_CATALOG_ITEM_1 = {
  id: 'catalog1',
  partnerId: 'partnerActiveIt',
  verticalId: 'it_services',
  title: 'Maintenance PC portable',
  description: 'Nettoyage complet et optimisation système.',
  priceFcfa: 15000,
  priceLabel: '15 000 FCFA',
  category: 'Maintenance',
  isActive: true,
  imageUrl: 'https://cdn.example.com/pc-repair.webp',
  createdAt: NOW,
};

export const PARTNER_CATALOG_ITEM_OTHER = {
  id: 'catalogOther',
  partnerId: 'partnerOther',
  verticalId: 'it_services',
  title: 'Installation antivirus',
  priceFcfa: 5000,
  isActive: true,
  createdAt: NOW,
};

export const PARTNER_CATALOG_ITEM_SUSPENDED = {
  id: 'catalogSuspended',
  partnerId: 'partnerSuspended',
  verticalId: 'it_services',
  title: 'Diagnostic réseau',
  priceFcfa: 10000,
  isActive: true,
  createdAt: NOW,
};

export const REQ_PENDING = {
  id: 'reqPending',
  clientId: 'client1',
  clientName: 'Amadou Diallo',
  clientPhone: '22796001001',
  partnerId: 'partnerActiveIt',
  partnerName: 'Moussa Issa',
  partnerBusinessName: 'Sahel Tech Niamey',
  partnerPhone: 'non_renseigne',
  verticalId: 'it_services',
  description: 'Dépannage ordinateur portable qui ne démarre plus.',
  urgency: 'urgente',
  niameyZone: 'Plateau (Commune I)',
  status: 'en_attente',
  declaredAmount: null,
  commissionRate: null,
  commissionAmount: null,
  commissionPaid: false,
  hasReview: false,
  createdAt: NOW,
  updatedAt: NOW,
};

export const REQ_ACCEPTED = {
  ...REQ_PENDING,
  id: 'reqAccepted',
  partnerPhone: '22796002001',
  status: 'acceptee',
  acceptedAt: NOW,
};

export const REQ_IN_PROGRESS_IT = {
  ...REQ_ACCEPTED,
  id: 'reqInProgressIt',
  status: 'en_cours',
  startedAt: NOW,
};

export const REQ_IN_PROGRESS_ELEC = {
  ...REQ_IN_PROGRESS_IT,
  id: 'reqInProgressElec',
  partnerId: 'partnerElec',
  partnerName: 'Ibrahim Garba',
  partnerBusinessName: 'Niger Elec Pro',
  partnerPhone: '22796002002',
  verticalId: 'electrical',
};

export const REQ_IN_PROGRESS_SUSPENDED = {
  ...REQ_IN_PROGRESS_IT,
  id: 'reqInProgressSuspended',
  partnerId: 'partnerSuspended',
  partnerName: 'Hassane Adamou',
  partnerBusinessName: 'Wadata Services',
  partnerPhone: '22796002004',
};

export const REQ_IN_PROGRESS_EN_VALIDATION = {
  ...REQ_IN_PROGRESS_IT,
  id: 'reqInProgressEnValidation',
  partnerId: 'partnerEnValidation',
  partnerName: 'Salifou Mahaman',
  partnerBusinessName: 'Dar Elec Test',
  partnerPhone: '22796002005',
};

export const REQ_DONE = {
  ...REQ_IN_PROGRESS_IT,
  id: 'reqDone',
  status: 'terminee',
  declaredAmount: 25000,
  commissionRate: 12,
  commissionAmount: 3000,
  commissionPaid: false,
  completedAt: NOW,
};

export const REQ_CANCELLED = {
  ...REQ_PENDING,
  id: 'reqCancelled',
  status: 'annulee',
};

export const REVIEW_1 = {
  id: 'reqDone',
  requestId: 'reqDone',
  clientId: 'client1',
  clientName: 'Amadou D.',
  partnerId: 'partnerActiveIt',
  verticalId: 'it_services',
  rating: 5,
  comment: 'Très bon service, rapide et professionnel.',
  createdAt: NOW,
};

export const DISPUTE_1 = {
  id: 'disp1',
  requestId: 'reqInProgressIt',
  clientId: 'client1',
  clientName: 'Amadou Diallo',
  partnerId: 'partnerActiveIt',
  partnerName: 'Sahel Tech Niamey',
  openedByUid: 'client1',
  openedByRole: 'client',
  reason: 'Retard important sur le rendez-vous prévu.',
  status: 'ouvert',
  createdAt: NOW,
};

export const NOTIF_1 = {
  id: 'notif1',
  recipientId: 'partnerActiveIt',
  senderId: 'client1',
  requestId: 'reqPending',
  title: 'Nouvelle demande',
  message: 'Une nouvelle demande vous a été assignée.',
  read: false,
  createdAt: NOW,
};

export const AUDIT_LOG_1 = {
  id: 'audit1',
  action: 'PARTNER_VALIDATED',
  actorUid: 'admin1',
  actorName: 'Admin Plateforme',
  targetCollection: 'partners',
  targetId: 'partnerActiveIt',
  details: 'Validation initiale du partenaire.',
  createdAt: NOW,
};

export const FCM_TOKEN_CLIENT_1 = {
  id: 'fcmClient1',
  userId: 'client1',
  role: 'client',
  token: 'valid-fcm-device-token-123456',
  platform: 'web',
  enabled: true,
  createdAt: NOW,
  updatedAt: NOW,
};

export const LOG_1 = {
  id: 'log1',
  action: 'REQUEST_CREATED',
  actorUid: 'client1',
  actorName: 'Amadou Diallo',
  actorRole: 'client',
  targetCollection: 'requests',
  targetId: 'reqPending',
  details: 'Création de la demande de service.',
  createdAt: NOW,
};

export const PASSWORD_RESET_1 = {
  id: 'reset1',
  identifierHash: 'a'.repeat(64),
  uid: 'client1',
  createdAt: NOW,
};
