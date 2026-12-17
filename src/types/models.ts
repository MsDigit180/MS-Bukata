export type UserRole = 'client' | 'partner' | 'admin';

export type VerticalId = 'it_services' | 'tutoring' | 'electrical' | (string & {});

export type ServiceCategoryId =
  | 'tech_digital'
  | 'home_building'
  | 'education_training'
  | 'home_daily'
  | 'auto_logistics'
  | 'events_wellness'
  | (string & {});

export interface ServiceCategoryMeta {
  id: ServiceCategoryId;
  label: string;
  description: string;
}

export interface ServiceCategory {
  id: ServiceCategoryId;
  label: string;
  description: string;
  order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type PartnerStatus = 'en_validation' | 'actif' | 'suspendu';

export type RequestStatus =
  | 'en_attente'
  | 'acceptee'
  | 'refusee'
  | 'en_cours'
  | 'terminee'
  | 'annulee';

export type UrgencyLevel = 'normale' | 'urgente' | 'critique';

export type SettlementCycle = 'hebdomadaire' | 'mensuel' | 'apres_intervention';

export type DisputeStatus = 'ouvert' | 'en_examen' | 'resolu_client' | 'resolu_partenaire';

export const NIAMEY_ZONES = [
  'Plateau (Commune I)',
  'Kouara Kano (Commune I)',
  'Yantala Haut & Bas (Commune I)',
  'Bobiel / Francophonie (Commune I)',
  'Dar Es Salam (Commune II)',
  'Boukoki (Commune II)',
  'Lazaret (Commune II)',
  'Koira Tegui (Commune III)',
  'Banifandou (Commune III)',
  'Cité Fayçal / Talladjé (Commune IV)',
  'Gamkalley / Saga (Commune IV)',
  'Harobanda / Rive Droite (Commune V)',
] as const;

export type NiameyZone = (typeof NIAMEY_ZONES)[number];

export interface UserProfile {
  uid: string;
  phone: string;
  syntheticEmail: string;
  recoveryEmail?: string;
  fullName: string;
  role: UserRole;
  niameyZone?: string;
  gpsLocation?: { lat: number; lng: number };
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  fullName: string;
  role: 'admin';
  createdAt: string;
}

export interface NiameyZoneDoc {
  id: string;
  name: string;
  commune: string;
  isActive: boolean;
  order: number;
  createdAt: string;
}

export interface PlatformSettingsDoc {
  platformName: string;
  city: string;
  supportPhone: string;
  slaHours: number;
  updatedAt: string;
  updatedByUid: string;
}

export interface AuditLog {
  id: string;
  action: string;
  actorUid: string;
  actorName: string;
  targetCollection: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface FirestoreLog {
  id: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | 'partner' | 'client' | 'system';
  targetCollection: string;
  targetId: string;
  details: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface PartnerProfile {
  uid: string;
  fullName: string;
  businessName: string;
  phone: string;
  verticalId: VerticalId;
  status: PartnerStatus;
  isExclusive: boolean;
  indicativePriceLabel: string;
  basePriceFcfa: number;
  zones: string[];
  bio: string;
  availabilityNote: string;
  customCommissionRate?: number;
  warningCount: number;
  antiBypassAcceptedAt: string;
  createdAt: string;
}

export interface PartnerPublicProfile {
  uid: string;
  businessName: string;
  verticalId: VerticalId;
  status: PartnerStatus;
  isExclusive: boolean;
  indicativePriceLabel: string;
  basePriceFcfa: number;
  zones: string[];
  bio: string;
  availabilityNote: string;
  createdAt: string;
}

export interface PartnerPublicSyncIssue {
  uid: string;
  businessName: string;
  reason: string;
}

export interface PartnerPublicSyncReport {
  totalPartnersRead: number;
  createdCount: number;
  updatedCount: number;
  ignoredCount: number;
  errorCount: number;
  partnersCount: number;
  partnerPublicCount: number;
  countsMatch: boolean;
  invalidProfiles: PartnerPublicSyncIssue[];
  errors: PartnerPublicSyncIssue[];
}

export interface MaskRequestsPartnerPhoneReport {
  scannedCount: number;
  eligibleCount: number;
  updatedCount: number;
  ignoredCount: number;
  errorCount: number;
  errors: Array<{ id: string; reason: string }>;
}

export interface ServiceVertical {
  id: VerticalId;
  categoryId: ServiceCategoryId;
  categoryLabel: string;
  order?: number;
  title: string;
  shortTitle: string;
  billingModelLabel: string;
  commissionRuleLabel: string;
  settlementCycle: SettlementCycle;
  settlementCycleLabel: string;
  targetPartnerCapacity: string;
  description: string;
  examples: string[];
}

export type Service = ServiceVertical;

export interface CommissionSettings {
  it_services: {
    defaultRate: number;
    settlementCycle: SettlementCycle;
  };
  tutoring: {
    defaultRate: number;
    settlementCycle: SettlementCycle;
  };
  electrical: {
    minRate: number;
    maxRate: number;
    defaultRate: number;
    settlementCycle: SettlementCycle;
  };
  updatedAt: string;
  updatedByUid: string;
}

export interface ServiceRequest {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  partnerId: string;
  partnerName: string;
  partnerBusinessName: string;
  partnerPhone: string;
  verticalId: VerticalId;
  description: string;
  urgency: UrgencyLevel;
  niameyZone: string;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  acceptedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  declaredAmount: number | null;
  commissionRate: number | null;
  commissionAmount: number | null;
  commissionPaid: boolean;
  commissionPaidAt?: string | null;
  hasReview: boolean;
}

export interface Review {
  id: string;
  requestId: string;
  clientId: string;
  clientName: string;
  partnerId: string;
  verticalId: VerticalId;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Dispute {
  id: string;
  requestId: string;
  clientId: string;
  clientName: string;
  partnerId: string;
  partnerName: string;
  openedByUid: string;
  openedByRole: 'client' | 'partner';
  reason: string;
  status: DisputeStatus;
  adminResolutionNote?: string;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  senderId: string;
  requestId?: string;
  title: string;
  message: string;
  whatsappPhone?: string;
  whatsappPreFilledText?: string;
  read: boolean;
  createdAt: string;
}

export interface PartnerAggregatedStats {
  averageRating: number | null;
  reviewCount: number;
  completedCount: number;
  unpaidCommissionTotal: number;
  paidCommissionTotal: number;
  overdue48hRequestsCount: number;
}

export interface FirestoreCollectionStatus {
  name: string;
  label: string;
  description: string;
  category: 'config' | 'business' | 'security';
  docCount: number;
  exists: boolean;
}

export interface FcmTokenRecord {
  id: string;
  userId: string;
  role: UserRole;
  token: string;
  platform: 'web';
  userAgent?: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerCatalogItem {
  id: string;
  partnerId: string;
  verticalId: VerticalId;
  title: string;
  description?: string;
  priceFcfa: number;
  priceLabel?: string;
  category?: string;
  isActive: boolean;
  imageUrl?: string;
  createdAt: string;
  updatedAt?: string;
}


