import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  inMemoryPersistence,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  setPersistence,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_COMMISSION_SETTINGS,
  DEFAULT_NIAMEY_ZONES,
  DEFAULT_SERVICE_CATEGORIES,
  DEFAULT_SERVICES,
  FIRESTORE_COLLECTIONS_CATALOG,
  SERVICE_CATEGORIES,
} from '../data/seedData';
import {
  AdminRecord,
  AppNotification,
  AuditLog,
  FirestoreLog,
  CommissionSettings,
  Dispute,
  DisputeStatus,
  FirestoreCollectionStatus,
  MaskRequestsPartnerPhoneReport,
  NiameyZoneDoc,
  PartnerAggregatedStats,
  PartnerCatalogItem,
  PartnerProfile,
  PartnerPublicProfile,
  PartnerPublicSyncIssue,
  PartnerPublicSyncReport,
  PartnerStatus,
  RequestStatus,
  Review,
  ServiceCategory,
  ServiceRequest,
  ServiceVertical,
  UrgencyLevel,
  UserProfile,
  VerticalId,
} from '../types/models';
import {
  LEGACY_PLACEHOLDER_PHONES,
  OperationType,
  UNSET_PHONE_PLACEHOLDER,
  auth,
  db,
  handleFirestoreError,
  isRealNigerPhone,
  normalizeNigerPhone,
  phoneToSyntheticEmail,
  secondaryPartnerAuth,
} from './firebaseClient';
import { sendTransactionalEmail } from './emailActions';
import {
  getAdminToPartnerNewRequestAlertText,
  getAdminToPartnerNewRequestAlertWhatsAppUrl,
  getConfiguredAdminWhatsApp,
} from '../utils/whatsapp';

function stripUndefined<T extends object>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      clean[key] = val;
    }
  }
  return clean as T;
}

function normalizePartnerDoc(docId: string, raw: Record<string, unknown>): PartnerProfile {
  const base = raw as unknown as PartnerProfile;
  return {
    ...base,
    uid: typeof raw.uid === 'string' && raw.uid.trim().length > 0 ? raw.uid : docId,
    zones: Array.isArray(raw.zones) ? (raw.zones as string[]) : [],
  };
}

const PARTNER_PUBLIC_KEYS = [
  'uid',
  'businessName',
  'verticalId',
  'status',
  'isExclusive',
  'indicativePriceLabel',
  'basePriceFcfa',
  'zones',
  'bio',
  'availabilityNote',
  'createdAt',
] as const;

export function toPartnerPublicPayload(partner: PartnerProfile): PartnerPublicProfile {
  return {
    uid: partner.uid,
    businessName: partner.businessName,
    verticalId: partner.verticalId,
    status: partner.status,
    isExclusive: Boolean(partner.isExclusive),
    indicativePriceLabel: partner.indicativePriceLabel,
    basePriceFcfa: Number.isFinite(partner.basePriceFcfa) ? partner.basePriceFcfa : 0,
    zones: Array.isArray(partner.zones) ? [...partner.zones] : [],
    bio: partner.bio ?? '',
    availabilityNote: partner.availabilityNote ?? '',
    createdAt: partner.createdAt,
  };
}

function normalizePartnerPublicDoc(
  docId: string,
  raw: Record<string, unknown>
): PartnerPublicProfile {
  return {
    uid: typeof raw.uid === 'string' && raw.uid.trim().length > 0 ? raw.uid : docId,
    businessName:
      typeof raw.businessName === 'string' ? raw.businessName : 'Prestataire MS-Bukata',
    verticalId: typeof raw.verticalId === 'string' ? (raw.verticalId as VerticalId) : 'it_services',
    status:
      raw.status === 'actif' || raw.status === 'suspendu' || raw.status === 'en_validation'
        ? raw.status
        : 'en_validation',
    isExclusive: Boolean(raw.isExclusive),
    indicativePriceLabel:
      typeof raw.indicativePriceLabel === 'string' ? raw.indicativePriceLabel : 'Sur devis',
    basePriceFcfa:
      typeof raw.basePriceFcfa === 'number' && Number.isFinite(raw.basePriceFcfa)
        ? raw.basePriceFcfa
        : 0,
    zones: Array.isArray(raw.zones)
      ? raw.zones.filter((z): z is string => typeof z === 'string')
      : [],
    bio: typeof raw.bio === 'string' ? raw.bio : '',
    availabilityNote: typeof raw.availabilityNote === 'string' ? raw.availabilityNote : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

function upsertPartnerPublicInCache(publicDoc: PartnerPublicProfile): void {
  memoryState.partnerPublic = [
    publicDoc,
    ...memoryState.partnerPublic.filter((p) => p.uid !== publicDoc.uid),
  ];
}

function upsertPartnerPrivateInCache(partnerDoc: PartnerProfile): void {
  const idx = memoryState.partners.findIndex((p) => p.uid === partnerDoc.uid);
  if (idx >= 0) {
    memoryState.partners[idx] = partnerDoc;
  } else {
    memoryState.partners = [partnerDoc, ...memoryState.partners];
  }
}

function validatePartnerPublicRawForSync(
  docId: string,
  raw: Record<string, unknown>
): { valid: true; payload: PartnerPublicProfile } | { valid: false; reason: string } {
  const uid = raw.uid;
  if (typeof uid !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    return { valid: false, reason: 'Champ uid invalide ou absent (1-128 caractères alphanumériques).' };
  }
  if (uid !== docId) {
    return { valid: false, reason: `uid ("${uid}") différent de l’ID du document ("${docId}").` };
  }

  const businessName = raw.businessName;
  if (typeof businessName !== 'string' || businessName.length < 1 || businessName.length > 120) {
    return { valid: false, reason: 'businessName manquant ou hors limites (1-120 caractères).' };
  }

  const verticalId = raw.verticalId;
  if (typeof verticalId !== 'string' || verticalId.length < 1 || verticalId.length > 64) {
    return { valid: false, reason: 'verticalId manquant ou hors limites (1-64 caractères).' };
  }

  const status = raw.status;
  if (status !== 'en_validation' && status !== 'actif' && status !== 'suspendu') {
    return { valid: false, reason: `status invalide ("${String(status)}").` };
  }

  const isExclusive = raw.isExclusive;
  if (typeof isExclusive !== 'boolean') {
    return { valid: false, reason: 'isExclusive doit être un booléen.' };
  }

  const indicativePriceLabel = raw.indicativePriceLabel;
  if (typeof indicativePriceLabel !== 'string' || indicativePriceLabel.length > 120) {
    return { valid: false, reason: 'indicativePriceLabel invalide ou > 120 caractères.' };
  }

  const basePriceFcfa = raw.basePriceFcfa;
  if (typeof basePriceFcfa !== 'number' || !Number.isFinite(basePriceFcfa) || basePriceFcfa < 0) {
    return { valid: false, reason: 'basePriceFcfa doit être un nombre >= 0.' };
  }

  const zones = raw.zones;
  if (
    !Array.isArray(zones) ||
    zones.length < 1 ||
    zones.length > 20 ||
    zones.some((z) => typeof z !== 'string' || z.trim().length === 0)
  ) {
    return { valid: false, reason: 'zones doit être une liste non vide (1-20 chaînes non vides).' };
  }

  const bio = raw.bio;
  if (typeof bio !== 'string' || bio.length > 600) {
    return { valid: false, reason: 'bio invalide ou > 600 caractères.' };
  }

  const availabilityNote = raw.availabilityNote;
  if (typeof availabilityNote !== 'string' || availabilityNote.length > 200) {
    return { valid: false, reason: 'availabilityNote invalide ou > 200 caractères.' };
  }

  const createdAt = raw.createdAt;
  if (typeof createdAt !== 'string' || createdAt.length > 64) {
    return { valid: false, reason: 'createdAt invalide ou > 64 caractères.' };
  }

  return {
    valid: true,
    payload: {
      uid,
      businessName,
      verticalId: verticalId as VerticalId,
      status,
      isExclusive,
      indicativePriceLabel,
      basePriceFcfa,
      zones: [...zones],
      bio,
      availabilityNote,
      createdAt,
    },
  };
}

function isSamePartnerPublicDoc(
  existing: Record<string, unknown>,
  target: PartnerPublicProfile
): boolean {
  const keys = Object.keys(existing);
  if (keys.length !== PARTNER_PUBLIC_KEYS.length) return false;
  if (!PARTNER_PUBLIC_KEYS.every((k) => k in existing)) return false;

  if (
    existing.uid !== target.uid ||
    existing.businessName !== target.businessName ||
    existing.verticalId !== target.verticalId ||
    existing.status !== target.status ||
    existing.isExclusive !== target.isExclusive ||
    existing.indicativePriceLabel !== target.indicativePriceLabel ||
    existing.basePriceFcfa !== target.basePriceFcfa ||
    existing.bio !== target.bio ||
    existing.availabilityNote !== target.availabilityNote ||
    existing.createdAt !== target.createdAt
  ) {
    return false;
  }

  if (!Array.isArray(existing.zones) || existing.zones.length !== target.zones.length) {
    return false;
  }
  return existing.zones.every((z, i) => z === target.zones[i]);
}

function slugifyCategoryId(label: string): string {
  const slug = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return slug || 'autres';
}

function normalizeServiceDoc(docId: string, raw: Record<string, unknown>): ServiceVertical {
  const base = raw as unknown as ServiceVertical;
  const defaultMatch = DEFAULT_SERVICES.find((s) => s.id === (base.id || docId));
  const rawCategoryId =
    typeof raw.categoryId === 'string' && raw.categoryId.trim().length > 0
      ? raw.categoryId.trim()
      : defaultMatch?.categoryId;
  const rawCategoryLabel =
    typeof raw.categoryLabel === 'string' && raw.categoryLabel.trim().length > 0
      ? raw.categoryLabel.trim()
      : defaultMatch?.categoryLabel ||
        SERVICE_CATEGORIES.find((c) => c.id === rawCategoryId)?.label;

  return {
    ...base,
    id: (typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id : docId) as VerticalId,
    categoryId: rawCategoryId || 'autres',
    categoryLabel: rawCategoryLabel || 'Autres prestations',
    examples: Array.isArray(raw.examples) ? (raw.examples as string[]) : [],
  };
}

// Cache mémoire local alimenté exclusivement par les lectures Firestore
interface MemoryCache {
  serviceCategories: ServiceCategory[];
  services: ServiceVertical[];
  zones: NiameyZoneDoc[];
  partners: PartnerProfile[];
  partnerPublic: PartnerPublicProfile[];
  requests: ServiceRequest[];
  reviews: Review[];
  disputes: Dispute[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  logs: FirestoreLog[];
  admins: AdminRecord[];
  commissionSettings: CommissionSettings;
  users: UserProfile[];
}

const memoryState: MemoryCache = {
  serviceCategories: [],
  services: [],
  zones: [],
  partners: [],
  partnerPublic: [],
  requests: [],
  reviews: [],
  disputes: [],
  notifications: [],
  auditLogs: [],
  logs: [],
  admins: [],
  commissionSettings: { ...DEFAULT_COMMISSION_SETTINGS },
  users: [],
};

function notifyLocalListeners() {
  window.dispatchEvent(new CustomEvent('bukata-db-updated'));
}

// =============================================================================
// AUDIT & TRACEABILITY LOGS (collection 'logs' & 'auditLogs')
// =============================================================================

export function getLogs(): FirestoreLog[] {
  return [...memoryState.logs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Enregistre une entrée de traçabilité immuable dans Firestore collection 'logs'
 * pour toutes les actions critiques (utilisateurs, statuts de demande, commissions).
 */
export async function createLogEntry(params: {
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: 'admin' | 'partner' | 'client' | 'system';
  targetCollection: string;
  targetId: string;
  details: string;
  metadata?: Record<string, unknown>;
}): Promise<FirestoreLog | null> {
  const now = new Date().toISOString();
  const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const actorUid = params.actorUid || auth.currentUser?.uid || 'system';

  const entry: FirestoreLog = stripUndefined<FirestoreLog>({
    id: logId,
    action: params.action.slice(0, 120),
    actorUid: actorUid.slice(0, 128),
    actorName: (params.actorName || 'Utilisateur').slice(0, 100),
    actorRole: params.actorRole,
    targetCollection: params.targetCollection.slice(0, 64),
    targetId: params.targetId.slice(0, 128),
    details: params.details.slice(0, 500),
    ...(params.metadata ? { metadata: params.metadata } : {}),
    createdAt: now,
  });

  try {
    if (auth.currentUser) {
      await setDoc(doc(db, 'logs', logId), entry);
    }
    memoryState.logs.unshift(entry);
    notifyLocalListeners();
    return entry;
  } catch (err) {
    console.warn('Écriture collection logs Firestore ignorée :', err);
    memoryState.logs.unshift(entry);
    notifyLocalListeners();
    return entry;
  }
}

export function subscribeLogs(callback: (logs: FirestoreLog[]) => void): () => void {
  if (!auth.currentUser) {
    callback(getLogs());
    return () => {};
  }
  return onSnapshot(
    collection(db, 'logs'),
    (snap) => {
      memoryState.logs = snap.docs
        .map((d) => d.data() as FirestoreLog)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(memoryState.logs);
    },
    (err) => {
      console.warn('Abonnement Firestore /logs :', err);
      callback(getLogs());
    }
  );
}

export function getAuditLogs(): AuditLog[] {
  return [...memoryState.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function recordAuditLog(params: {
  actor: UserProfile;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
}): Promise<AuditLog | null> {
  if (params.actor.role !== 'admin' || !auth.currentUser) return null;

  const now = new Date().toISOString();
  const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const entry: AuditLog = {
    id: logId,
    action: params.action.slice(0, 120),
    actorUid: auth.currentUser.uid,
    actorName: (params.actor.fullName || 'Administrateur').slice(0, 100),
    targetCollection: params.targetCollection.slice(0, 64),
    targetId: params.targetId.slice(0, 128),
    details: params.details.slice(0, 500),
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'auditLogs', logId), entry);
    memoryState.auditLogs.unshift(entry);
    notifyLocalListeners();
    return entry;
  } catch (err) {
    console.warn('Écriture auditLog ignorée :', err);
    return null;
  }
}

export function subscribeAuditLogs(callback: (logs: AuditLog[]) => void): () => void {
  if (!auth.currentUser) {
    callback([]);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'auditLogs'),
    (snap) => {
      memoryState.auditLogs = snap.docs
        .map((d) => d.data() as AuditLog)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(memoryState.auditLogs);
    },
    (err) => {
      console.warn('Abonnement Firestore /auditLogs :', err);
      callback(getAuditLogs());
    }
  );
}

// =============================================================================
// INITIALISATION & INSPECTION DES COLLECTIONS FIRESTORE
// =============================================================================

/**
 * Crée / vérifie toutes les collections de base dans Firestore
 * (admins, users, settings, services, zones, notifications, auditLogs).
 * Requiert une session Administrateur authentifiée.
 */
export async function initializeAllBaseCollections(adminUser: UserProfile): Promise<{
  createdDocs: number;
  statuses: FirestoreCollectionStatus[];
}> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : connectez-vous en tant qu’administrateur.');
  }

  const now = new Date().toISOString();
  const authUid = auth.currentUser.uid;
  let createdDocs = 0;

  try {
    // 1. admins/{uid}
    const adminRef = doc(db, 'admins', authUid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      const adminDoc: AdminRecord = {
        uid: authUid,
        email: auth.currentUser.email || adminUser.syntheticEmail,
        fullName: adminUser.fullName || 'Administrateur MS-Bukata',
        role: 'admin',
        createdAt: now,
      };
      await setDoc(adminRef, adminDoc);
      createdDocs += 1;
    }

    // 2. users/{uid}
    const userRef = doc(db, 'users', authUid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      const cleanProfile = stripUndefined<UserProfile>({
        uid: authUid,
        phone:
          (adminUser.phone && adminUser.phone.length >= 8 ? adminUser.phone : getConfiguredAdminWhatsApp()) ||
          UNSET_PHONE_PLACEHOLDER,
        syntheticEmail: adminUser.syntheticEmail || auth.currentUser.email || `${authUid}@bukata.app`,
        recoveryEmail: adminUser.recoveryEmail || auth.currentUser.email || undefined,
        fullName: adminUser.fullName || 'Administrateur MS-Bukata',
        role: 'admin',
        niameyZone: adminUser.niameyZone || 'Plateau (Commune I)',
        createdAt: now,
      });
      await setDoc(userRef, cleanProfile);
      createdDocs += 1;
    }

    // 3. settings/commissions (1 seul document, ID = commissions)
    const commissionsRef = doc(db, 'settings', 'commissions');
    const commissionsSnap = await getDoc(commissionsRef);
    if (!commissionsSnap.exists()) {
      await setDoc(commissionsRef, {
        ...DEFAULT_COMMISSION_SETTINGS,
        updatedAt: now,
        updatedByUid: authUid,
      });
      createdDocs += 1;
    }

    // 4. serviceCategories/{categoryId} (catégories officielles de classement)
    const existingCategoriesSnap = await getDocs(collection(db, 'serviceCategories'));
    const existingCategoryIds = new Set(existingCategoriesSnap.docs.map((d) => d.id));
    for (const cat of DEFAULT_SERVICE_CATEGORIES) {
      if (!existingCategoryIds.has(cat.id)) {
        await setDoc(doc(db, 'serviceCategories', cat.id), { ...cat, createdAt: now });
        createdDocs += 1;
        existingCategoryIds.add(cat.id);
      }
    }

    // 5. services/{serviceId} (catalogue complet des prestations classées par catégorie)
    const existingServicesSnap = await getDocs(collection(db, 'services'));
    const existingServiceDocs = new Map<string, Record<string, unknown>>(
      existingServicesSnap.docs.map((d) => [d.id, d.data() as Record<string, unknown>])
    );
    for (const s of DEFAULT_SERVICES) {
      const existingData = existingServiceDocs.get(s.id);
      if (!existingData) {
        await setDoc(doc(db, 'services', s.id), s);
        createdDocs += 1;
      } else if (!existingData.categoryId || !existingData.categoryLabel) {
        await updateDoc(doc(db, 'services', s.id), {
          categoryId: s.categoryId,
          categoryLabel: s.categoryLabel,
        });
        createdDocs += 1;
      }
    }

    // 5. zones/{zoneId}
    const existingZonesSnap = await getDocs(collection(db, 'zones'));
    const existingZoneIds = new Set(existingZonesSnap.docs.map((d) => d.id));
    for (const z of DEFAULT_NIAMEY_ZONES) {
      if (!existingZoneIds.has(z.id)) {
        await setDoc(doc(db, 'zones', z.id), { ...z, createdAt: now });
        createdDocs += 1;
      }
    }

    // 6. notifications/{notifId}
    const adminNotifsSnap = await getDocs(
      query(collection(db, 'notifications'), where('recipientId', '==', authUid))
    );
    if (adminNotifsSnap.empty) {
      const notifId = `notif-init-${Date.now()}`;
      const welcomeNotif: AppNotification = {
        id: notifId,
        recipientId: authUid,
        senderId: authUid,
        title: 'Collections Firebase initialisées',
        message: 'La base Cloud Firestore MS-Bukata est prête (services, zones, paramètres et audit).',
        read: false,
        createdAt: now,
      };
      await setDoc(doc(db, 'notifications', notifId), welcomeNotif);
      createdDocs += 1;
    }

    // 7. auditLogs/{logId}
    await recordAuditLog({
      actor: adminUser,
      action: 'INIT_FIRESTORE_COLLECTIONS',
      targetCollection: 'all',
      targetId: 'base_schema',
      details: `Initialisation et vérification des collections Firestore (${createdDocs} document(s) créé(s)).`,
    });
    if (createdDocs > 0) createdDocs += 1;

    await refreshAllMemoryCacheFromFirestore(adminUser);
    const statuses = await inspectFirestoreCollectionsStatus();
    return { createdDocs, statuses };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'firestore/collections_init');
  }
}

/**
 * Crée à la demande (action explicite de l'admin) les documents initiaux conformes au schéma
 * dans partners, requests et reviews afin de matérialiser toutes les collections dans Firestore.
 */
export async function createStarterCollectionRecords(
  adminUser: UserProfile,
  options?: { skipBaseInit?: boolean }
): Promise<{
  createdDocs: number;
  statuses: FirestoreCollectionStatus[];
}> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : connectez-vous en tant qu’administrateur.');
  }

  if (!options?.skipBaseInit) {
    await initializeAllBaseCollections(adminUser);
  }

  const now = new Date().toISOString();
  const authUid = auth.currentUser.uid;
  const safeClientName = (adminUser.fullName || 'Client Référence Niamey').trim().slice(0, 100) || 'Client Référence Niamey';
  const safeClientPhone =
    adminUser.phone && adminUser.phone.length >= 8 && adminUser.phone.length <= 20
      ? adminUser.phone
      : getConfiguredAdminWhatsApp() || UNSET_PHONE_PLACEHOLDER;
  let createdDocs = 0;

  try {
    // 1. partners + partnerPublic (créer le partenaire de référence conforme si absent)
    const partnerId = 'partner-it-niamey-001';
    const partnerRef = doc(db, 'partners', partnerId);
    const partnerPublicRef = doc(db, 'partnerPublic', partnerId);
    const [partnerSnap, partnerPublicSnap] = await Promise.all([
      getDocFromServer(partnerRef).catch(() => getDoc(partnerRef)),
      getDocFromServer(partnerPublicRef).catch(() => getDoc(partnerPublicRef)),
    ]);
    const starterPartner: PartnerProfile = partnerSnap.exists()
      ? normalizePartnerDoc(partnerSnap.id, partnerSnap.data() as Record<string, unknown>)
      : {
          uid: partnerId,
          fullName: 'Amadou Soumana',
          businessName: 'Sahel Tech Solutions Niamey',
          phone: '22796001122',
          verticalId: 'it_services',
          status: 'actif',
          isExclusive: true,
          indicativePriceLabel: '15 000 – 35 000 FCFA / intervention',
          basePriceFcfa: 15000,
          zones: ['Plateau (Commune I)', 'Kouara Kano (Commune I)'],
          bio: 'Maintenance informatique, réseaux PME et dépannage matériel à Niamey.',
          availabilityNote: 'Disponible Lun-Sam 08h-19h',
          customCommissionRate: 12,
          warningCount: 0,
          antiBypassAcceptedAt: now,
          createdAt: now,
        };
    if (!partnerSnap.exists() || !partnerPublicSnap.exists()) {
      const batch = writeBatch(db);
      if (!partnerSnap.exists()) {
        batch.set(partnerRef, starterPartner);
        createdDocs += 1;
      }
      if (!partnerPublicSnap.exists()) {
        batch.set(partnerPublicRef, toPartnerPublicPayload(starterPartner));
        createdDocs += 1;
      }
      await batch.commit();
      upsertPartnerPrivateInCache(starterPartner);
      upsertPartnerPublicInCache(toPartnerPublicPayload(starterPartner));
    }

    // 2. requests (1 demande clôturée conforme au schéma pour permettre la création de l'avis associé)
    const requestId = 'req-init-001';
    const reqRef = doc(db, 'requests', requestId);
    const reqSnap = await getDocFromServer(reqRef).catch(() => getDoc(reqRef));
    if (!reqSnap.exists()) {
      const starterRequest: ServiceRequest = {
        id: requestId,
        clientId: authUid,
        clientName: safeClientName,
        clientPhone: safeClientPhone,
        partnerId,
        partnerName: 'Amadou Soumana',
        partnerBusinessName: 'Sahel Tech Solutions Niamey',
        partnerPhone: '22796001122',
        verticalId: 'it_services',
        description: 'Diagnostic et maintenance poste informatique bureau Plateau.',
        urgency: 'normale',
        niameyZone: 'Plateau (Commune I)',
        status: 'terminee',
        createdAt: now,
        updatedAt: now,
        acceptedAt: now,
        startedAt: now,
        completedAt: now,
        declaredAmount: 20000,
        commissionRate: 12,
        commissionAmount: 2400,
        commissionPaid: true,
        commissionPaidAt: now,
        hasReview: true,
      };
      await setDoc(reqRef, starterRequest);
      createdDocs += 1;
    }

    // 3. reviews (ID = requestId)
    const revRef = doc(db, 'reviews', requestId);
    const revSnap = await getDocFromServer(revRef).catch(() => getDoc(revRef));
    if (!revSnap.exists()) {
      const starterReview: Review = {
        id: requestId,
        requestId,
        clientId: authUid,
        clientName: safeClientName,
        partnerId,
        verticalId: 'it_services',
        rating: 5,
        comment: 'Intervention rapide et conforme aux standards MS-Bukata.',
        createdAt: now,
      };
      await setDoc(revRef, starterReview);
      createdDocs += 1;
    }

    if (createdDocs > 0) {
      await recordAuditLog({
        actor: adminUser,
        action: 'INIT_STARTER_BUSINESS_COLLECTIONS',
        targetCollection: 'partners_requests_reviews',
        targetId: requestId,
        details: `Création des documents de référence dans partners, requests et reviews (${createdDocs} doc(s)).`,
      });
    }

    await refreshAllMemoryCacheFromFirestore(adminUser);
    const statuses = await inspectFirestoreCollectionsStatus();
    return { createdDocs, statuses };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'firestore/starter_collections');
  }
}

/**
 * Inspecte l'état réel de toutes les collections dans Firestore (lecture serveur en direct).
 */
export async function inspectFirestoreCollectionsStatus(): Promise<FirestoreCollectionStatus[]> {
  const results: FirestoreCollectionStatus[] = [];

  for (const col of FIRESTORE_COLLECTIONS_CATALOG) {
    let docCount = 0;
    try {
      const snap = await getDocsFromServer(collection(db, col.name));
      docCount = snap.size;
    } catch {
      try {
        const snap = await getDocs(collection(db, col.name));
        docCount = snap.size;
      } catch {
        docCount = 0;
      }
    }
    results.push({
      name: col.name,
      label: col.label,
      description: col.description,
      category: col.category,
      docCount,
      exists: docCount > 0,
    });
  }

  return results;
}

let lastInitError: string | null = null;
export function getLastInitError(): string | null {
  return lastInitError;
}

let activeInitPromise: Promise<void> | null = null;
let activeInitIsAdmin = false;

export async function initFirestoreConfiguration(
  authenticatedUser?: UserProfile | null
): Promise<void> {
  const isAdminUser = authenticatedUser?.role === 'admin' && Boolean(auth.currentUser);

  if (activeInitPromise) {
    if (!isAdminUser || activeInitIsAdmin) {
      return activeInitPromise;
    }
    await activeInitPromise.catch(() => {});
  }

  activeInitIsAdmin = isAdminUser;
  activeInitPromise = (async () => {
    lastInitError = null;
    try {
      if (isAdminUser && authenticatedUser && auth.currentUser) {
        const authUid = auth.currentUser.uid;
        const now = new Date().toISOString();
        try {
          const [commissionsSnap, adminSnap, userSnap, zonesSnap] = await Promise.all([
            getDocFromServer(doc(db, 'settings', 'commissions')).catch(() =>
              getDoc(doc(db, 'settings', 'commissions'))
            ),
            getDocFromServer(doc(db, 'admins', authUid)).catch(() =>
              getDoc(doc(db, 'admins', authUid))
            ),
            getDocFromServer(doc(db, 'users', authUid)).catch(() =>
              getDoc(doc(db, 'users', authUid))
            ),
            getDocsFromServer(collection(db, 'zones')).catch(() =>
              getDocs(collection(db, 'zones'))
            ),
          ]);

          if (!adminSnap.exists()) {
            await setDoc(doc(db, 'admins', authUid), {
              uid: authUid,
              email: auth.currentUser.email || authenticatedUser.syntheticEmail,
              fullName: authenticatedUser.fullName || 'Administrateur MS-Bukata',
              role: 'admin',
              createdAt: now,
            });
          }

          if (!userSnap.exists()) {
            await setDoc(
              doc(db, 'users', authUid),
              stripUndefined<UserProfile>({
                uid: authUid,
                phone:
                  (authenticatedUser.phone && authenticatedUser.phone.length >= 8
                    ? authenticatedUser.phone
                    : getConfiguredAdminWhatsApp()) || UNSET_PHONE_PLACEHOLDER,
                syntheticEmail:
                  authenticatedUser.syntheticEmail ||
                  auth.currentUser.email ||
                  `${authUid}@bukata.app`,
                recoveryEmail:
                  authenticatedUser.recoveryEmail || auth.currentUser.email || undefined,
                fullName: authenticatedUser.fullName || 'Administrateur MS-Bukata',
                role: 'admin',
                niameyZone: authenticatedUser.niameyZone || 'Plateau (Commune I)',
                createdAt: now,
              })
            );
          }

          if (!commissionsSnap.exists()) {
            await setDoc(doc(db, 'settings', 'commissions'), {
              ...DEFAULT_COMMISSION_SETTINGS,
              updatedAt: now,
              updatedByUid: authUid,
            });
          }

          if (zonesSnap.empty) {
            for (const z of DEFAULT_NIAMEY_ZONES) {
              await setDoc(doc(db, 'zones', z.id), { ...z, createdAt: now });
            }
          }
        } catch (setupErr) {
          console.warn('Vérification configuration admin Firestore :', setupErr);
        }
      }

      await refreshAllMemoryCacheFromFirestore(authenticatedUser);
    } catch (err) {
      lastInitError = err instanceof Error ? err.message : String(err);
      console.warn('Initialisation configuration Firestore :', err);
      notifyLocalListeners();
    } finally {
      activeInitPromise = null;
      activeInitIsAdmin = false;
    }
  })();

  return activeInitPromise;
}

/**
 * Charge les collections réelles depuis Firestore dans le memoryState,
 * strictement selon le rôle de l'utilisateur courant :
 * - Visiteur : collections publiques uniquement (dont partnerPublic), jamais partners.
 * - Client : collections publiques (dont partnerPublic) + ses propres demandes/litiges/notifications, jamais partners.
 * - Partenaire : collections publiques (dont partnerPublic) + son propre document partners/{uid} + ses demandes/litiges/notifications.
 * - Admin : toutes les collections nécessaires à l'administration (dont partners).
 */
export async function refreshAllMemoryCacheFromFirestore(
  authenticatedUser?: UserProfile | null
): Promise<void> {
  try {
    // 0. Service Categories (public)
    try {
      const catSnap = await getDocs(collection(db, 'serviceCategories'));
      memoryState.serviceCategories = catSnap.empty
        ? []
        : catSnap.docs
            .map((d) => d.data() as ServiceCategory)
            .sort((a, b) => a.order - b.order);
    } catch {
      memoryState.serviceCategories = [];
    }

    // 1. Services (public)
    const servSnap = await getDocs(collection(db, 'services'));
    memoryState.services = servSnap.empty
      ? []
      : servSnap.docs.map((d) => normalizeServiceDoc(d.id, d.data() as Record<string, unknown>));

    // 2. Zones (public)
    try {
      const zoneSnap = await getDocs(collection(db, 'zones'));
      memoryState.zones = zoneSnap.empty
        ? []
        : zoneSnap.docs
            .map((d) => d.data() as NiameyZoneDoc)
            .sort((a, b) => a.order - b.order);
    } catch {
      memoryState.zones = [];
    }

    // 3. Settings (public)
    const setSnap = await getDoc(doc(db, 'settings', 'commissions'));
    if (setSnap.exists()) {
      memoryState.commissionSettings = setSnap.data() as CommissionSettings;
    }

    // 4. PartnerPublic (catalogue public — jamais de téléphone ni fullName)
    try {
      const pubPartSnap = await getDocs(collection(db, 'partnerPublic'));
      memoryState.partnerPublic = pubPartSnap.empty
        ? []
        : pubPartSnap.docs.map((d) =>
            normalizePartnerPublicDoc(d.id, d.data() as Record<string, unknown>)
          );
    } catch {
      memoryState.partnerPublic = [];
    }

    // 5. Reviews (public)
    const revSnap = await getDocs(collection(db, 'reviews'));
    memoryState.reviews = revSnap.empty
      ? []
      : revSnap.docs.map((d) => d.data() as Review);

    // 6. Collections protégées selon le rôle
    const fbUser = auth.currentUser;
    if (!fbUser) {
      memoryState.partners = [];
      memoryState.requests = [];
      memoryState.disputes = [];
      memoryState.notifications = [];
      memoryState.admins = [];
      memoryState.users = [];
      memoryState.auditLogs = [];
      memoryState.logs = [];
      notifyLocalListeners();
      return;
    }

    const uid = fbUser.uid;
    let resolvedRole: 'client' | 'partner' | 'admin' | null =
      authenticatedUser && authenticatedUser.uid === uid ? authenticatedUser.role : null;

    if (!resolvedRole) {
      try {
        const userDocSnap = await getDoc(doc(db, 'users', uid));
        if (userDocSnap.exists()) {
          const uData = userDocSnap.data() as UserProfile;
          resolvedRole = uData.role;
          memoryState.users = [uData, ...memoryState.users.filter((u) => u.uid !== uid)];
        }
      } catch {
        // Ignore read fallback
      }
    }

    if (resolvedRole !== 'admin') {
      if ((fbUser.email || '').toLowerCase() === 'mslawali85@gmail.com') {
        resolvedRole = 'admin';
      } else {
        try {
          const adminSelfSnap = await getDoc(doc(db, 'admins', uid));
          if (adminSelfSnap.exists()) {
            resolvedRole = 'admin';
          }
        } catch {
          // Non-admin
        }
      }
    }

    if (resolvedRole === 'admin') {
      try {
        const partSnap = await getDocs(collection(db, 'partners'));
        memoryState.partners = partSnap.empty
          ? []
          : partSnap.docs.map((d) =>
              normalizePartnerDoc(d.id, d.data() as Record<string, unknown>)
            );
      } catch {
        memoryState.partners = [];
      }

      try {
        const reqSnap = await getDocs(collection(db, 'requests'));
        memoryState.requests = reqSnap.empty
          ? []
          : reqSnap.docs.map((d) => d.data() as ServiceRequest);
      } catch {
        // Ignorer
      }

      try {
        const dispSnap = await getDocs(collection(db, 'disputes'));
        memoryState.disputes = dispSnap.empty
          ? []
          : dispSnap.docs.map((d) => d.data() as Dispute);
      } catch {
        // Ignorer
      }

      try {
        const adminSnap = await getDocs(collection(db, 'admins'));
        memoryState.admins = adminSnap.empty
          ? []
          : adminSnap.docs
              .map((d) => d.data() as AdminRecord)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      } catch {
        // Ignorer
      }

      try {
        const notifSnap = await getDocs(
          query(collection(db, 'notifications'), where('recipientId', 'in', [uid, 'admins']))
        );
        memoryState.notifications = notifSnap.empty
          ? []
          : notifSnap.docs.map((d) => d.data() as AppNotification);
      } catch {
        // Ignorer
      }

      try {
        const userSnap = await getDocs(collection(db, 'users'));
        if (!userSnap.empty) {
          memoryState.users = userSnap.docs.map((d) => d.data() as UserProfile);
        }
      } catch {
        // Ignorer
      }

      try {
        const logSnap = await getDocs(collection(db, 'auditLogs'));
        if (!logSnap.empty) {
          memoryState.auditLogs = logSnap.docs
            .map((d) => d.data() as AuditLog)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }
      } catch {
        // Ignorer
      }

      try {
        const traceabilitySnap = await getDocs(collection(db, 'logs'));
        if (!traceabilitySnap.empty) {
          memoryState.logs = traceabilitySnap.docs
            .map((d) => d.data() as FirestoreLog)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        }
      } catch {
        // Ignorer
      }
    } else if (resolvedRole === 'partner') {
      // Le partenaire ne lit que son propre document partners/{uid} (jamais de list sur partners)
      try {
        const ownPartnerSnap = await getDoc(doc(db, 'partners', uid));
        memoryState.partners = ownPartnerSnap.exists()
          ? [normalizePartnerDoc(ownPartnerSnap.id, ownPartnerSnap.data() as Record<string, unknown>)]
          : [];
      } catch {
        memoryState.partners = [];
      }

      try {
        const reqSnap = await getDocs(
          query(collection(db, 'requests'), where('partnerId', '==', uid))
        );
        memoryState.requests = reqSnap.empty
          ? []
          : reqSnap.docs.map((d) => d.data() as ServiceRequest);
      } catch {
        // Ignorer
      }

      try {
        const dispSnap = await getDocs(
          query(collection(db, 'disputes'), where('partnerId', '==', uid))
        );
        memoryState.disputes = dispSnap.empty
          ? []
          : dispSnap.docs.map((d) => d.data() as Dispute);
      } catch {
        // Ignorer
      }

      try {
        const notifSnap = await getDocs(
          query(collection(db, 'notifications'), where('recipientId', '==', uid))
        );
        memoryState.notifications = notifSnap.empty
          ? []
          : notifSnap.docs.map((d) => d.data() as AppNotification);
      } catch {
        // Ignorer
      }

      memoryState.admins = [];
      memoryState.auditLogs = [];
      memoryState.logs = [];
    } else {
      // Client (ou utilisateur standard) : ne lit JAMAIS partners
      memoryState.partners = [];

      try {
        const reqSnap = await getDocs(
          query(collection(db, 'requests'), where('clientId', '==', uid))
        );
        memoryState.requests = reqSnap.empty
          ? []
          : reqSnap.docs.map((d) => d.data() as ServiceRequest);
      } catch {
        // Ignorer
      }

      try {
        const dispSnap = await getDocs(
          query(collection(db, 'disputes'), where('clientId', '==', uid))
        );
        memoryState.disputes = dispSnap.empty
          ? []
          : dispSnap.docs.map((d) => d.data() as Dispute);
      } catch {
        // Ignorer
      }

      try {
        const notifSnap = await getDocs(
          query(collection(db, 'notifications'), where('recipientId', '==', uid))
        );
        memoryState.notifications = notifSnap.empty
          ? []
          : notifSnap.docs.map((d) => d.data() as AppNotification);
      } catch {
        // Ignorer
      }

      memoryState.admins = [];
      memoryState.auditLogs = [];
      memoryState.logs = [];
    }

    notifyLocalListeners();
  } catch (err) {
    console.warn('Chargement du cache Firestore :', err);
  }
}

// =============================================================================
// CALCUL DE COMMISSION & VALIDATION
// =============================================================================

export function calculateCommissionFcfa(declaredAmount: number, ratePercent: number): number {
  return Math.round((declaredAmount * ratePercent) / 100);
}

export function isRequestOverdue48h(req: ServiceRequest, nowMs = Date.now()): boolean {
  if (req.status !== 'en_cours' && req.status !== 'acceptee') {
    return false;
  }
  const refDate = req.startedAt || req.acceptedAt || req.createdAt;
  const elapsedHours = (nowMs - new Date(refDate).getTime()) / (1000 * 60 * 60);
  return elapsedHours >= 48;
}

export function getHoursElapsedSinceStart(req: ServiceRequest, nowMs = Date.now()): number {
  const refDate = req.startedAt || req.acceptedAt || req.createdAt;
  return Math.max(0, Math.round((nowMs - new Date(refDate).getTime()) / (1000 * 60 * 60)));
}

export function validateClosureSecurityRules(params: {
  actorUid: string;
  actorRole: string;
  request: ServiceRequest;
  partner: PartnerProfile | undefined;
  declaredAmount: number;
  commissionRate: number;
  commissionAmount: number;
  settings: CommissionSettings;
}): { allowed: boolean; reason?: string } {
  const {
    actorUid,
    actorRole,
    request,
    partner,
    declaredAmount,
    commissionRate,
    commissionAmount,
    settings,
  } = params;

  if (actorRole !== 'partner' || request.partnerId !== actorUid) {
    return {
      allowed: false,
      reason:
        'Accès refusé (firestore.rules) : seul le partenaire assigné (resource.data.partnerId == request.auth.uid) peut clôturer cette demande.',
    };
  }

  if (!partner || partner.status !== 'actif') {
    return {
      allowed: false,
      reason: 'Accès refusé (firestore.rules) : votre profil partenaire doit être "actif".',
    };
  }

  if (request.status !== 'en_cours' && request.status !== 'acceptee') {
    return {
      allowed: false,
      reason: `Transition invalide (firestore.rules) : impossible de passer de "${request.status}" à "terminee".`,
    };
  }

  if (!Number.isInteger(declaredAmount) || declaredAmount < 500 || declaredAmount > 10000000) {
    return {
      allowed: false,
      reason:
        'Validation refusée (firestore.rules) : declaredAmount doit être un entier entre 500 et 10 000 000 FCFA.',
    };
  }

  const v = request.verticalId;
  let rateValid = false;
  if (v === 'it_services') {
    rateValid = commissionRate === settings.it_services.defaultRate;
  } else if (v === 'tutoring') {
    rateValid = commissionRate === settings.tutoring.defaultRate;
  } else if (v === 'electrical') {
    rateValid =
      typeof partner.customCommissionRate === 'number'
        ? commissionRate === partner.customCommissionRate
        : commissionRate >= settings.electrical.minRate &&
          commissionRate <= settings.electrical.maxRate;
  } else {
    rateValid = commissionRate >= 5 && commissionRate <= 30;
  }

  if (!rateValid) {
    return {
      allowed: false,
      reason: `Validation refusée (firestore.rules) : le taux ${commissionRate}% ne correspond pas à settings/commissions pour "${v}".`,
    };
  }

  const exactProduct = declaredAmount * commissionRate;
  const scaledCommission = commissionAmount * 100;
  if (
    !Number.isInteger(commissionAmount) ||
    scaledCommission < exactProduct - 50 ||
    scaledCommission > exactProduct + 50
  ) {
    return {
      allowed: false,
      reason: `Validation refusée (firestore.rules) : commissionAmount (${commissionAmount} FCFA) != Math.round(${declaredAmount} * ${commissionRate} / 100).`,
    };
  }

  return { allowed: true };
}

// =============================================================================
// ZONES
// =============================================================================

export function getZones(): NiameyZoneDoc[] {
  return memoryState.zones;
}

export function subscribeZones(callback: (zones: NiameyZoneDoc[]) => void): () => void {
  return onSnapshot(
    collection(db, 'zones'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as NiameyZoneDoc)
        .sort((a, b) => a.order - b.order);
      memoryState.zones = list;
      callback(list);
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /zones :', err);
      callback(memoryState.zones);
    }
  );
}

// =============================================================================
// SERVICE CATEGORIES (serviceCategories/{categoryId})
// =============================================================================

export function getServiceCategories(): ServiceCategory[] {
  return [...memoryState.serviceCategories].sort((a, b) => a.order - b.order);
}

export function subscribeServiceCategories(
  callback: (categories: ServiceCategory[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'serviceCategories'),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as ServiceCategory)
        .sort((a, b) => a.order - b.order);
      memoryState.serviceCategories = list;
      callback(list);
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /serviceCategories :', err);
      callback(getServiceCategories());
    }
  );
}

/**
 * Récupère directement depuis Cloud Firestore les catégories (`serviceCategories`),
 * les services (`services`) et les profils publics partenaires (`partnerPublic`)
 * pour la page de présentation publique et le catalogue client.
 */
export async function fetchServicesCatalogFromFirestore(): Promise<{
  categories: ServiceCategory[];
  services: ServiceVertical[];
  partners: PartnerPublicProfile[];
}> {
  let categories: ServiceCategory[] = [];
  let services: ServiceVertical[] = [];
  let partners: PartnerPublicProfile[] = [];

  try {
    const catSnap = await getDocsFromServer(collection(db, 'serviceCategories')).catch(() =>
      getDocs(collection(db, 'serviceCategories'))
    );
    categories = catSnap.docs
      .map((d) => d.data() as ServiceCategory)
      .sort((a, b) => a.order - b.order);
    memoryState.serviceCategories = categories;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'serviceCategories');
  }

  try {
    const srvSnap = await getDocsFromServer(collection(db, 'services')).catch(() =>
      getDocs(collection(db, 'services'))
    );
    services = srvSnap.docs
      .map((d) => normalizeServiceDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    memoryState.services = services;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'services');
  }

  try {
    const partSnap = await getDocsFromServer(collection(db, 'partnerPublic')).catch(() =>
      getDocs(collection(db, 'partnerPublic'))
    );
    partners = partSnap.docs.map((d) =>
      normalizePartnerPublicDoc(d.id, d.data() as Record<string, unknown>)
    );
    memoryState.partnerPublic = partners;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'partnerPublic');
  }

  notifyLocalListeners();
  return { categories, services, partners };
}

export async function createServiceCategory(
  actor: UserProfile,
  payload: {
    id?: string;
    label: string;
    description?: string;
    order?: number;
    isActive?: boolean;
  }
): Promise<ServiceCategory> {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un administrateur peut créer une catégorie.');
  }

  const label = payload.label.trim().slice(0, 80);
  if (!label) {
    throw new Error('Le nom de la catégorie est obligatoire.');
  }

  const id = (payload.id?.trim() || slugifyCategoryId(label)).slice(0, 64);
  const now = new Date().toISOString();
  const nextOrder =
    typeof payload.order === 'number' && Number.isFinite(payload.order)
      ? Math.max(0, Math.round(payload.order))
      : memoryState.serviceCategories.length + 1;

  const newCat: ServiceCategory = {
    id,
    label,
    description: (payload.description?.trim() || `Prestations classées dans ${label}.`).slice(0, 300),
    order: nextOrder,
    isActive: payload.isActive !== false,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'serviceCategories', id), newCat);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `serviceCategories/${id}`);
  }

  await recordAuditLog({
    actor,
    action: 'CREATE_SERVICE_CATEGORY',
    targetCollection: 'serviceCategories',
    targetId: id,
    details: `Catégorie "${newCat.label}" créée (ordre ${newCat.order}).`,
  });

  const existingIdx = memoryState.serviceCategories.findIndex((c) => c.id === id);
  if (existingIdx >= 0) {
    memoryState.serviceCategories[existingIdx] = newCat;
  } else {
    memoryState.serviceCategories.push(newCat);
  }
  memoryState.serviceCategories.sort((a, b) => a.order - b.order);
  notifyLocalListeners();
  return newCat;
}

export async function updateServiceCategoryDoc(
  actor: UserProfile,
  categoryId: string,
  updates: {
    label?: string;
    description?: string;
    order?: number;
    isActive?: boolean;
  }
): Promise<ServiceCategory> {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un administrateur peut modifier une catégorie.');
  }

  const idx = memoryState.serviceCategories.findIndex((c) => c.id === categoryId);
  const current = idx >= 0 ? memoryState.serviceCategories[idx] : undefined;
  const now = new Date().toISOString();

  const updated: ServiceCategory = {
    id: categoryId,
    label: (updates.label ?? current?.label ?? categoryId).trim().slice(0, 80),
    description: (
      updates.description ??
      current?.description ??
      `Prestations classées dans ${categoryId}.`
    )
      .trim()
      .slice(0, 300),
    order:
      typeof updates.order === 'number' && Number.isFinite(updates.order)
        ? Math.max(0, Math.round(updates.order))
        : current?.order ?? 1,
    isActive: updates.isActive ?? current?.isActive ?? true,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'serviceCategories', categoryId), updated);
    if (updates.label && updates.label.trim() !== current?.label) {
      const affected = memoryState.services.filter((s) => s.categoryId === categoryId);
      for (const srv of affected) {
        await updateDoc(doc(db, 'services', srv.id), { categoryLabel: updated.label });
        srv.categoryLabel = updated.label;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `serviceCategories/${categoryId}`);
  }

  if (idx >= 0) {
    memoryState.serviceCategories[idx] = updated;
  } else {
    memoryState.serviceCategories.push(updated);
  }
  memoryState.serviceCategories.sort((a, b) => a.order - b.order);

  await recordAuditLog({
    actor,
    action: 'UPDATE_SERVICE_CATEGORY_DOC',
    targetCollection: 'serviceCategories',
    targetId: categoryId,
    details: `Catégorie "${updated.label}" mise à jour.`,
  });

  notifyLocalListeners();
  return updated;
}

export async function deleteServiceCategory(
  actor: UserProfile,
  categoryId: string
): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un administrateur peut supprimer une catégorie.');
  }

  const linkedCount = memoryState.services.filter((s) => s.categoryId === categoryId).length;
  if (linkedCount > 0) {
    throw new Error(
      `Impossible de supprimer cette catégorie : ${linkedCount} prestation(s) y sont encore rattachée(s).`
    );
  }

  try {
    await deleteDoc(doc(db, 'serviceCategories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `serviceCategories/${categoryId}`);
  }

  await recordAuditLog({
    actor,
    action: 'DELETE_SERVICE_CATEGORY',
    targetCollection: 'serviceCategories',
    targetId: categoryId,
    details: `Catégorie "${categoryId}" supprimée.`,
  });

  memoryState.serviceCategories = memoryState.serviceCategories.filter((c) => c.id !== categoryId);
  notifyLocalListeners();
}

// =============================================================================
// SERVICES (FILIÈRES)
// =============================================================================

export function getServices(): ServiceVertical[] {
  return memoryState.services;
}

export function subscribeServices(callback: (services: ServiceVertical[]) => void): () => void {
  return onSnapshot(
    collection(db, 'services'),
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeServiceDoc(d.id, d.data() as Record<string, unknown>)
      );
      memoryState.services = list;
      callback(list);
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /services :', err);
      callback(memoryState.services);
    }
  );
}

export async function createServiceVertical(
  actor: UserProfile,
  service: {
    id?: string;
    categoryId?: string;
    categoryLabel?: string;
    order?: number;
    title: string;
    shortTitle?: string;
    billingModelLabel?: string;
    commissionRuleLabel?: string;
    settlementCycle?: 'hebdomadaire' | 'mensuel' | 'apres_intervention';
    settlementCycleLabel?: string;
    targetPartnerCapacity?: string;
    description: string;
    examples?: string[];
  }
): Promise<ServiceVertical> {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un administrateur peut créer une prestation.');
  }

  const normalizedSlug = service.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const rawId = service.id || normalizedSlug || `srv_${Date.now()}`;
  const id = rawId as VerticalId;

  const matchedCategory = memoryState.serviceCategories.find(
    (c) => c.id === service.categoryId
  );
  const categoryLabel = (
    service.categoryLabel ||
    matchedCategory?.label ||
    'Autres prestations'
  )
    .trim()
    .slice(0, 80);
  const categoryId = (
    service.categoryId?.trim() ||
    slugifyCategoryId(categoryLabel)
  ).slice(0, 64);

  // Garantit que la catégorie existe également dans serviceCategories/{categoryId}
  if (!memoryState.serviceCategories.some((c) => c.id === categoryId)) {
    try {
      await createServiceCategory(actor, {
        id: categoryId,
        label: categoryLabel,
        description: `Prestations classées dans ${categoryLabel}.`,
      });
    } catch (catErr) {
      console.warn('Note création catégorie associée :', catErr);
    }
  }

  const cycle = service.settlementCycle || 'hebdomadaire';
  const defaultCycleLabel =
    cycle === 'mensuel'
      ? 'Règlement mensuel'
      : cycle === 'apres_intervention'
      ? 'Règlement après intervention'
      : 'Règlement hebdomadaire';

  const cleanExamples = (service.examples || [])
    .map((ex) => ex.trim())
    .filter((ex) => ex.length > 0)
    .slice(0, 15);

  const newVert: ServiceVertical = stripUndefined<ServiceVertical>({
    id,
    categoryId,
    categoryLabel,
    order: typeof service.order === 'number' ? service.order : undefined,
    title: service.title.trim().slice(0, 120),
    shortTitle: (service.shortTitle || service.title).trim().slice(0, 60),
    billingModelLabel: (service.billingModelLabel || 'Prestation ponctuelle').trim().slice(0, 120),
    commissionRuleLabel: (service.commissionRuleLabel || '10 % du montant déclaré').trim().slice(0, 120),
    settlementCycle: cycle,
    settlementCycleLabel: (service.settlementCycleLabel || defaultCycleLabel).trim().slice(0, 100),
    targetPartnerCapacity: (service.targetPartnerCapacity || 'Partenaires vérifiés').trim().slice(0, 100),
    description: service.description.trim().slice(0, 1000),
    examples:
      cleanExamples.length > 0
        ? cleanExamples
        : ['Intervention à domicile ou au bureau', 'Diagnostic et devis préalable'],
  });

  try {
    await setDoc(doc(db, 'services', id), newVert);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `services/${id}`);
  }

  await recordAuditLog({
    actor,
    action: 'CREATE_SERVICE_VERTICAL',
    targetCollection: 'services',
    targetId: id,
    details: `Prestation "${newVert.title}" créée dans la catégorie "${categoryLabel}".`,
  });

  const existingIdx = memoryState.services.findIndex((s) => s.id === id);
  if (existingIdx >= 0) {
    memoryState.services[existingIdx] = newVert;
  } else {
    memoryState.services.push(newVert);
  }
  notifyLocalListeners();
  return newVert;
}

export async function updateServiceCategory(
  actor: UserProfile,
  serviceId: string,
  categoryId: string,
  categoryLabel: string
): Promise<ServiceVertical> {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un administrateur peut reclasser une prestation.');
  }

  const cleanLabel = categoryLabel.trim().slice(0, 80) || 'Autres prestations';
  const cleanCatId = (categoryId.trim() || slugifyCategoryId(cleanLabel)).slice(0, 64);

  try {
    await updateDoc(doc(db, 'services', serviceId), {
      categoryId: cleanCatId,
      categoryLabel: cleanLabel,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `services/${serviceId}`);
  }

  const idx = memoryState.services.findIndex((s) => s.id === serviceId);
  let updated: ServiceVertical | undefined;
  if (idx >= 0) {
    updated = {
      ...memoryState.services[idx],
      categoryId: cleanCatId,
      categoryLabel: cleanLabel,
    };
    memoryState.services[idx] = updated;
  }

  await recordAuditLog({
    actor,
    action: 'UPDATE_SERVICE_CATEGORY',
    targetCollection: 'services',
    targetId: serviceId,
    details: `Prestation "${serviceId}" classée dans "${cleanLabel}".`,
  });

  notifyLocalListeners();
  return (
    updated ||
    normalizeServiceDoc(serviceId, {
      id: serviceId,
      categoryId: cleanCatId,
      categoryLabel: cleanLabel,
    })
  );
}

export async function deleteServiceVertical(actor: UserProfile, serviceId: string): Promise<void> {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un administrateur peut supprimer une filière.');
  }

  try {
    await deleteDoc(doc(db, 'services', serviceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `services/${serviceId}`);
  }

  await recordAuditLog({
    actor,
    action: 'DELETE_SERVICE_VERTICAL',
    targetCollection: 'services',
    targetId: serviceId,
    details: `Filière "${serviceId}" supprimée.`,
  });

  memoryState.services = memoryState.services.filter((s) => s.id !== serviceId);
  notifyLocalListeners();
}

// =============================================================================
// COMMISSION SETTINGS
// =============================================================================

export function getCommissionSettings(): CommissionSettings {
  return memoryState.commissionSettings;
}

export function subscribeCommissionSettings(
  callback: (settings: CommissionSettings) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'commissions'),
    (snap) => {
      if (snap.exists()) {
        memoryState.commissionSettings = snap.data() as CommissionSettings;
        callback(memoryState.commissionSettings);
        notifyLocalListeners();
      }
    },
    (err) => {
      console.warn('Abonnement Firestore /settings/commissions :', err);
      callback(memoryState.commissionSettings);
    }
  );
}

export async function updateCommissionSettings(
  actor: UserProfile,
  nextSettings: Omit<CommissionSettings, 'updatedAt' | 'updatedByUid'>
): Promise<CommissionSettings> {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé (firestore.rules) : seul un admin peut modifier settings/commissions.');
  }

  const updated: CommissionSettings = {
    ...nextSettings,
    updatedAt: new Date().toISOString(),
    updatedByUid: actor.uid,
  };

  try {
    await setDoc(doc(db, 'settings', 'commissions'), updated);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/commissions');
  }

  await recordAuditLog({
    actor,
    action: 'UPDATE_COMMISSION_SETTINGS',
    targetCollection: 'settings',
    targetId: 'commissions',
    details: `Grille mise à jour (IT: ${updated.it_services.defaultRate}%, Tutorat: ${updated.tutoring.defaultRate}%, Élec: ${updated.electrical.defaultRate}%).`,
  });

  await createLogEntry({
    action: 'MAJ_PARAMETRES_COMMISSIONS',
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: 'admin',
    targetCollection: 'settings',
    targetId: 'commissions',
    details: `Grille de commissions mise à jour (IT: ${updated.it_services.defaultRate}%, Tutorat: ${updated.tutoring.defaultRate}%, Élec: ${updated.electrical.defaultRate}%).`,
    metadata: {
      itRate: updated.it_services.defaultRate,
      tutoringRate: updated.tutoring.defaultRate,
      electricalRate: updated.electrical.defaultRate,
    },
  });

  memoryState.commissionSettings = updated;
  notifyLocalListeners();
  return updated;
}

// =============================================================================
// STATS PARTENAIRE (CALCULÉES DYNAMIQUEMENT DEPUIS FIRESTORE)
// =============================================================================

export function getPartnerStats(partnerId: string): PartnerAggregatedStats {
  const partnerReviews = memoryState.reviews.filter((r) => r.partnerId === partnerId);
  const partnerRequests = memoryState.requests.filter((r) => r.partnerId === partnerId);

  const reviewCount = partnerReviews.length;
  const averageRating =
    reviewCount > 0
      ? Number(
          (
            partnerReviews.reduce((acc, item) => acc + item.rating, 0) / reviewCount
          ).toFixed(1)
        )
      : null;

  const completedRequests = partnerRequests.filter((r) => r.status === 'terminee');
  const unpaidCommissionTotal = completedRequests
    .filter((r) => !r.commissionPaid)
    .reduce((sum, r) => sum + (r.commissionAmount || 0), 0);

  const paidCommissionTotal = completedRequests
    .filter((r) => r.commissionPaid)
    .reduce((sum, r) => sum + (r.commissionAmount || 0), 0);

  const overdue48hRequestsCount = partnerRequests.filter((r) =>
    isRequestOverdue48h(r)
  ).length;

  return {
    averageRating,
    reviewCount,
    completedCount: completedRequests.length,
    unpaidCommissionTotal,
    paidCommissionTotal,
    overdue48hRequestsCount,
  };
}

// =============================================================================
// PARTNERS
// =============================================================================

export function getVisiblePartnersForClient(
  verticalId?: VerticalId
): Array<PartnerPublicProfile & { stats: PartnerAggregatedStats }> {
  return memoryState.partnerPublic
    .filter((p) => p.status === 'actif' && (!verticalId || p.verticalId === verticalId))
    .map((p) => ({
      ...p,
      stats: getPartnerStats(p.uid),
    }));
}

export function getAllPartnersForAdmin(): Array<PartnerProfile & { stats: PartnerAggregatedStats }> {
  return memoryState.partners.map((p) => ({
    ...p,
    stats: getPartnerStats(p.uid),
  }));
}

export function getPartnerById(uid: string): (PartnerProfile & { stats: PartnerAggregatedStats }) | null {
  const found = memoryState.partners.find((p) => p.uid === uid);
  if (!found) return null;
  return {
    ...found,
    stats: getPartnerStats(found.uid),
  };
}

export function subscribePartnerPublic(
  callback: (partners: Array<PartnerPublicProfile & { stats: PartnerAggregatedStats }>) => void
): () => void {
  return onSnapshot(
    collection(db, 'partnerPublic'),
    (snap) => {
      memoryState.partnerPublic = snap.docs.map((d) =>
        normalizePartnerPublicDoc(d.id, d.data() as Record<string, unknown>)
      );
      callback(
        memoryState.partnerPublic.map((p) => ({
          ...p,
          stats: getPartnerStats(p.uid),
        }))
      );
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /partnerPublic :', err);
      callback(
        memoryState.partnerPublic.map((p) => ({
          ...p,
          stats: getPartnerStats(p.uid),
        }))
      );
    }
  );
}

export function subscribePartnerById(
  uid: string,
  callback: (partner: (PartnerProfile & { stats: PartnerAggregatedStats }) | null) => void
): () => void {
  if (!uid) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'partners', uid),
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizePartnerDoc(snap.id, snap.data() as Record<string, unknown>);
        upsertPartnerPrivateInCache(normalized);
        callback({
          ...normalized,
          stats: getPartnerStats(normalized.uid),
        });
      } else {
        memoryState.partners = memoryState.partners.filter((p) => p.uid !== uid);
        callback(null);
      }
      notifyLocalListeners();
    },
    (err) => {
      console.warn(`Abonnement Firestore /partners/${uid} :`, err);
      callback(getPartnerById(uid));
    }
  );
}

/**
 * Réservé à l'administration : écoute toute la collection privée /partners.
 */
export function subscribePartners(
  callback: (partners: Array<PartnerProfile & { stats: PartnerAggregatedStats }>) => void
): () => void {
  return onSnapshot(
    collection(db, 'partners'),
    (snap) => {
      memoryState.partners = snap.docs.map((d) =>
        normalizePartnerDoc(d.id, d.data() as Record<string, unknown>)
      );
      callback(
        memoryState.partners.map((p) => ({
          ...p,
          stats: getPartnerStats(p.uid),
        }))
      );
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /partners :', err);
      callback(
        memoryState.partners.map((p) => ({
          ...p,
          stats: getPartnerStats(p.uid),
        }))
      );
    }
  );
}

async function resolveOrCreatePartnerAuthUid(params: {
  normalizedPhone: string;
  syntheticEmail: string;
  password: string;
}): Promise<string> {
  const cleanPassword = params.password.trim();
  if (cleanPassword.length < 6) {
    throw new Error(
      'Le mot de passe du partenaire doit comporter au moins 6 caractères pour activer sa connexion.'
    );
  }

  await setPersistence(secondaryPartnerAuth, inMemoryPersistence).catch(() => {});

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryPartnerAuth,
      params.syntheticEmail,
      cleanPassword
    );
    const uid = cred.user.uid;
    await firebaseSignOut(secondaryPartnerAuth).catch(() => {});
    return uid;
  } catch (authErr: unknown) {
    const code = (authErr as { code?: string })?.code;
    if (code === 'auth/email-already-in-use') {
      // 1. Tenter la connexion sur le compte Auth existant si le mot de passe correspond
      try {
        const signInCred = await signInWithEmailAndPassword(
          secondaryPartnerAuth,
          params.syntheticEmail,
          cleanPassword
        );
        const existingUid = signInCred.user.uid;
        await firebaseSignOut(secondaryPartnerAuth).catch(() => {});
        return existingUid;
      } catch {
        // 2. Sinon rechercher l'UID réel déjà enregistré dans Firestore /users pour ce numéro
        const memMatch = memoryState.users.find(
          (u) =>
            (u.phone === params.normalizedPhone ||
              u.syntheticEmail.toLowerCase() === params.syntheticEmail.toLowerCase()) &&
            !u.uid.startsWith('partner-') &&
            !u.uid.startsWith('admin-')
        );
        if (memMatch) {
          return memMatch.uid;
        }

        try {
          const snap = await getDocsFromServer(
            query(collection(db, 'users'), where('phone', '==', params.normalizedPhone))
          );
          const realUserDoc = snap.docs
            .map((d) => d.data() as UserProfile)
            .find((u) => !u.uid.startsWith('partner-') && !u.uid.startsWith('admin-'));
          if (realUserDoc) {
            return realUserDoc.uid;
          }
        } catch {
          // ignore lookup failure and return clear actionable error below
        }

        throw new Error(
          `Un compte Firebase Auth existe déjà pour le numéro +${params.normalizedPhone} avec un autre mot de passe. Saisissez le mot de passe actuel de ce compte pour le lier automatiquement.`
        );
      }
    }

    if (code === 'auth/weak-password') {
      throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Le fournisseur « Adresse e-mail / Mot de passe » doit être activé dans Firebase Authentication.'
      );
    }
    if (code === 'auth/invalid-email') {
      throw new Error(
        'Numéro de téléphone invalide. Saisissez un numéro nigérien à 8 chiffres (ex: 96 11 22 33).'
      );
    }

    throw new Error(
      authErr instanceof Error
        ? `Impossible de créer l’accès Firebase Auth du partenaire : ${authErr.message}`
        : 'Impossible de créer l’accès Firebase Auth du partenaire.'
    );
  }
}

export async function createPartnerByAdmin(params: {
  adminUser: UserProfile;
  fullName: string;
  businessName: string;
  phone: string;
  tempPassword: string;
  recoveryEmail?: string;
  verticalId: VerticalId;
  indicativePriceLabel: string;
  basePriceFcfa: number;
  zones: string[];
  bio: string;
  availabilityNote: string;
  isExclusive: boolean;
  customCommissionRate?: number;
  initialStatus: PartnerStatus;
}): Promise<PartnerProfile> {
  const {
    adminUser,
    fullName,
    businessName,
    phone,
    tempPassword,
    recoveryEmail,
    verticalId,
    indicativePriceLabel,
    basePriceFcfa,
    zones,
    bio,
    availabilityNote,
    isExclusive,
    customCommissionRate,
    initialStatus,
  } = params;

  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Veuillez vous reconnecter en tant qu’administrateur.');
  }

  const normalizedPhone = normalizeNigerPhone(phone);
  if (normalizedPhone.length < 11) {
    throw new Error('Veuillez saisir un numéro nigérien valide à 8 chiffres (ex: 96 11 22 33).');
  }
  const syntheticEmail = phoneToSyntheticEmail(normalizedPhone);
  const cleanRecoveryEmail = recoveryEmail?.trim() ? recoveryEmail.trim().slice(0, 120) : undefined;
  if (cleanRecoveryEmail && cleanRecoveryEmail.toLowerCase().endsWith('@bukata.app')) {
    throw new Error('L’adresse e-mail de récupération ne peut pas utiliser le domaine technique @bukata.app.');
  }

  const newUid = await resolveOrCreatePartnerAuthUid({
    normalizedPhone,
    syntheticEmail,
    password: tempPassword,
  });

  // Vérifier qu'une fiche partenaire n'existe pas déjà pour cet UID
  const existingPartnerSnap = await getDocFromServer(doc(db, 'partners', newUid)).catch(() =>
    getDoc(doc(db, 'partners', newUid))
  );
  if (existingPartnerSnap.exists()) {
    throw new Error(
      'Ce numéro est déjà associé à une fiche partenaire existante. Modifiez-la directement dans la liste.'
    );
  }

  const existingUserSnap = await getDocFromServer(doc(db, 'users', newUid)).catch(() =>
    getDoc(doc(db, 'users', newUid))
  );
  const existingUserData = existingUserSnap.exists()
    ? (existingUserSnap.data() as UserProfile)
    : null;

  if (existingUserData?.role === 'admin') {
    throw new Error('Ce numéro appartient à un compte Administrateur et ne peut pas être converti ici.');
  }

  const now = new Date().toISOString();
  const newUserDoc: UserProfile = stripUndefined<UserProfile>({
    uid: newUid,
    phone: normalizedPhone,
    syntheticEmail,
    recoveryEmail: cleanRecoveryEmail || existingUserData?.recoveryEmail,
    fullName: fullName.trim(),
    role: 'partner',
    niameyZone: zones[0] || existingUserData?.niameyZone || 'Plateau (Commune I)',
    createdAt: existingUserData?.createdAt || now,
  });

  const newPartnerDoc: PartnerProfile = stripUndefined<PartnerProfile>({
    uid: newUid,
    fullName: fullName.trim(),
    businessName: businessName.trim(),
    phone: normalizedPhone,
    verticalId,
    status: initialStatus,
    isExclusive,
    indicativePriceLabel: indicativePriceLabel.trim() || 'Sur devis',
    basePriceFcfa: Number.isFinite(basePriceFcfa) ? basePriceFcfa : 0,
    zones: zones.length > 0 ? zones : ['Plateau (Commune I)'],
    bio: bio.trim(),
    availabilityNote: availabilityNote.trim() || 'Disponible à Niamey',
    customCommissionRate,
    warningCount: 0,
    antiBypassAcceptedAt: now,
    createdAt: now,
  });

  const newPartnerPublicDoc = toPartnerPublicPayload(newPartnerDoc);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', newUid), newUserDoc);
    batch.set(doc(db, 'partners', newUid), newPartnerDoc);
    batch.set(doc(db, 'partnerPublic', newUid), newPartnerPublicDoc);
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `partners/${newUid}`);
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'CREATE_PARTNER',
    targetCollection: 'partners',
    targetId: newUid,
    details: `Partenaire "${newPartnerDoc.businessName}" (${verticalId}) créé avec statut "${initialStatus}".`,
  });

  await createLogEntry({
    action: 'CREATION_PARTENAIRE',
    actorUid: adminUser.uid,
    actorName: adminUser.fullName,
    actorRole: 'admin',
    targetCollection: 'partners',
    targetId: newUid,
    details: `Partenaire "${newPartnerDoc.businessName}" (${verticalId}) créé avec statut "${initialStatus}".`,
    metadata: { businessName, verticalId, initialStatus, phone: normalizedPhone },
  });

  memoryState.users = [newUserDoc, ...memoryState.users.filter((u) => u.uid !== newUid)];
  memoryState.partners = [
    newPartnerDoc,
    ...memoryState.partners.filter((p) => p.uid !== newUid),
  ];
  upsertPartnerPublicInCache(newPartnerPublicDoc);
  notifyLocalListeners();
  return newPartnerDoc;
}

export async function repairPartnerAuthLinkByAdmin(params: {
  adminUser: UserProfile;
  oldPartnerId: string;
  password: string;
}): Promise<PartnerProfile> {
  const { adminUser, oldPartnerId, password } = params;
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Veuillez vous reconnecter en tant qu’administrateur.');
  }

  const idx = memoryState.partners.findIndex((p) => p.uid === oldPartnerId);
  if (idx === -1) {
    throw new Error('Fiche partenaire introuvable.');
  }
  const existingPartner = memoryState.partners[idx];
  const normalizedPhone = normalizeNigerPhone(existingPartner.phone);
  const syntheticEmail = phoneToSyntheticEmail(normalizedPhone);

  const realUid = await resolveOrCreatePartnerAuthUid({
    normalizedPhone,
    syntheticEmail,
    password,
  });

  const existingOldUser = memoryState.users.find((u) => u.uid === oldPartnerId);
  const existingRealUserSnap = await getDocFromServer(doc(db, 'users', realUid)).catch(() =>
    getDoc(doc(db, 'users', realUid))
  );
  const existingRealUser = existingRealUserSnap.exists()
    ? (existingRealUserSnap.data() as UserProfile)
    : null;

  if (existingRealUser?.role === 'admin') {
    throw new Error('Ce numéro correspond à un compte Administrateur.');
  }

  const now = new Date().toISOString();
  const migratedPartner: PartnerProfile = {
    ...existingPartner,
    uid: realUid,
    phone: normalizedPhone,
  };

  const migratedUser: UserProfile = stripUndefined<UserProfile>({
    uid: realUid,
    phone: normalizedPhone,
    syntheticEmail,
    recoveryEmail: existingOldUser?.recoveryEmail || existingRealUser?.recoveryEmail,
    fullName: existingPartner.fullName,
    role: 'partner',
    niameyZone: existingPartner.zones[0] || existingRealUser?.niameyZone || 'Plateau (Commune I)',
    createdAt: existingRealUser?.createdAt || existingPartner.createdAt || now,
  });

  const migratedPartnerPublic = toPartnerPublicPayload(migratedPartner);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', realUid), migratedUser);
    batch.set(doc(db, 'partners', realUid), migratedPartner);
    batch.set(doc(db, 'partnerPublic', realUid), migratedPartnerPublic);
    if (oldPartnerId !== realUid) {
      batch.delete(doc(db, 'partners', oldPartnerId));
      batch.delete(doc(db, 'partnerPublic', oldPartnerId));
      if (oldPartnerId.startsWith('partner-')) {
        batch.delete(doc(db, 'users', oldPartnerId));
      }
    }
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `partners/${realUid}`);
  }

  memoryState.users = [
    migratedUser,
    ...memoryState.users.filter((u) => u.uid !== realUid && u.uid !== oldPartnerId),
  ];
  memoryState.partners = [
    migratedPartner,
    ...memoryState.partners.filter((p) => p.uid !== realUid && p.uid !== oldPartnerId),
  ];
  memoryState.partnerPublic = [
    migratedPartnerPublic,
    ...memoryState.partnerPublic.filter((p) => p.uid !== realUid && p.uid !== oldPartnerId),
  ];
  notifyLocalListeners();
  return migratedPartner;
}

export async function updatePartnerStatusByAdmin(
  adminUser: UserProfile,
  partnerId: string,
  nextStatus: PartnerStatus
): Promise<PartnerProfile> {
  if (adminUser.role !== 'admin') {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const idx = memoryState.partners.findIndex((p) => p.uid === partnerId);
  if (idx === -1) throw new Error('Partenaire introuvable.');

  const updated: PartnerProfile = { ...memoryState.partners[idx], status: nextStatus };
  const updatedPublic = toPartnerPublicPayload(updated);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'partners', partnerId), { status: nextStatus });
    batch.set(doc(db, 'partnerPublic', partnerId), updatedPublic);
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `partners/${partnerId}`);
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'UPDATE_PARTNER_STATUS',
    targetCollection: 'partners',
    targetId: partnerId,
    details: `Statut du partenaire "${updated.businessName}" changé vers "${nextStatus}".`,
  });

  await createLogEntry({
    action: 'CHANGEMENT_STATUT_PARTENAIRE',
    actorUid: adminUser.uid,
    actorName: adminUser.fullName,
    actorRole: 'admin',
    targetCollection: 'partners',
    targetId: partnerId,
    details: `Statut du partenaire "${updated.businessName}" changé vers "${nextStatus}".`,
    metadata: { partnerId, nextStatus },
  });

  memoryState.partners[idx] = updated;
  upsertPartnerPublicInCache(updatedPublic);
  notifyLocalListeners();
  return updated;
}

export async function updatePartnerByAdmin(
  adminUser: UserProfile,
  partnerId: string,
  updates: {
    fullName: string;
    businessName: string;
    phone: string;
    recoveryEmail?: string;
    verticalId: VerticalId;
    status: PartnerStatus;
    isExclusive: boolean;
    indicativePriceLabel: string;
    basePriceFcfa: number;
    zones: string[];
    bio: string;
    availabilityNote: string;
    customCommissionRate?: number;
    warningCount?: number;
  }
): Promise<PartnerProfile> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const idx = memoryState.partners.findIndex((p) => p.uid === partnerId);
  if (idx === -1) throw new Error('Partenaire introuvable.');
  const current = memoryState.partners[idx];

  const normalizedPhone = normalizeNigerPhone(updates.phone);
  const cleanRecoveryEmail =
    updates.recoveryEmail !== undefined
      ? updates.recoveryEmail.trim().slice(0, 120)
      : undefined;
  if (cleanRecoveryEmail && cleanRecoveryEmail.toLowerCase().endsWith('@bukata.app')) {
    throw new Error('L’adresse e-mail de récupération ne peut pas utiliser le domaine technique @bukata.app.');
  }

  const cleanZones = updates.zones
    .map((z) => z.trim())
    .filter((z) => z.length > 0)
    .slice(0, 20);
  if (cleanZones.length === 0) {
    throw new Error('Sélectionnez au moins un quartier d’intervention à Niamey.');
  }

  const cleanCommission =
    typeof updates.customCommissionRate === 'number' &&
    Number.isFinite(updates.customCommissionRate) &&
    updates.customCommissionRate >= 0 &&
    updates.customCommissionRate <= 100
      ? updates.customCommissionRate
      : undefined;

  const updatedPartner: PartnerProfile = stripUndefined<PartnerProfile>({
    uid: current.uid,
    fullName: updates.fullName.trim().slice(0, 100),
    businessName: updates.businessName.trim().slice(0, 120),
    phone: normalizedPhone,
    verticalId: updates.verticalId,
    status: updates.status,
    isExclusive: Boolean(updates.isExclusive),
    indicativePriceLabel: (updates.indicativePriceLabel.trim() || 'Sur devis').slice(0, 120),
    basePriceFcfa: Number.isFinite(updates.basePriceFcfa)
      ? Math.max(0, Math.round(updates.basePriceFcfa))
      : 0,
    zones: cleanZones,
    bio: updates.bio.trim().slice(0, 600),
    availabilityNote: (updates.availabilityNote.trim() || 'Disponible à Niamey').slice(0, 200),
    customCommissionRate: cleanCommission,
    warningCount:
      typeof updates.warningCount === 'number' && Number.isFinite(updates.warningCount)
        ? Math.max(0, Math.round(updates.warningCount))
        : current.warningCount,
    antiBypassAcceptedAt: current.antiBypassAcceptedAt || current.createdAt,
    createdAt: current.createdAt,
  });

  const updatedPartnerPublic = toPartnerPublicPayload(updatedPartner);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'partners', partnerId), updatedPartner);
    batch.set(doc(db, 'partnerPublic', partnerId), updatedPartnerPublic);

    const existingUserIdx = memoryState.users.findIndex((u) => u.uid === partnerId);
    if (existingUserIdx >= 0) {
      const nextRecovery =
        cleanRecoveryEmail !== undefined
          ? cleanRecoveryEmail || null
          : memoryState.users[existingUserIdx].recoveryEmail ?? null;
      const updatedUser: UserProfile = stripUndefined<UserProfile>({
        ...memoryState.users[existingUserIdx],
        fullName: updatedPartner.fullName,
        phone: normalizedPhone,
        niameyZone: cleanZones[0],
        recoveryEmail: nextRecovery || undefined,
      });
      batch.update(doc(db, 'users', partnerId), {
        fullName: updatedPartner.fullName,
        phone: normalizedPhone,
        niameyZone: cleanZones[0],
        recoveryEmail: nextRecovery,
      });
      memoryState.users[existingUserIdx] = updatedUser;
    }

    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `partners/${partnerId}`);
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'UPDATE_PARTNER',
    targetCollection: 'partners',
    targetId: partnerId,
    details: `Compte partenaire "${updatedPartner.businessName}" mis à jour (${updatedPartner.status}, ${updatedPartner.verticalId}).`,
  });

  await createLogEntry({
    action: 'MAJ_PROFIL_PARTENAIRE',
    actorUid: adminUser.uid,
    actorName: adminUser.fullName,
    actorRole: 'admin',
    targetCollection: 'partners',
    targetId: partnerId,
    details: `Compte partenaire "${updatedPartner.businessName}" mis à jour (${updatedPartner.status}, commission: ${cleanCommission ?? 'défaut'}%).`,
  });

  memoryState.partners[idx] = updatedPartner;
  upsertPartnerPublicInCache(updatedPartnerPublic);
  notifyLocalListeners();
  return updatedPartner;
}

export async function deletePartnerByAdmin(
  adminUser: UserProfile,
  partnerId: string
): Promise<void> {
  if (adminUser.role !== 'admin') {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'partners', partnerId));
    batch.delete(doc(db, 'partnerPublic', partnerId));
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `partners/${partnerId}`);
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'DELETE_PARTNER',
    targetCollection: 'partners',
    targetId: partnerId,
    details: `Fiche partenaire "${partnerId}" supprimée.`,
  });

  await createLogEntry({
    action: 'SUPPRESSION_PARTENAIRE',
    actorUid: adminUser.uid,
    actorName: adminUser.fullName,
    actorRole: 'admin',
    targetCollection: 'partners',
    targetId: partnerId,
    details: `Fiche partenaire "${partnerId}" supprimée par administrateur.`,
  });

  memoryState.partners = memoryState.partners.filter((p) => String(p.uid) !== String(partnerId));
  memoryState.partnerPublic = memoryState.partnerPublic.filter(
    (p) => String(p.uid) !== String(partnerId)
  );
  notifyLocalListeners();
}

export async function issue48hWarningToPartner(
  adminUser: UserProfile,
  partnerId: string,
  requestId: string
): Promise<PartnerProfile> {
  if (adminUser.role !== 'admin') {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const idx = memoryState.partners.findIndex((p) => p.uid === partnerId);
  if (idx === -1) throw new Error('Partenaire introuvable.');

  const partner = memoryState.partners[idx];
  const nextWarnings = partner.warningCount + 1;
  const nextStatus: PartnerStatus = nextWarnings >= 3 ? 'suspendu' : partner.status;

  const updated: PartnerProfile = {
    ...partner,
    warningCount: nextWarnings,
    status: nextStatus,
  };

  const notifId = `notif-${Date.now()}`;
  const notif: AppNotification = {
    id: notifId,
    recipientId: partnerId,
    senderId: adminUser.uid,
    requestId,
    title: `Avertissement #${nextWarnings} — Délai 48h`,
    message: `La demande #${requestId} dépasse 48h sans clôture.`,
    read: false,
    createdAt: new Date().toISOString(),
  };

  const updatedPublic = toPartnerPublicPayload(updated);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'partners', partnerId), {
      warningCount: nextWarnings,
      status: nextStatus,
    });
    if (nextStatus !== partner.status) {
      batch.set(doc(db, 'partnerPublic', partnerId), updatedPublic);
    }
    batch.set(doc(db, 'notifications', notifId), notif);
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `partners/${partnerId}`);
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'ISSUE_48H_WARNING',
    targetCollection: 'partners',
    targetId: partnerId,
    details: `Avertissement #${nextWarnings} envoyé pour la demande #${requestId}.`,
  });

  memoryState.partners[idx] = updated;
  if (nextStatus !== partner.status) {
    upsertPartnerPublicInCache(updatedPublic);
  }
  memoryState.notifications.unshift(notif);
  notifyLocalListeners();
  return updated;
}

/**
 * Charge l'espace complet d'un partenaire directement depuis Cloud Firestore :
 * fiche partenaire, demandes assignées, avis clients, litiges, catégories, catalogue de services, zones et taux de commission.
 */
export async function fetchPartnerWorkspaceFromFirestore(partnerUid: string): Promise<{
  partner: (PartnerProfile & { stats: PartnerAggregatedStats }) | null;
  requests: ServiceRequest[];
  reviews: Review[];
  disputes: Dispute[];
  services: ServiceVertical[];
  serviceCategories: ServiceCategory[];
  zones: NiameyZoneDoc[];
  commissionSettings: CommissionSettings;
}> {
  if (!partnerUid) {
    return {
      partner: null,
      requests: [],
      reviews: [],
      disputes: [],
      services: memoryState.services,
      serviceCategories: memoryState.serviceCategories,
      zones: memoryState.zones,
      commissionSettings: memoryState.commissionSettings,
    };
  }

  let partnerProfile: PartnerProfile | null = null;
  try {
    const pRef = doc(db, 'partners', partnerUid);
    const pSnap = await getDocFromServer(pRef).catch(() => getDoc(pRef));
    if (pSnap.exists()) {
      partnerProfile = normalizePartnerDoc(pSnap.id, pSnap.data() as Record<string, unknown>);
      const idx = memoryState.partners.findIndex((p) => p.uid === partnerUid);
      if (idx >= 0) {
        memoryState.partners[idx] = partnerProfile;
      } else {
        memoryState.partners.push(partnerProfile);
      }
    } else {
      partnerProfile = getPartnerById(partnerUid);
    }
  } catch (error) {
    console.warn(`Lecture fiche partenaire ${partnerUid} :`, error);
    partnerProfile = getPartnerById(partnerUid);
  }

  let partnerRequests: ServiceRequest[] = [];
  try {
    const reqQ = query(collection(db, 'requests'), where('partnerId', '==', partnerUid));
    const reqSnap = await getDocs(reqQ);
    partnerRequests = reqSnap.docs
      .map((d) => d.data() as ServiceRequest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const otherReqs = memoryState.requests.filter((r) => r.partnerId !== partnerUid);
    memoryState.requests = [...partnerRequests, ...otherReqs].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  } catch (error) {
    console.warn(`Lecture requêtes partenaire ${partnerUid} :`, error);
    partnerRequests = memoryState.requests.filter((r) => r.partnerId === partnerUid);
  }

  let partnerReviews: Review[] = [];
  try {
    const revQ = query(collection(db, 'reviews'), where('partnerId', '==', partnerUid));
    const revSnap = await getDocs(revQ);
    partnerReviews = revSnap.docs
      .map((d) => d.data() as Review)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const otherRevs = memoryState.reviews.filter((r) => r.partnerId !== partnerUid);
    memoryState.reviews = [...partnerReviews, ...otherRevs].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  } catch (error) {
    console.warn(`Lecture avis partenaire ${partnerUid} :`, error);
    partnerReviews = getReviewsForPartner(partnerUid, 100);
  }

  let partnerDisputes: Dispute[] = [];
  try {
    const dispQ = query(collection(db, 'disputes'), where('partnerId', '==', partnerUid));
    const dispSnap = await getDocs(dispQ);
    partnerDisputes = dispSnap.docs
      .map((d) => d.data() as Dispute)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const otherDisps = memoryState.disputes.filter((d) => d.partnerId !== partnerUid);
    memoryState.disputes = [...partnerDisputes, ...otherDisps].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  } catch (error) {
    console.warn(`Lecture litiges partenaire ${partnerUid} :`, error);
    partnerDisputes = memoryState.disputes.filter((d) => d.partnerId === partnerUid);
  }

  // Toujours rafraîchir les paramètres de commissions, catégories, services et zones pour le partenaire
  try {
    const commRef = doc(db, 'settings', 'commissions');
    const commSnap = await getDocFromServer(commRef).catch(() => getDoc(commRef));
    if (commSnap.exists()) {
      memoryState.commissionSettings = commSnap.data() as CommissionSettings;
    }
  } catch {
    // Garder les paramètres en mémoire
  }

  try {
    const catSnap = await getDocsFromServer(collection(db, 'serviceCategories')).catch(() =>
      getDocs(collection(db, 'serviceCategories'))
    );
    if (!catSnap.empty) {
      memoryState.serviceCategories = catSnap.docs
        .map((d) => d.data() as ServiceCategory)
        .sort((a, b) => a.order - b.order);
    }
  } catch {
    // Ignorer
  }

  try {
    const srvSnap = await getDocsFromServer(collection(db, 'services')).catch(() =>
      getDocs(collection(db, 'services'))
    );
    if (!srvSnap.empty) {
      memoryState.services = srvSnap.docs
        .map((d) => normalizeServiceDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    }
  } catch {
    // Ignorer
  }

  try {
    const zSnap = await getDocsFromServer(collection(db, 'zones')).catch(() =>
      getDocs(collection(db, 'zones'))
    );
    if (!zSnap.empty) {
      memoryState.zones = zSnap.docs
        .map((d) => d.data() as NiameyZoneDoc)
        .sort((a, b) => a.order - b.order);
    }
  } catch {
    // Ignorer
  }

  notifyLocalListeners();

  const resolvedPartner = partnerProfile
    ? { ...partnerProfile, stats: getPartnerStats(partnerProfile.uid) }
    : getPartnerById(partnerUid);

  return {
    partner: resolvedPartner,
    requests: partnerRequests,
    reviews: partnerReviews,
    disputes: partnerDisputes,
    services: memoryState.services,
    serviceCategories: memoryState.serviceCategories,
    zones: memoryState.zones,
    commissionSettings: memoryState.commissionSettings,
  };
}

/**
 * Permet au partenaire connecté de mettre à jour uniquement les 5 champs autorisés
 * par firestore.rules (`bio`, `availabilityNote`, `indicativePriceLabel`, `basePriceFcfa`, `zones`).
 */
export async function updatePartnerSelfProfile(
  partnerUser: UserProfile,
  updates: {
    bio: string;
    availabilityNote: string;
    indicativePriceLabel: string;
    basePriceFcfa: number;
    zones: string[];
  }
): Promise<PartnerProfile> {
  if (partnerUser.role !== 'partner' || !auth.currentUser || auth.currentUser.uid !== partnerUser.uid) {
    throw new Error('Accès refusé : seul le titulaire du compte partenaire peut modifier ce profil.');
  }

  const idx = memoryState.partners.findIndex((p) => p.uid === partnerUser.uid);
  if (idx === -1) {
    throw new Error('Fiche partenaire introuvable dans Firestore.');
  }

  const cleanZones = updates.zones
    .map((z) => z.trim())
    .filter((z) => z.length > 0)
    .slice(0, 20);
  if (cleanZones.length === 0) {
    throw new Error('Sélectionnez au moins un quartier d’intervention à Niamey.');
  }

  const cleanBasePrice = Number.isFinite(updates.basePriceFcfa)
    ? Math.max(0, Math.round(updates.basePriceFcfa))
    : 0;

  const payload = {
    bio: updates.bio.trim().slice(0, 600),
    availabilityNote: (updates.availabilityNote.trim() || 'Disponible à Niamey').slice(0, 200),
    indicativePriceLabel: (updates.indicativePriceLabel.trim() || 'Sur devis').slice(0, 120),
    basePriceFcfa: cleanBasePrice,
    zones: cleanZones,
  };

  const updated: PartnerProfile = {
    ...memoryState.partners[idx],
    ...payload,
  };
  const updatedPublic = toPartnerPublicPayload(updated);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'partners', partnerUser.uid), payload);
    const pubRef = doc(db, 'partnerPublic', partnerUser.uid);
    const pubSnap = await getDocFromServer(pubRef).catch(() => getDoc(pubRef));
    if (pubSnap.exists()) {
      batch.update(pubRef, payload);
    } else {
      batch.set(pubRef, updatedPublic);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `partners/${partnerUser.uid}`);
  }

  memoryState.partners[idx] = updated;
  upsertPartnerPublicInCache(updatedPublic);
  notifyLocalListeners();
  return updated;
}

// =============================================================================
// PARTNER CATALOG ITEMS (partnerCatalogs/{catalogId})
// =============================================================================

const catalogMemoryState: PartnerCatalogItem[] = [];

export function getPartnerCatalogItems(partnerId?: string): PartnerCatalogItem[] {
  if (partnerId) {
    return catalogMemoryState.filter((c) => c.partnerId === partnerId);
  }
  return [...catalogMemoryState];
}

export function subscribePartnerCatalogItems(
  partnerId: string | undefined,
  callback: (items: PartnerCatalogItem[]) => void
): () => void {
  const q = partnerId
    ? query(collection(db, 'partnerCatalogs'), where('partnerId', '==', partnerId))
    : collection(db, 'partnerCatalogs');

  return onSnapshot(
    q,
    (snap) => {
      const incoming = snap.docs.map((d) => d.data() as PartnerCatalogItem);
      const otherItems = partnerId
        ? catalogMemoryState.filter((c) => c.partnerId !== partnerId)
        : [];
      const mergedMap = new Map<string, PartnerCatalogItem>();
      [...otherItems, ...incoming].forEach((item) => mergedMap.set(item.id, item));
      const list = Array.from(mergedMap.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      if (partnerId) {
        for (let i = catalogMemoryState.length - 1; i >= 0; i--) {
          if (catalogMemoryState[i].partnerId === partnerId) {
            catalogMemoryState.splice(i, 1);
          }
        }
        catalogMemoryState.push(...list);
      } else {
        catalogMemoryState.splice(0, catalogMemoryState.length, ...list);
      }
      callback(getPartnerCatalogItems(partnerId));
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /partnerCatalogs :', err);
      callback(getPartnerCatalogItems(partnerId));
    }
  );
}

export async function createPartnerCatalogItem(params: {
  actor: UserProfile;
  partnerId: string;
  verticalId: VerticalId;
  title: string;
  description?: string;
  priceFcfa: number;
  priceLabel?: string;
  category?: string;
  isActive?: boolean;
  imageUrl?: string;
}): Promise<PartnerCatalogItem> {
  const { actor, partnerId, verticalId, title, description, priceFcfa, priceLabel, category, isActive, imageUrl } = params;

  if (actor.role !== 'admin' && (actor.role !== 'partner' || actor.uid !== partnerId)) {
    throw new Error('Accès refusé : vous ne pouvez ajouter des articles qu’à votre propre catalogue.');
  }

  const cleanTitle = title.trim().slice(0, 120);
  if (!cleanTitle) {
    throw new Error('Le titre de l’article ou de la prestation est obligatoire.');
  }

  const cleanPrice = Number.isFinite(priceFcfa) ? Math.max(0, Math.round(priceFcfa)) : 0;
  const cleanImageUrl = imageUrl?.trim() ? imageUrl.trim().slice(0, 500) : undefined;
  if (cleanImageUrl && !cleanImageUrl.startsWith('https://')) {
    throw new Error('L’URL de l’image doit commencer par https://.');
  }
  const catalogId = `cat-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();

  const newItem: PartnerCatalogItem = stripUndefined<PartnerCatalogItem>({
    id: catalogId,
    partnerId,
    verticalId,
    title: cleanTitle,
    description: description?.trim() ? description.trim().slice(0, 600) : undefined,
    priceFcfa: cleanPrice,
    priceLabel: priceLabel?.trim() ? priceLabel.trim().slice(0, 100) : undefined,
    category: category?.trim() ? category.trim().slice(0, 80) : undefined,
    isActive: isActive !== false,
    imageUrl: cleanImageUrl,
    createdAt: now,
  });

  try {
    await setDoc(doc(db, 'partnerCatalogs', catalogId), newItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `partnerCatalogs/${catalogId}`);
  }

  await recordAuditLog({
    actor,
    action: 'CREATE_PARTNER_CATALOG_ITEM',
    targetCollection: 'partnerCatalogs',
    targetId: catalogId,
    details: `Article de catalogue "${cleanTitle}" (${cleanPrice.toLocaleString('fr-FR')} FCFA) ajouté pour le partenaire ${partnerId}.`,
  });

  catalogMemoryState.unshift(newItem);
  notifyLocalListeners();
  return newItem;
}

export async function updatePartnerCatalogItem(params: {
  actor: UserProfile;
  catalogId: string;
  updates: {
    title: string;
    description?: string;
    priceFcfa: number;
    priceLabel?: string;
    category?: string;
    isActive: boolean;
    imageUrl?: string;
  };
}): Promise<PartnerCatalogItem> {
  const { actor, catalogId, updates } = params;
  const existingIdx = catalogMemoryState.findIndex((c) => c.id === catalogId);
  let current = existingIdx >= 0 ? catalogMemoryState[existingIdx] : undefined;

  if (!current) {
    try {
      const snap = await getDoc(doc(db, 'partnerCatalogs', catalogId));
      if (snap.exists()) {
        current = snap.data() as PartnerCatalogItem;
      }
    } catch {
      // Ignorer
    }
  }

  if (!current) {
    throw new Error('Article de catalogue introuvable.');
  }

  if (actor.role !== 'admin' && (actor.role !== 'partner' || actor.uid !== current.partnerId)) {
    throw new Error('Accès refusé : vous ne pouvez modifier que vos propres articles.');
  }

  const cleanTitle = updates.title.trim().slice(0, 120);
  if (!cleanTitle) {
    throw new Error('Le titre est obligatoire.');
  }

  const cleanPrice = Number.isFinite(updates.priceFcfa) ? Math.max(0, Math.round(updates.priceFcfa)) : 0;
  const cleanImageUrl = updates.imageUrl?.trim() ? updates.imageUrl.trim().slice(0, 500) : undefined;
  if (cleanImageUrl && !cleanImageUrl.startsWith('https://')) {
    throw new Error('L’URL de l’image doit commencer par https://.');
  }
  const now = new Date().toISOString();

  const updated: PartnerCatalogItem = stripUndefined<PartnerCatalogItem>({
    ...current,
    title: cleanTitle,
    description: updates.description?.trim() ? updates.description.trim().slice(0, 600) : undefined,
    priceFcfa: cleanPrice,
    priceLabel: updates.priceLabel?.trim() ? updates.priceLabel.trim().slice(0, 100) : undefined,
    category: updates.category?.trim() ? updates.category.trim().slice(0, 80) : undefined,
    isActive: updates.isActive,
    imageUrl: cleanImageUrl,
    updatedAt: now,
  });

  try {
    await setDoc(doc(db, 'partnerCatalogs', catalogId), updated);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `partnerCatalogs/${catalogId}`);
  }

  if (existingIdx >= 0) {
    catalogMemoryState[existingIdx] = updated;
  } else {
    catalogMemoryState.unshift(updated);
  }
  notifyLocalListeners();
  return updated;
}

export async function deletePartnerCatalogItem(actor: UserProfile, catalogId: string): Promise<void> {
  let target = catalogMemoryState.find((c) => c.id === catalogId);
  if (!target) {
    try {
      const snap = await getDoc(doc(db, 'partnerCatalogs', catalogId));
      if (snap.exists()) {
        target = snap.data() as PartnerCatalogItem;
      }
    } catch {
      // Ignorer
    }
  }

  if (!target) {
    throw new Error('Article de catalogue introuvable.');
  }

  if (actor.role !== 'admin' && (actor.role !== 'partner' || actor.uid !== target.partnerId)) {
    throw new Error('Accès refusé : vous ne pouvez supprimer que vos propres articles.');
  }

  try {
    await deleteDoc(doc(db, 'partnerCatalogs', catalogId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `partnerCatalogs/${catalogId}`);
  }

  for (let i = catalogMemoryState.length - 1; i >= 0; i--) {
    if (catalogMemoryState[i].id === catalogId) {
      catalogMemoryState.splice(i, 1);
    }
  }
  notifyLocalListeners();
}

// =============================================================================
// REVIEWS
// =============================================================================

export function getReviewsForPartner(partnerId: string, pageSize = 10): Review[] {
  return memoryState.reviews
    .filter((r) => r.partnerId === partnerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, pageSize);
}

export function getReviewsForClient(clientId: string): Review[] {
  return memoryState.reviews
    .filter((r) => r.clientId === clientId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function subscribeReviews(callback: (reviews: Review[]) => void): () => void {
  return onSnapshot(
    collection(db, 'reviews'),
    (snap) => {
      memoryState.reviews = snap.docs.map((d) => d.data() as Review);
      callback(memoryState.reviews);
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /reviews :', err);
      callback(memoryState.reviews);
    }
  );
}

export function subscribeReviewsForPartner(
  partnerId: string,
  callback: (reviews: Review[]) => void
): () => void {
  if (!partnerId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'reviews'), where('partnerId', '==', partnerId));
  return onSnapshot(
    q,
    (snap) => {
      const incoming = snap.docs.map((d) => d.data() as Review);
      const others = memoryState.reviews.filter((r) => r.partnerId !== partnerId);
      memoryState.reviews = [...incoming, ...others].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      callback(getReviewsForPartner(partnerId, 100));
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /reviews partenaire :', err);
      callback(getReviewsForPartner(partnerId, 100));
    }
  );
}

export function formatAbbreviatedReviewerName(rawName: string): string {
  const trimmed = (rawName || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'Client MS-Bukata';
  const parts = trimmed.split(' ');
  if (parts.length === 1) {
    return parts[0].slice(0, 100);
  }
  const firstName = parts[0];
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  if (!lastInitial) return firstName.slice(0, 100);
  return `${firstName} ${lastInitial}.`.slice(0, 100);
}

export async function submitClientReview(params: {
  client: UserProfile;
  requestId: string;
  rating: number;
  comment: string;
}): Promise<Review> {
  const { client, requestId, rating, comment } = params;

  let reqIdx = memoryState.requests.findIndex((r) => r.id === requestId);
  let req = reqIdx !== -1 ? memoryState.requests[reqIdx] : undefined;

  if (!req) {
    try {
      const reqSnap = await getDoc(doc(db, 'requests', requestId));
      if (reqSnap.exists()) {
        req = reqSnap.data() as ServiceRequest;
        memoryState.requests = [req, ...memoryState.requests.filter((r) => r.id !== requestId)];
        reqIdx = 0;
      }
    } catch {
      // Handled below
    }
  }

  const authUid = auth.currentUser?.uid || client.uid;
  if (!req) throw new Error('Demande introuvable.');
  if (req.clientId !== authUid && req.clientId !== client.uid) {
    throw new Error('Accès refusé : vous ne pouvez évaluer que vos propres interventions.');
  }
  if (req.status !== 'terminee') {
    throw new Error('Vous pourrez évaluer cette prestation dès que l’intervention sera marquée terminée.');
  }
  if (req.hasReview) {
    throw new Error('Vous avez déjà publié une évaluation pour cette intervention.');
  }

  const cleanComment = comment.trim().slice(0, 600);
  if (!cleanComment) {
    throw new Error('Veuillez ajouter un commentaire pour publier votre évaluation.');
  }
  const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
  const safeClientName = formatAbbreviatedReviewerName(client.fullName);

  const now = new Date().toISOString();
  const review: Review = {
    id: requestId,
    requestId,
    clientId: authUid,
    clientName: safeClientName,
    partnerId: req.partnerId,
    verticalId: req.verticalId,
    rating: safeRating,
    comment: cleanComment,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'reviews', requestId), review);
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `reviews/${requestId}`);
  }

  try {
    await updateDoc(doc(db, 'requests', requestId), { hasReview: true, updatedAt: now });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  memoryState.reviews.unshift(review);
  if (reqIdx !== -1) {
    memoryState.requests[reqIdx] = { ...req, hasReview: true, updatedAt: now };
  }

  // Marquer comme lues les notifications client liées à l'évaluation de cette demande
  const matchingClientNotifs = memoryState.notifications.filter(
    (n) => n.recipientId === client.uid && n.requestId === requestId && !n.read
  );
  if (matchingClientNotifs.length > 0) {
    memoryState.notifications = memoryState.notifications.map((n) =>
      n.recipientId === client.uid && n.requestId === requestId ? { ...n, read: true } : n
    );
    for (const notif of matchingClientNotifs) {
      updateDoc(doc(db, 'notifications', notif.id), { read: true }).catch(() => {});
    }
  }

  // Notifier le prestataire qu'un nouvel avis client a été publié
  const senderUid = auth.currentUser?.uid || client.uid;
  const partnerNotifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-rev`;
  const partnerNotif: AppNotification = {
    id: partnerNotifId,
    recipientId: req.partnerId,
    senderId: senderUid,
    requestId,
    title: `Nouvel avis client · ${safeRating}/5 ★`.slice(0, 120),
    message: `${safeClientName} a noté votre intervention #${requestId} (${safeRating}/5) : "${cleanComment.slice(0, 220)}"`.slice(0, 500),
    read: false,
    createdAt: now,
  };
  try {
    await setDoc(doc(db, 'notifications', partnerNotifId), partnerNotif);
    memoryState.notifications.unshift(partnerNotif);
  } catch {
    // Non bloquant
  }

  notifyLocalListeners();
  return review;
}

// =============================================================================
// SERVICE REQUESTS
// =============================================================================

export function getRequestsForUser(
  user: UserProfile,
  options?: { statusFilter?: RequestStatus | 'all'; pageSize?: number }
): ServiceRequest[] {
  const limitCount = options?.pageSize || 50;

  let list = memoryState.requests;
  if (user.role === 'client') {
    list = list.filter((r) => r.clientId === user.uid);
  } else if (user.role === 'partner') {
    list = list.filter((r) => r.partnerId === user.uid);
  }

  if (options?.statusFilter && options.statusFilter !== 'all') {
    list = list.filter((r) => r.status === options.statusFilter);
  }

  return [...list]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limitCount);
}

export function subscribeRequestsForUser(
  user: UserProfile,
  callback: (requests: ServiceRequest[]) => void,
  pageSize = 200
): () => void {
  let q;
  if (user.role === 'client') {
    q = query(collection(db, 'requests'), where('clientId', '==', user.uid));
  } else if (user.role === 'partner') {
    q = query(collection(db, 'requests'), where('partnerId', '==', user.uid));
  } else {
    q = collection(db, 'requests');
  }

  return onSnapshot(
    q,
    (snap) => {
      const incoming = snap.docs.map((d) => d.data() as ServiceRequest);
      const map = new Map<string, ServiceRequest>();
      memoryState.requests.forEach((r) => map.set(r.id, r));
      incoming.forEach((r) => map.set(r.id, r));
      memoryState.requests = Array.from(map.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );

      callback(getRequestsForUser(user, { pageSize }));
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /requests :', err);
      callback(getRequestsForUser(user, { pageSize }));
    }
  );
}

export async function createServiceRequest(params: {
  client: UserProfile;
  partnerId: string;
  verticalId: VerticalId;
  description: string;
  urgency: UrgencyLevel;
  niameyZone: string;
}): Promise<ServiceRequest> {
  const { client, partnerId, verticalId, description, urgency, niameyZone } = params;

  if (client.role !== 'client') {
    throw new Error('Accès refusé (firestore.rules) : seuls les comptes client peuvent créer une demande.');
  }
  if (description.trim().length < 10) {
    throw new Error('Validation refusée : la description doit contenir au moins 10 caractères.');
  }

  let partner = memoryState.partnerPublic.find((p) => p.uid === partnerId);
  if (!partner) {
    try {
      const pSnap = await getDoc(doc(db, 'partnerPublic', partnerId));
      if (pSnap.exists()) {
        partner = normalizePartnerPublicDoc(pSnap.id, pSnap.data() as Record<string, unknown>);
        upsertPartnerPublicInCache(partner);
      }
    } catch {
      // Fallback handled below
    }
  }
  if (!partner || partner.status !== 'actif') {
    throw new Error('Validation refusée (firestore.rules) : le partenaire sélectionné n’est pas actif.');
  }

  const now = new Date().toISOString();
  const requestId = `req-${Date.now().toString().slice(-6)}`;
  const newReq: ServiceRequest = {
    id: requestId,
    clientId: client.uid,
    clientName: client.fullName,
    clientPhone: client.phone,
    partnerId: partner.uid,
    partnerName: partner.businessName,
    partnerBusinessName: partner.businessName,
    partnerPhone: UNSET_PHONE_PLACEHOLDER,
    verticalId,
    description: description.trim(),
    urgency,
    niameyZone,
    status: 'en_attente',
    createdAt: now,
    updatedAt: now,
    acceptedAt: null,
    startedAt: null,
    completedAt: null,
    declaredAmount: null,
    commissionRate: null,
    commissionAmount: null,
    commissionPaid: false,
    commissionPaidAt: null,
    hasReview: false,
  };

  const serviceTitle =
    memoryState.services.find((s) => s.id === verticalId)?.shortTitle ||
    memoryState.services.find((s) => s.id === verticalId)?.title ||
    verticalId;

  const uniqueSuffix = Math.random().toString(36).slice(2, 6);
  const partnerNotifId = `notif-${Date.now()}-${uniqueSuffix}-partner`;
  const partnerNotif: AppNotification = {
    id: partnerNotifId,
    recipientId: partner.uid,
    senderId: client.uid,
    requestId: newReq.id,
    title: `Nouvelle demande (${niameyZone})`.slice(0, 120),
    message: `${client.fullName} a envoyé une demande ${urgency} : "${description.trim().slice(0, 120)}"`.slice(0, 500),
    whatsappPhone: (client.phone || '').slice(0, 20),
    whatsappPreFilledText: `Bonjour ${client.fullName}, ici ${partner.businessName} via MS-Bukata concernant votre demande #${newReq.id}.`.slice(0, 500),
    read: false,
    createdAt: now,
  };

  const adminNotifId = `notif-${Date.now()}-${uniqueSuffix}-admin`;
  const adminNotif: AppNotification = {
    id: adminNotifId,
    recipientId: 'admins',
    senderId: client.uid,
    requestId: newReq.id,
    title: `Demande #${newReq.id} · ${serviceTitle} (${niameyZone})`.slice(0, 120),
    message: `${client.fullName} (+${client.phone}) · Urgence ${urgency.toUpperCase()} · Prestataire : ${partner.businessName}. "${description.trim()}"`.slice(0, 500),
    whatsappPreFilledText: getAdminToPartnerNewRequestAlertText(newReq, serviceTitle).slice(0, 500),
    read: false,
    createdAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'requests', newReq.id), newReq);
    batch.set(doc(db, 'notifications', partnerNotifId), partnerNotif);
    batch.set(doc(db, 'notifications', adminNotifId), adminNotif);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `requests/${newReq.id}`);
  }

  memoryState.requests.unshift(newReq);
  memoryState.notifications.unshift(adminNotif, partnerNotif);
  notifyLocalListeners();

  await createLogEntry({
    action: 'CREATION_DEMANDE',
    actorUid: client.uid,
    actorName: client.fullName,
    actorRole: client.role,
    targetCollection: 'requests',
    targetId: newReq.id,
    details: `Demande #${newReq.id} créée par ${client.fullName} pour ${partner.businessName} (${newReq.verticalId}, urgence: ${urgency}).`,
    metadata: { requestId: newReq.id, partnerId: partner.uid, verticalId: newReq.verticalId, urgency },
  });

  return newReq;
}

export async function cancelRequestByClient(
  client: UserProfile,
  requestId: string
): Promise<ServiceRequest> {
  const idx = memoryState.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const current = memoryState.requests[idx];

  if (current.clientId !== client.uid) {
    throw new Error('Accès refusé (firestore.rules) : vous ne pouvez annuler que vos propres demandes.');
  }
  if (current.status !== 'en_attente') {
    throw new Error('Transition refusée : statut déjà changé.');
  }

  const now = new Date().toISOString();
  const updated: ServiceRequest = {
    ...current,
    status: 'annulee',
    updatedAt: now,
  };

  try {
    await updateDoc(doc(db, 'requests', requestId), { status: 'annulee', updatedAt: now });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  memoryState.requests[idx] = updated;
  notifyLocalListeners();

  await createLogEntry({
    action: 'STATUT_DEMANDE_ANNULEE',
    actorUid: client.uid,
    actorName: client.fullName,
    actorRole: 'client',
    targetCollection: 'requests',
    targetId: requestId,
    details: `Demande #${requestId} annulée par le client ${client.fullName}.`,
  });

  return updated;
}

export async function updateRequestStatusByPartner(
  partnerUser: UserProfile,
  requestId: string,
  nextStatus: 'acceptee' | 'refusee' | 'en_cours'
): Promise<ServiceRequest> {
  if (partnerUser.role !== 'partner') {
    throw new Error('Accès refusé : action réservée au partenaire assigné.');
  }

  const idx = memoryState.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const current = memoryState.requests[idx];

  if (current.partnerId !== partnerUser.uid) {
    throw new Error('Accès refusé : cette demande est assignée à un autre partenaire.');
  }

  if ((nextStatus === 'acceptee' || nextStatus === 'refusee') && current.status !== 'en_attente') {
    throw new Error(`Transition refusée : une demande "${current.status}" ne peut plus être acceptée ou refusée.`);
  }

  if (nextStatus === 'en_cours' && current.status !== 'acceptee') {
    throw new Error('Transition refusée : vous devez d’abord accepter la demande avant de la démarrer.');
  }

  let resolvedPartnerPhone = current.partnerPhone;
  if (nextStatus === 'acceptee') {
    let partnerProfile = memoryState.partners.find((p) => p.uid === partnerUser.uid) || null;
    if (!partnerProfile) {
      try {
        const pSnap = await getDocFromServer(doc(db, 'partners', partnerUser.uid)).catch(() =>
          getDoc(doc(db, 'partners', partnerUser.uid))
        );
        if (pSnap.exists()) {
          partnerProfile = normalizePartnerDoc(pSnap.id, pSnap.data() as Record<string, unknown>);
          upsertPartnerPrivateInCache(partnerProfile);
        }
      } catch {
        // Fallback below
      }
    }
    if (!partnerProfile || !partnerProfile.phone || partnerProfile.phone.length < 8) {
      throw new Error(
        'Votre fiche partenaire ne contient pas de numéro de téléphone valide pour accepter la demande.'
      );
    }
    resolvedPartnerPhone = partnerProfile.phone;
  }

  const now = new Date().toISOString();
  const updated: ServiceRequest = {
    ...current,
    status: nextStatus,
    updatedAt: now,
    acceptedAt: nextStatus === 'acceptee' ? now : current.acceptedAt ?? null,
    startedAt: nextStatus === 'en_cours' ? now : current.startedAt ?? null,
    partnerPhone: resolvedPartnerPhone,
  };

  try {
    const updatePayload: Record<string, unknown> = {
      status: updated.status,
      updatedAt: updated.updatedAt,
      acceptedAt: updated.acceptedAt ?? null,
      startedAt: updated.startedAt ?? null,
    };
    if (nextStatus === 'acceptee') {
      updatePayload.partnerPhone = resolvedPartnerPhone;
    }
    await updateDoc(doc(db, 'requests', requestId), updatePayload);
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  memoryState.requests[idx] = updated;
  notifyLocalListeners();

  await createLogEntry({
    action: `STATUT_DEMANDE_${nextStatus.toUpperCase()}`,
    actorUid: partnerUser.uid,
    actorName: partnerUser.fullName,
    actorRole: 'partner',
    targetCollection: 'requests',
    targetId: requestId,
    details: `Demande #${requestId} passée au statut "${nextStatus}" par le partenaire ${partnerUser.fullName}.`,
    metadata: { nextStatus, previousStatus: current.status },
  });

  return updated;
}

export async function completeRequestWithDeclaredAmount(params: {
  partnerUser: UserProfile;
  requestId: string;
  declaredAmountFcfa: number;
  overrideRateForTest?: number;
  overrideCommissionForTest?: number;
}): Promise<ServiceRequest> {
  const {
    partnerUser,
    requestId,
    declaredAmountFcfa,
    overrideRateForTest,
    overrideCommissionForTest,
  } = params;

  const idx = memoryState.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const current = memoryState.requests[idx];
  const partnerProfile = memoryState.partners.find((p) => p.uid === partnerUser.uid);
  const settings = memoryState.commissionSettings;

  let snapshotRate = settings.it_services.defaultRate;
  if (current.verticalId === 'it_services') {
    snapshotRate = settings.it_services.defaultRate;
  } else if (current.verticalId === 'tutoring') {
    snapshotRate = settings.tutoring.defaultRate;
  } else if (current.verticalId === 'electrical') {
    snapshotRate = partnerProfile?.customCommissionRate ?? settings.electrical.defaultRate;
  } else {
    snapshotRate = partnerProfile?.customCommissionRate ?? 10;
  }

  const finalRate = overrideRateForTest !== undefined ? overrideRateForTest : snapshotRate;
  const finalCommission =
    overrideCommissionForTest !== undefined
      ? overrideCommissionForTest
      : calculateCommissionFcfa(declaredAmountFcfa, finalRate);

  const ruleCheck = validateClosureSecurityRules({
    actorUid: partnerUser.uid,
    actorRole: partnerUser.role,
    request: current,
    partner: partnerProfile,
    declaredAmount: declaredAmountFcfa,
    commissionRate: finalRate,
    commissionAmount: finalCommission,
    settings,
  });

  if (!ruleCheck.allowed) {
    throw new Error(ruleCheck.reason);
  }

  const now = new Date().toISOString();
  const updated: ServiceRequest = {
    ...current,
    status: 'terminee',
    declaredAmount: declaredAmountFcfa,
    commissionRate: finalRate,
    commissionAmount: finalCommission,
    commissionPaid: false,
    completedAt: now,
    updatedAt: now,
  };

  const serviceTitle =
    memoryState.services.find((s) => s.id === current.verticalId)?.shortTitle ||
    memoryState.services.find((s) => s.id === current.verticalId)?.title ||
    current.verticalId;

  const senderUid = auth.currentUser?.uid || partnerUser.uid;
  const clientNotifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-eval`;
  const clientNotif: AppNotification = {
    id: clientNotifId,
    recipientId: current.clientId,
    senderId: senderUid,
    requestId,
    title: `Intervention terminée · Évaluez ${current.partnerBusinessName}`.slice(0, 120),
    message: `Votre intervention #${requestId} (${serviceTitle}) est terminée (${declaredAmountFcfa.toLocaleString('fr-FR')} FCFA). Cliquez pour noter la prestation et laisser votre avis.`.slice(0, 500),
    read: false,
    createdAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'requests', requestId), {
      status: 'terminee',
      declaredAmount: declaredAmountFcfa,
      commissionRate: finalRate,
      commissionAmount: finalCommission,
      commissionPaid: false,
      completedAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'notifications', clientNotifId), clientNotif);
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  memoryState.requests[idx] = updated;
  memoryState.notifications.unshift(clientNotif);
  notifyLocalListeners();

  await createLogEntry({
    action: 'STATUT_DEMANDE_TERMINEE',
    actorUid: partnerUser.uid,
    actorName: partnerUser.fullName,
    actorRole: 'partner',
    targetCollection: 'requests',
    targetId: requestId,
    details: `Demande #${requestId} déclarée terminée : montant ${declaredAmountFcfa.toLocaleString('fr-FR')} FCFA, commission ${finalCommission.toLocaleString('fr-FR')} FCFA (${finalRate}%).`,
    metadata: { declaredAmountFcfa, finalCommission, finalRate },
  });

  return updated;
}

export async function markCommissionPaidByAdmin(
  adminUser: UserProfile,
  requestId: string
): Promise<ServiceRequest> {
  if (adminUser.role !== 'admin') {
    throw new Error('Accès réservé à l’administrateur.');
  }

  const idx = memoryState.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const req = memoryState.requests[idx];

  const now = new Date().toISOString();
  const updated: ServiceRequest = {
    ...req,
    commissionPaid: true,
    commissionPaidAt: now,
    updatedAt: now,
  };

  try {
    await updateDoc(doc(db, 'requests', requestId), {
      commissionPaid: true,
      commissionPaidAt: now,
      updatedAt: now,
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'MARK_COMMISSION_PAID',
    targetCollection: 'requests',
    targetId: requestId,
    details: `Commission de ${req.commissionAmount || 0} FCFA marquée réglée.`,
  });

  await createLogEntry({
    action: 'REGLEMENT_COMMISSION_VALIDE',
    actorUid: adminUser.uid,
    actorName: adminUser.fullName,
    actorRole: 'admin',
    targetCollection: 'requests',
    targetId: requestId,
    details: `Commission de ${(req.commissionAmount || 0).toLocaleString('fr-FR')} FCFA pour la demande #${requestId} validée réglée par l'administrateur.`,
    metadata: { requestId, commissionAmount: req.commissionAmount },
  });

  memoryState.requests[idx] = updated;
  notifyLocalListeners();
  return updated;
}

export async function markAllPartnerCommissionsPaidByAdmin(
  adminUser: UserProfile,
  partnerId: string
): Promise<number> {
  if (adminUser.role !== 'admin') {
    throw new Error('Accès réservé à l’administrateur.');
  }

  const now = new Date().toISOString();
  let count = 0;

  for (let i = 0; i < memoryState.requests.length; i++) {
    const req = memoryState.requests[i];
    if (req.partnerId === partnerId && req.status === 'terminee' && !req.commissionPaid) {
      count += 1;
      memoryState.requests[i] = {
        ...req,
        commissionPaid: true,
        commissionPaidAt: now,
        updatedAt: now,
      };
      try {
        await updateDoc(doc(db, 'requests', req.id), {
          commissionPaid: true,
          commissionPaidAt: now,
          updatedAt: now,
        });
      } catch (e) {
        console.warn('Update commission Firestore note:', e);
      }
    }
  }

  if (count > 0) {
    await recordAuditLog({
      actor: adminUser,
      action: 'MARK_ALL_PARTNER_COMMISSIONS_PAID',
      targetCollection: 'partners',
      targetId: partnerId,
      details: `${count} commission(s) marquée(s) comme réglée(s).`,
    });
  }

  notifyLocalListeners();
  return count;
}

export async function confirmCommissionPaidByPartner(
  partnerUser: UserProfile,
  requestId: string
): Promise<ServiceRequest> {
  if (partnerUser.role !== 'partner') {
    throw new Error('Action réservée au compte partenaire.');
  }

  let idx = memoryState.requests.findIndex((r) => r.id === requestId);
  let req = idx !== -1 ? memoryState.requests[idx] : undefined;

  if (!req) {
    try {
      const snap = await getDoc(doc(db, 'requests', requestId));
      if (snap.exists()) {
        req = snap.data() as ServiceRequest;
        memoryState.requests = [req, ...memoryState.requests.filter((r) => r.id !== requestId)];
        idx = 0;
      }
    } catch {
      // Handled below
    }
  }

  if (!req) throw new Error('Intervention introuvable.');
  if (req.partnerId !== partnerUser.uid) {
    throw new Error('Accès refusé : cette intervention ne vous est pas assignée.');
  }
  if (req.status !== 'terminee') {
    throw new Error('Le règlement ne peut être confirmé que pour une intervention terminée.');
  }
  if (req.commissionPaid) {
    return req;
  }

  const now = new Date().toISOString();
  const updated: ServiceRequest = {
    ...req,
    commissionPaid: true,
    commissionPaidAt: now,
    updatedAt: now,
  };

  try {
    await updateDoc(doc(db, 'requests', requestId), {
      commissionPaid: true,
      commissionPaidAt: now,
      updatedAt: now,
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  if (idx !== -1) {
    memoryState.requests[idx] = updated;
  }

  const senderUid = auth.currentUser?.uid || partnerUser.uid;
  const adminNotifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-settle`;
  const adminNotif: AppNotification = {
    id: adminNotifId,
    recipientId: 'admins',
    senderId: senderUid,
    requestId,
    title: `Règlement confirmé · #${requestId}`.slice(0, 120),
    message: `${req.partnerBusinessName} a confirmé le règlement de la commission (${(req.commissionAmount || 0).toLocaleString('fr-FR')} FCFA) pour l’intervention #${requestId}.`.slice(0, 500),
    read: false,
    createdAt: now,
  };
  try {
    await setDoc(doc(db, 'notifications', adminNotifId), adminNotif);
    memoryState.notifications.unshift(adminNotif);
  } catch {
    // Non bloquant
  }

  notifyLocalListeners();

  await createLogEntry({
    action: 'REGLEMENT_COMMISSION_PARTENAIRE',
    actorUid: partnerUser.uid,
    actorName: partnerUser.fullName,
    actorRole: 'partner',
    targetCollection: 'requests',
    targetId: requestId,
    details: `${req.partnerBusinessName} a confirmé le règlement de ${(req.commissionAmount || 0).toLocaleString('fr-FR')} FCFA pour la demande #${requestId}.`,
    metadata: { requestId, commissionAmount: req.commissionAmount },
  });

  return updated;
}

export async function confirmAllPartnerCommissionsPaidByPartner(
  partnerUser: UserProfile
): Promise<{ count: number; totalFcfa: number }> {
  if (partnerUser.role !== 'partner') {
    throw new Error('Action réservée au compte partenaire.');
  }

  const targets = memoryState.requests.filter(
    (r) => r.partnerId === partnerUser.uid && r.status === 'terminee' && !r.commissionPaid
  );
  if (targets.length === 0) {
    return { count: 0, totalFcfa: 0 };
  }

  const now = new Date().toISOString();
  let count = 0;
  let totalFcfa = 0;

  for (const target of targets) {
    try {
      await updateDoc(doc(db, 'requests', target.id), {
        commissionPaid: true,
        commissionPaidAt: now,
        updatedAt: now,
      });
      count += 1;
      totalFcfa += target.commissionAmount || 0;
      const idx = memoryState.requests.findIndex((r) => r.id === target.id);
      if (idx !== -1) {
        memoryState.requests[idx] = {
          ...memoryState.requests[idx],
          commissionPaid: true,
          commissionPaidAt: now,
          updatedAt: now,
        };
      }
    } catch (e) {
      if (count === 0) {
        handleFirestoreError(e, OperationType.UPDATE, `requests/${target.id}`);
      }
    }
  }

  if (count > 0) {
    const businessName = targets[0].partnerBusinessName || partnerUser.fullName;
    const senderUid = auth.currentUser?.uid || partnerUser.uid;
    const adminNotifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-settleall`;
    const adminNotif: AppNotification = {
      id: adminNotifId,
      recipientId: 'admins',
      senderId: senderUid,
      requestId: targets[0].id,
      title: `Règlement groupé confirmé · ${businessName}`.slice(0, 120),
      message: `${businessName} a confirmé le règlement de ${count} commission(s) pour un total de ${totalFcfa.toLocaleString('fr-FR')} FCFA.`.slice(0, 500),
      read: false,
      createdAt: now,
    };
    try {
      await setDoc(doc(db, 'notifications', adminNotifId), adminNotif);
      memoryState.notifications.unshift(adminNotif);
    } catch {
      // Non bloquant
    }

    await createLogEntry({
      action: 'REGLEMENT_GROUPE_PARTENAIRE',
      actorUid: partnerUser.uid,
      actorName: partnerUser.fullName,
      actorRole: 'partner',
      targetCollection: 'partners',
      targetId: partnerUser.uid,
      details: `${businessName} a confirmé le règlement de ${count} commission(s) (${totalFcfa.toLocaleString('fr-FR')} FCFA).`,
      metadata: { count, totalFcfa },
    });
  }

  notifyLocalListeners();
  return { count, totalFcfa };
}

// =============================================================================
// DISPUTES (LITIGES)
// =============================================================================

export function getDisputesForUser(user: UserProfile): Dispute[] {
  if (user.role === 'admin') {
    return [...memoryState.disputes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return memoryState.disputes
    .filter((d) => d.clientId === user.uid || d.partnerId === user.uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function subscribeDisputesForUser(
  user: UserProfile,
  callback: (disputes: Dispute[]) => void
): () => void {
  if (!auth.currentUser) {
    callback(getDisputesForUser(user));
    return () => {};
  }

  let q;
  if (user.role === 'client') {
    q = query(collection(db, 'disputes'), where('clientId', '==', user.uid));
  } else if (user.role === 'partner') {
    q = query(collection(db, 'disputes'), where('partnerId', '==', user.uid));
  } else {
    q = collection(db, 'disputes');
  }

  return onSnapshot(
    q,
    (snap) => {
      const incoming = snap.docs.map((d) => d.data() as Dispute);
      const map = new Map<string, Dispute>();
      memoryState.disputes.forEach((d) => map.set(d.id, d));
      incoming.forEach((d) => map.set(d.id, d));
      memoryState.disputes = Array.from(map.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      callback(getDisputesForUser(user));
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /disputes :', err);
      callback(getDisputesForUser(user));
    }
  );
}

export async function createDispute(params: {
  actor: UserProfile;
  requestId: string;
  reason: string;
}): Promise<Dispute> {
  const { actor, requestId, reason } = params;
  const req = memoryState.requests.find((r) => r.id === requestId);
  if (!req) throw new Error('Demande associée introuvable.');

  const cleanReason = reason.trim().slice(0, 1000);
  if (cleanReason.length < 3) {
    throw new Error('Veuillez décrire le motif du litige (au moins 3 caractères).');
  }

  const now = new Date().toISOString();
  const dispute: Dispute = {
    id: `disp-${Date.now().toString().slice(-5)}`,
    requestId: req.id,
    clientId: req.clientId,
    clientName: req.clientName.slice(0, 100),
    partnerId: req.partnerId,
    partnerName: (
      req.partnerName && req.partnerName !== req.partnerBusinessName
        ? `${req.partnerBusinessName} (${req.partnerName})`
        : req.partnerBusinessName
    ).slice(0, 100),
    openedByUid: actor.uid,
    openedByRole: actor.role === 'partner' ? 'partner' : 'client',
    reason: cleanReason,
    status: 'ouvert',
    createdAt: now,
    resolvedAt: null,
  };

  try {
    await setDoc(doc(db, 'disputes', dispute.id), dispute);
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `disputes/${dispute.id}`);
  }

  memoryState.disputes.unshift(dispute);
  notifyLocalListeners();
  return dispute;
}

export async function resolveDisputeByAdmin(params: {
  adminUser: UserProfile;
  disputeId: string;
  status: DisputeStatus;
  adminResolutionNote: string;
}): Promise<Dispute> {
  const { adminUser, disputeId, status, adminResolutionNote } = params;
  if (adminUser.role !== 'admin') {
    throw new Error('Accès réservé à l’administrateur.');
  }

  const idx = memoryState.disputes.findIndex((d) => d.id === disputeId);
  if (idx === -1) throw new Error('Litige introuvable.');

  const now = new Date().toISOString();
  const updated: Dispute = {
    ...memoryState.disputes[idx],
    status,
    adminResolutionNote: adminResolutionNote.trim(),
    resolvedAt: status.startsWith('resolu') ? now : null,
  };

  try {
    await updateDoc(doc(db, 'disputes', disputeId), {
      status,
      adminResolutionNote: updated.adminResolutionNote,
      resolvedAt: updated.resolvedAt,
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `disputes/${disputeId}`);
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'RESOLVE_DISPUTE',
    targetCollection: 'disputes',
    targetId: disputeId,
    details: `Litige #${disputeId} arbitré : ${status}.`,
  });

  memoryState.disputes[idx] = updated;
  notifyLocalListeners();
  return updated;
}

// =============================================================================
// NOTIFICATIONS
// =============================================================================

export function getNotificationsForUser(
  uid: string,
  includeAdminBroadcast = false
): AppNotification[] {
  return memoryState.notifications
    .filter(
      (n) =>
        n.recipientId === uid || (includeAdminBroadcast && n.recipientId === 'admins')
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, includeAdminBroadcast ? 40 : 20);
}

export function subscribeNotificationsForUser(
  uid: string,
  callback: (notifications: AppNotification[]) => void,
  includeAdminBroadcast = false
): () => void {
  if (!auth.currentUser) {
    callback([]);
    return () => {};
  }
  const q = includeAdminBroadcast
    ? query(collection(db, 'notifications'), where('recipientId', 'in', [uid, 'admins']))
    : query(collection(db, 'notifications'), where('recipientId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const incoming = snap.docs.map((d) => d.data() as AppNotification);
      const others = memoryState.notifications.filter(
        (n) =>
          n.recipientId !== uid && !(includeAdminBroadcast && n.recipientId === 'admins')
      );
      memoryState.notifications = [...incoming, ...others];
      callback(getNotificationsForUser(uid, includeAdminBroadcast));
    },
    (err) => {
      console.warn('Abonnement Firestore /notifications :', err);
      callback(getNotificationsForUser(uid, includeAdminBroadcast));
    }
  );
}

export async function markNotificationRead(
  uid: string,
  notificationId: string,
  includeAdminBroadcast = false
): Promise<void> {
  memoryState.notifications = memoryState.notifications.map((n) =>
    n.id === notificationId &&
    (n.recipientId === uid || (includeAdminBroadcast && n.recipientId === 'admins'))
      ? { ...n, read: true }
      : n
  );

  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (e) {
    console.warn('Note notification update Firestore:', e);
  }

  notifyLocalListeners();
}

export async function markAllNotificationsRead(
  uid: string,
  includeAdminBroadcast = false
): Promise<void> {
  const unread = memoryState.notifications.filter(
    (n) =>
      (n.recipientId === uid || (includeAdminBroadcast && n.recipientId === 'admins')) &&
      !n.read
  );
  memoryState.notifications = memoryState.notifications.map((n) =>
    n.recipientId === uid || (includeAdminBroadcast && n.recipientId === 'admins')
      ? { ...n, read: true }
      : n
  );

  for (const n of unread) {
    try {
      await updateDoc(doc(db, 'notifications', n.id), { read: true });
    } catch {
      // Ignorer
    }
  }

  notifyLocalListeners();
}

export async function sendPartnerAlertFromAdmin(params: {
  adminUser: UserProfile;
  request: ServiceRequest;
  customNote?: string;
  notificationIdToMarkRead?: string;
}): Promise<{ notification: AppNotification; whatsappUrl: string | null }> {
  const { adminUser, request, customNote, notificationIdToMarkRead } = params;
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const serviceTitle =
    memoryState.services.find((s) => s.id === request.verticalId)?.shortTitle ||
    memoryState.services.find((s) => s.id === request.verticalId)?.title ||
    request.verticalId;

  const now = new Date().toISOString();
  const notifId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-alert`;
  const trimmedNote = customNote?.trim() || '';
  const bodyParts = [
    `[Admin MS-Bukata] Demande #${request.id} (${serviceTitle}) à ${request.niameyZone}.`,
    `Client : ${request.clientName} (+${request.clientPhone}), urgence ${request.urgency.toUpperCase()}.`,
  ];
  if (trimmedNote) {
    bodyParts.push(`Note : ${trimmedNote}`);
  } else {
    bodyParts.push('Merci de confirmer votre prise en charge rapidement.');
  }

  const alertNotif: AppNotification = {
    id: notifId,
    recipientId: request.partnerId,
    senderId: adminUser.uid,
    requestId: request.id,
    title: `Alerte Admin · Demande #${request.id} (${request.niameyZone})`.slice(0, 120),
    message: bodyParts.join(' ').slice(0, 500),
    whatsappPhone: (request.clientPhone || '').slice(0, 20),
    whatsappPreFilledText: `Bonjour ${request.clientName}, ici ${request.partnerBusinessName} via MS-Bukata concernant votre demande #${request.id}.`.slice(0, 500),
    read: false,
    createdAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'notifications', notifId), alertNotif);
    if (notificationIdToMarkRead) {
      batch.update(doc(db, 'notifications', notificationIdToMarkRead), { read: true });
    }
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `notifications/${notifId}`);
  }

  if (notificationIdToMarkRead) {
    memoryState.notifications = memoryState.notifications.map((n) =>
      n.id === notificationIdToMarkRead ? { ...n, read: true } : n
    );
  }
  memoryState.notifications.unshift(alertNotif);
  notifyLocalListeners();

  await recordAuditLog({
    actor: adminUser,
    action: 'ALERT_PARTNER_REQUEST',
    targetCollection: 'partners',
    targetId: request.partnerId,
    details: `Alerte envoyée au prestataire ${request.partnerBusinessName} pour la demande #${request.id}.`,
  });

  await createLogEntry({
    action: 'ALERTE_PRESTATAIRE_ADMIN',
    actorUid: adminUser.uid,
    actorName: adminUser.fullName,
    actorRole: adminUser.role,
    targetCollection: 'requests',
    targetId: request.id,
    details: `L’administrateur a alerté ${request.partnerBusinessName} pour la demande #${request.id}${trimmedNote ? ` (${trimmedNote.slice(0, 120)})` : ''}.`,
    metadata: {
      requestId: request.id,
      partnerId: request.partnerId,
      notificationId: notifId,
    },
  });

  const fallbackPhone = memoryState.partners.find((p) => p.uid === request.partnerId)?.phone;
  const whatsappUrl = getAdminToPartnerNewRequestAlertWhatsAppUrl(
    request,
    serviceTitle,
    trimmedNote,
    fallbackPhone
  );

  return { notification: alertNotif, whatsappUrl };
}

// =============================================================================
// USERS & PROFILE PERSISTENCE
// =============================================================================

export function getAllUsers(): UserProfile[] {
  return memoryState.users;
}

export function subscribeUsers(callback: (users: UserProfile[]) => void): () => void {
  if (!auth.currentUser) {
    callback(memoryState.users);
    return () => {};
  }
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      memoryState.users = snap.docs.map((d) => d.data() as UserProfile);
      callback(memoryState.users);
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /users :', err);
      callback(memoryState.users);
    }
  );
}

// =============================================================================
// ADMINISTRATORS MANAGEMENT (admins/{uid} & users/{uid})
// =============================================================================

export function getAllAdmins(): AdminRecord[] {
  return [...memoryState.admins].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function subscribeAdmins(callback: (admins: AdminRecord[]) => void): () => void {
  if (!auth.currentUser) {
    callback(getAllAdmins());
    return () => {};
  }
  return onSnapshot(
    collection(db, 'admins'),
    (snap) => {
      memoryState.admins = snap.docs
        .map((d) => d.data() as AdminRecord)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(getAllAdmins());
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /admins :', err);
      callback(getAllAdmins());
    }
  );
}

export async function createAdminByAdmin(params: {
  actor: UserProfile;
  fullName: string;
  phone: string;
  contactEmail?: string;
  tempPassword: string;
}): Promise<AdminRecord> {
  const { actor, fullName, phone, contactEmail, tempPassword } = params;

  if (actor.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }
  if (!fullName.trim()) {
    throw new Error('Le nom complet de l’administrateur est obligatoire.');
  }
  if (tempPassword.trim().length < 6) {
    throw new Error('Le mot de passe temporaire doit contenir au moins 6 caractères.');
  }

  const normalizedPhone = normalizeNigerPhone(phone);
  const syntheticEmail = phoneToSyntheticEmail(normalizedPhone);
  const displayEmail = (contactEmail?.trim() || syntheticEmail).slice(0, 120);

  let newUid = `admin-${Date.now().toString().slice(-6)}`;
  try {
    if (tempPassword.trim().length >= 6) {
      const cred = await createUserWithEmailAndPassword(
        secondaryPartnerAuth,
        syntheticEmail,
        tempPassword.trim()
      );
      newUid = cred.user.uid;
      await firebaseSignOut(secondaryPartnerAuth).catch(() => {});
    }
  } catch (authErr: unknown) {
    console.warn('Création Auth secondaire admin (fallback UID Firestore) :', authErr);
  }

  const now = new Date().toISOString();
  const newUserDoc: UserProfile = stripUndefined<UserProfile>({
    uid: newUid,
    phone: normalizedPhone,
    syntheticEmail,
    recoveryEmail: contactEmail?.trim() || undefined,
    fullName: fullName.trim().slice(0, 100),
    role: 'admin',
    niameyZone: 'Plateau (Commune I)',
    createdAt: now,
  });

  const newAdminDoc: AdminRecord = {
    uid: newUid,
    email: displayEmail,
    fullName: fullName.trim().slice(0, 100),
    role: 'admin',
    createdAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', newUid), newUserDoc);
    batch.set(doc(db, 'admins', newUid), newAdminDoc);
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `admins/${newUid}`);
  }

  await recordAuditLog({
    actor,
    action: 'CREATE_ADMIN',
    targetCollection: 'admins',
    targetId: newUid,
    details: `Compte administrateur "${newAdminDoc.fullName}" (+${normalizedPhone}) créé.`,
  });

  await createLogEntry({
    action: 'CREATION_ADMINISTRATEUR',
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: 'admin',
    targetCollection: 'admins',
    targetId: newUid,
    details: `Compte administrateur "${newAdminDoc.fullName}" (+${normalizedPhone}) créé par ${actor.fullName}.`,
    metadata: { adminId: newUid, email: displayEmail, phone: normalizedPhone },
  });

  memoryState.users = [newUserDoc, ...memoryState.users.filter((u) => u.uid !== newUid)];
  memoryState.admins = [newAdminDoc, ...memoryState.admins.filter((a) => a.uid !== newUid)];
  notifyLocalListeners();
  return newAdminDoc;
}

export async function promoteUserToAdmin(
  actor: UserProfile,
  targetUid: string
): Promise<AdminRecord> {
  if (actor.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  let targetUser = memoryState.users.find((u) => u.uid === targetUid) || null;
  if (!targetUser) {
    const snap = await getDoc(doc(db, 'users', targetUid));
    if (snap.exists()) {
      targetUser = snap.data() as UserProfile;
    }
  }
  if (!targetUser) {
    throw new Error('Utilisateur introuvable dans Firestore.');
  }

  const now = new Date().toISOString();
  const adminDoc: AdminRecord = {
    uid: targetUser.uid,
    email: (targetUser.recoveryEmail || targetUser.syntheticEmail || `${targetUser.uid}@bukata.app`).slice(0, 120),
    fullName: (targetUser.fullName || 'Administrateur MS-Bukata').slice(0, 100),
    role: 'admin',
    createdAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), { role: 'admin' });
    batch.set(doc(db, 'admins', targetUser.uid), adminDoc);
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `admins/${targetUser.uid}`);
  }

  await recordAuditLog({
    actor,
    action: 'PROMOTE_ADMIN',
    targetCollection: 'admins',
    targetId: targetUser.uid,
    details: `Utilisateur "${adminDoc.fullName}" promu administrateur.`,
  });

  await createLogEntry({
    action: 'PROMOTION_ADMINISTRATEUR',
    actorUid: actor.uid,
    actorName: actor.fullName,
    actorRole: 'admin',
    targetCollection: 'admins',
    targetId: targetUser.uid,
    details: `Utilisateur "${adminDoc.fullName}" (${targetUser.phone}) promu administrateur par ${actor.fullName}.`,
    metadata: { targetUid: targetUser.uid, promotedEmail: adminDoc.email },
  });

  const uIdx = memoryState.users.findIndex((u) => u.uid === targetUser.uid);
  if (uIdx >= 0) {
    memoryState.users[uIdx] = { ...memoryState.users[uIdx], role: 'admin' };
  }
  memoryState.admins = [adminDoc, ...memoryState.admins.filter((a) => a.uid !== adminDoc.uid)];
  notifyLocalListeners();
  return adminDoc;
}

export async function updateAdminByAdmin(
  actor: UserProfile,
  adminId: string,
  updates: {
    fullName: string;
    email: string;
    phone?: string;
  }
): Promise<AdminRecord> {
  if (actor.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const idx = memoryState.admins.findIndex((a) => a.uid === adminId);
  if (idx === -1) throw new Error('Compte administrateur introuvable.');
  const current = memoryState.admins[idx];

  const cleanName = updates.fullName.trim().slice(0, 100);
  const cleanEmail = updates.email.trim().slice(0, 120);
  if (!cleanName || !cleanEmail) {
    throw new Error('Le nom et l’adresse e-mail sont obligatoires.');
  }

  const updatedAdmin: AdminRecord = {
    ...current,
    fullName: cleanName,
    email: cleanEmail,
    role: 'admin',
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', adminId), updatedAdmin);

    const userIdx = memoryState.users.findIndex((u) => u.uid === adminId);
    if (userIdx >= 0) {
      const nextPhone = updates.phone?.trim()
        ? normalizeNigerPhone(updates.phone)
        : memoryState.users[userIdx].phone;
      batch.update(doc(db, 'users', adminId), {
        fullName: cleanName,
        recoveryEmail: cleanEmail,
        phone: nextPhone,
      });
      memoryState.users[userIdx] = {
        ...memoryState.users[userIdx],
        fullName: cleanName,
        recoveryEmail: cleanEmail,
        phone: nextPhone,
      };
    }

    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `admins/${adminId}`);
  }

  await recordAuditLog({
    actor,
    action: 'UPDATE_ADMIN',
    targetCollection: 'admins',
    targetId: adminId,
    details: `Compte administrateur "${updatedAdmin.fullName}" mis à jour.`,
  });

  memoryState.admins[idx] = updatedAdmin;
  notifyLocalListeners();
  return updatedAdmin;
}

export async function revokeAdminByAdmin(
  actor: UserProfile,
  adminId: string
): Promise<void> {
  if (actor.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  if (adminId === actor.uid || adminId === auth.currentUser.uid) {
    throw new Error('Sécurité : vous ne pouvez pas révoquer votre propre compte administrateur.');
  }

  const target = memoryState.admins.find((a) => a.uid === adminId);
  if (target && target.email.toLowerCase() === 'mslawali85@gmail.com') {
    throw new Error('Le compte Super Administrateur principal ne peut pas être révoqué.');
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'admins', adminId));

    const userIdx = memoryState.users.findIndex((u) => u.uid === adminId);
    if (userIdx >= 0) {
      batch.update(doc(db, 'users', adminId), { role: 'client' });
      memoryState.users[userIdx] = { ...memoryState.users[userIdx], role: 'client' };
    }
    await batch.commit();
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `admins/${adminId}`);
  }

  await recordAuditLog({
    actor,
    action: 'REVOKE_ADMIN',
    targetCollection: 'admins',
    targetId: adminId,
    details: `Droits administrateur révoqués pour "${target?.fullName || adminId}".`,
  });

  memoryState.admins = memoryState.admins.filter((a) => a.uid !== adminId);
  notifyLocalListeners();
}

export async function deleteClientByAdmin(
  adminUser: UserProfile,
  clientUid: string,
  options?: { deleteAssociatedActivity?: boolean }
): Promise<void> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const cleanUid = clientUid.trim();
  if (!cleanUid) {
    throw new Error('Identifiant client invalide.');
  }
  if (cleanUid === adminUser.uid || cleanUid === auth.currentUser.uid) {
    throw new Error('Sécurité : vous ne pouvez pas supprimer votre propre compte administrateur.');
  }

  let targetUser = memoryState.users.find((u) => u.uid === cleanUid) || null;
  if (!targetUser) {
    const snap = await getDocFromServer(doc(db, 'users', cleanUid)).catch(() =>
      getDoc(doc(db, 'users', cleanUid))
    );
    if (snap.exists()) {
      targetUser = snap.data() as UserProfile;
    }
  }

  if (!targetUser) {
    throw new Error('Compte client introuvable dans Firestore.');
  }
  if (targetUser.role === 'admin') {
    throw new Error('Ce compte appartient à un administrateur et ne peut pas être supprimé ici.');
  }
  if (targetUser.role === 'partner') {
    throw new Error(
      'Ce compte est un compte partenaire. Gérez-le depuis l’onglet Partenaires.'
    );
  }

  try {
    await deleteDoc(doc(db, 'users', cleanUid));
  } catch (e) {
    handleFirestoreError(e, OperationType.DELETE, `users/${cleanUid}`);
  }

  // Nettoyage des jetons FCM et notifications personnelles du client
  try {
    const tokenSnap = await getDocs(
      query(collection(db, 'fcmTokens'), where('userId', '==', cleanUid))
    );
    await Promise.all(tokenSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch {
    // Ignorer si aucun jeton
  }

  try {
    const notifSnap = await getDocs(
      query(collection(db, 'notifications'), where('recipientId', '==', cleanUid))
    );
    await Promise.all(notifSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
    memoryState.notifications = memoryState.notifications.filter(
      (n) => n.recipientId !== cleanUid
    );
  } catch {
    // Ignorer
  }

  let deletedRequestsCount = 0;
  let deletedReviewsCount = 0;
  let deletedDisputesCount = 0;

  if (options?.deleteAssociatedActivity) {
    try {
      const revSnap = await getDocs(
        query(collection(db, 'reviews'), where('clientId', '==', cleanUid))
      );
      deletedReviewsCount = revSnap.size;
      await Promise.all(revSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
      memoryState.reviews = memoryState.reviews.filter((r) => r.clientId !== cleanUid);
    } catch {
      // Ignorer
    }

    try {
      const dispSnap = await getDocs(
        query(collection(db, 'disputes'), where('clientId', '==', cleanUid))
      );
      deletedDisputesCount = dispSnap.size;
      await Promise.all(dispSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
      memoryState.disputes = memoryState.disputes.filter((d) => d.clientId !== cleanUid);
    } catch {
      // Ignorer
    }

    try {
      const reqSnap = await getDocs(
        query(collection(db, 'requests'), where('clientId', '==', cleanUid))
      );
      deletedRequestsCount = reqSnap.size;
      await Promise.all(reqSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
      memoryState.requests = memoryState.requests.filter((r) => r.clientId !== cleanUid);
    } catch {
      // Ignorer
    }
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'DELETE_CLIENT',
    targetCollection: 'users',
    targetId: cleanUid,
    details: `Compte client "${targetUser.fullName}" (+${targetUser.phone}) supprimé.${
      options?.deleteAssociatedActivity
        ? ` Activité associée supprimée (${deletedRequestsCount} demande(s), ${deletedReviewsCount} avis, ${deletedDisputesCount} litige(s)).`
        : ''
    }`,
  });

  await createLogEntry({
    action: 'SUPPRESSION_CLIENT',
    actorUid: adminUser.uid,
    actorName: adminUser.fullName,
    actorRole: 'admin',
    targetCollection: 'users',
    targetId: cleanUid,
    details: `Compte client "${targetUser.fullName}" (+${targetUser.phone}) supprimé par ${adminUser.fullName}.`,
    metadata: {
      clientUid: cleanUid,
      phone: targetUser.phone,
      deleteAssociatedActivity: Boolean(options?.deleteAssociatedActivity),
      deletedRequestsCount,
      deletedReviewsCount,
      deletedDisputesCount,
    },
  });

  memoryState.users = memoryState.users.filter((u) => u.uid !== cleanUid);
  notifyLocalListeners();
}

export async function fetchUserProfileFromFirestore(uid: string): Promise<UserProfile | null> {
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
    if (userSnap.exists()) {
      const data = userSnap.data() as UserProfile;
      const idx = memoryState.users.findIndex((u) => u.uid === uid);
      if (idx >= 0) {
        memoryState.users[idx] = data;
      } else {
        memoryState.users.push(data);
      }
      return data;
    }
    return null;
  } catch (e) {
    console.warn('Erreur lecture profil utilisateur Firestore :', e);
    return memoryState.users.find((u) => u.uid === uid) || null;
  }
}

export async function registerNewClientProfile(params: {
  uid: string;
  phone: string;
  fullName: string;
  recoveryEmail?: string;
  niameyZone: string;
  gpsLocation?: { lat: number; lng: number };
  password?: string;
}): Promise<UserProfile> {
  const normPhone = normalizeNigerPhone(params.phone);
  const syntheticEmail = phoneToSyntheticEmail(normPhone);

  const newUser: UserProfile = stripUndefined<UserProfile>({
    uid: params.uid,
    phone: normPhone,
    syntheticEmail,
    recoveryEmail: params.recoveryEmail?.trim() || undefined,
    fullName: params.fullName.trim() || 'Client MS-Bukata',
    role: 'client',
    niameyZone: params.niameyZone,
    gpsLocation: params.gpsLocation,
    createdAt: new Date().toISOString(),
  });

  try {
    await setDoc(doc(db, 'users', params.uid), newUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }

  const existingIdx = memoryState.users.findIndex((u) => u.uid === params.uid);
  if (existingIdx >= 0) {
    memoryState.users[existingIdx] = newUser;
  } else {
    memoryState.users.push(newUser);
  }
  notifyLocalListeners();

  await createLogEntry({
    action: 'CREATION_COMPTE_CLIENT',
    actorUid: newUser.uid,
    actorName: newUser.fullName,
    actorRole: 'client',
    targetCollection: 'users',
    targetId: newUser.uid,
    details: `Nouveau compte client enregistré (${newUser.phone}, quartier: ${newUser.niameyZone || 'N/A'}).`,
  });

  return newUser;
}

export async function registerNewPartnerAccount(params: {
  uid: string;
  phone: string;
  syntheticEmail?: string;
  fullName: string;
  businessName: string;
  verticalId: VerticalId;
  niameyZone: string;
  recoveryEmail?: string;
  gpsLocation?: { lat: number; lng: number };
  indicativePriceLabel?: string;
  basePriceFcfa?: number;
  bio?: string;
  availabilityNote?: string;
}): Promise<UserProfile> {
  const normPhone = normalizeNigerPhone(params.phone);
  if (normPhone.length < 8) {
    throw new Error('Veuillez saisir un numéro de téléphone valide à 8 chiffres.');
  }

  const cleanFullName = params.fullName.trim().slice(0, 100);
  const cleanBusinessName = params.businessName.trim().slice(0, 120);
  if (!cleanFullName) {
    throw new Error('Veuillez renseigner votre nom et prénom.');
  }
  if (!cleanBusinessName) {
    throw new Error('Veuillez renseigner le nom de votre entreprise ou activité.');
  }

  const cleanZone = (params.niameyZone || 'Plateau (Commune I)').trim().slice(0, 100);
  const cleanRecovery = params.recoveryEmail?.trim()
    ? params.recoveryEmail.trim().slice(0, 120)
    : undefined;
  if (cleanRecovery && cleanRecovery.toLowerCase().endsWith('@bukata.app')) {
    throw new Error('L’adresse e-mail de récupération ne peut pas utiliser @bukata.app.');
  }

  const resolvedSyntheticEmail = (
    params.syntheticEmail?.trim() || phoneToSyntheticEmail(normPhone)
  )
    .toLowerCase()
    .slice(0, 120);

  const userRef = doc(db, 'users', params.uid);
  const partnerRef = doc(db, 'partners', params.uid);

  const [existingUserSnap, existingPartnerSnap] = await Promise.all([
    getDocFromServer(userRef).catch(() => getDoc(userRef)),
    getDocFromServer(partnerRef).catch(() => getDoc(partnerRef)),
  ]);

  const existingUser = existingUserSnap.exists()
    ? (existingUserSnap.data() as UserProfile)
    : null;

  if (existingUser?.role === 'admin') {
    return existingUser;
  }

  const now = new Date().toISOString();
  const partnerUser: UserProfile = stripUndefined<UserProfile>({
    uid: params.uid,
    phone: normPhone,
    syntheticEmail: existingUser?.syntheticEmail || resolvedSyntheticEmail,
    recoveryEmail: cleanRecovery || existingUser?.recoveryEmail,
    fullName: cleanFullName,
    role: 'partner',
    niameyZone: cleanZone,
    gpsLocation: params.gpsLocation || existingUser?.gpsLocation,
    createdAt: existingUser?.createdAt || now,
  });

  let partnerProfileDoc: PartnerProfile;

  if (existingPartnerSnap.exists()) {
    partnerProfileDoc = normalizePartnerDoc(
      existingPartnerSnap.id,
      existingPartnerSnap.data() as Record<string, unknown>
    );
    if (existingUser && existingUser.role !== 'partner') {
      await updateDoc(userRef, {
        role: 'partner',
        fullName: cleanFullName,
        niameyZone: cleanZone,
        phone: normPhone,
        ...(cleanRecovery ? { recoveryEmail: cleanRecovery } : {}),
      });
    } else if (!existingUser) {
      await setDoc(userRef, partnerUser);
    }
  } else {
    partnerProfileDoc = stripUndefined<PartnerProfile>({
      uid: params.uid,
      fullName: cleanFullName,
      businessName: cleanBusinessName,
      phone: normPhone,
      verticalId: params.verticalId,
      status: 'en_validation',
      isExclusive: false,
      indicativePriceLabel: (params.indicativePriceLabel?.trim() || 'Sur devis').slice(0, 120),
      basePriceFcfa:
        typeof params.basePriceFcfa === 'number' && Number.isFinite(params.basePriceFcfa)
          ? Math.max(0, Math.round(params.basePriceFcfa))
          : 0,
      zones: [cleanZone],
      bio: (
        params.bio?.trim() ||
        `${cleanBusinessName} — Prestataire professionnel à ${cleanZone}.`
      ).slice(0, 600),
      availabilityNote: (
        params.availabilityNote?.trim() || 'Disponible à Niamey'
      ).slice(0, 200),
      warningCount: 0,
      antiBypassAcceptedAt: now,
      createdAt: now,
    });

    try {
      const batch = writeBatch(db);
      if (existingUserSnap.exists()) {
        const updatePayload: Record<string, unknown> = {
          role: 'partner',
          fullName: cleanFullName,
          niameyZone: cleanZone,
          phone: normPhone,
        };
        if (cleanRecovery) {
          updatePayload.recoveryEmail = cleanRecovery;
        }
        if (params.gpsLocation) {
          updatePayload.gpsLocation = params.gpsLocation;
        }
        batch.update(userRef, updatePayload);
      } else {
        batch.set(userRef, partnerUser);
      }
      batch.set(partnerRef, partnerProfileDoc);
      batch.set(doc(db, 'partnerPublic', params.uid), toPartnerPublicPayload(partnerProfileDoc));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `partners/${params.uid}`);
    }
  }

  memoryState.users = [
    partnerUser,
    ...memoryState.users.filter((u) => u.uid !== partnerUser.uid),
  ];
  memoryState.partners = [
    partnerProfileDoc,
    ...memoryState.partners.filter((p) => p.uid !== partnerProfileDoc.uid),
  ];
  upsertPartnerPublicInCache(toPartnerPublicPayload(partnerProfileDoc));
  notifyLocalListeners();

  await createLogEntry({
    action: 'CREATION_COMPTE_PARTENAIRE',
    actorUid: partnerUser.uid,
    actorName: partnerUser.fullName,
    actorRole: 'partner',
    targetCollection: 'partners',
    targetId: partnerUser.uid,
    details: `Compte partenaire "${partnerProfileDoc.businessName}" (${partnerProfileDoc.verticalId}) enregistré en attente de validation.`,
  });

  return partnerUser;
}

export async function updateUserPassword(params: {
  uid: string;
  oldPassword: string;
  newPassword: string;
}): Promise<UserProfile> {
  const { uid, newPassword } = params;
  if (!newPassword || newPassword.trim().length < 4) {
    throw new Error('Le nouveau mot de passe doit comporter au moins 4 caractères.');
  }

  const idx = memoryState.users.findIndex((u) => u.uid === uid);
  const user = idx >= 0 ? memoryState.users[idx] : null;

  if (auth.currentUser && auth.currentUser.uid === uid) {
    await updatePassword(auth.currentUser, newPassword.trim());
    await updateDoc(doc(db, 'users', uid), {
      mustChangePassword: false,
      tempPasswordHash: deleteField(),
      tempPasswordExpiresAt: deleteField(),
    }).catch(() => {});
  }

  const baseUser: UserProfile = user || {
    uid,
    phone: UNSET_PHONE_PLACEHOLDER,
    syntheticEmail: auth.currentUser?.email || `${uid}@bukata.app`,
    fullName: auth.currentUser?.displayName || 'Utilisateur',
    role: 'client' as const,
    createdAt: new Date().toISOString(),
  };

  const updatedUser: UserProfile = {
    ...baseUser,
    mustChangePassword: false,
  };

  if (idx >= 0) {
    memoryState.users[idx] = updatedUser;
  }
  localStorage.setItem('msbukata_session', JSON.stringify(updatedUser));
  notifyLocalListeners();
  return updatedUser;
}

const VALID_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateDeliverableRecoveryEmail(rawEmail: string): string {
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!cleanEmail || !VALID_EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 120) {
    throw new Error('Veuillez saisir une adresse e-mail valide (ex: nom@gmail.com).');
  }
  if (cleanEmail.endsWith('@bukata.app')) {
    throw new Error(
      'L’adresse technique @bukata.app ne possède pas de boîte mail. Saisissez une véritable adresse e-mail de récupération.'
    );
  }
  return cleanEmail;
}

export async function updateSelfPhoneNumber(
  user: UserProfile,
  rawPhone: string
): Promise<UserProfile> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
    throw new Error('Session expirée : veuillez vous reconnecter.');
  }
  const normPhone = normalizeNigerPhone(rawPhone);
  if (normPhone.length < 11 || normPhone.length > 20) {
    throw new Error(
      'Numéro de téléphone invalide. Saisissez un numéro nigérien à 8 chiffres (ex: 96 11 22 33).'
    );
  }
  if (
    user.role !== 'admin' &&
    (LEGACY_PLACEHOLDER_PHONES as readonly string[]).includes(normPhone)
  ) {
    throw new Error('Veuillez saisir votre propre numéro de téléphone nigérien (+227).');
  }

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      phone: normPhone,
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `users/${user.uid}`);
  }

  const updatedUser: UserProfile = {
    ...user,
    phone: normPhone,
  };
  const idx = memoryState.users.findIndex((u) => u.uid === user.uid);
  if (idx >= 0) {
    memoryState.users[idx] = updatedUser;
  } else {
    memoryState.users.push(updatedUser);
  }
  localStorage.setItem('msbukata_session', JSON.stringify(updatedUser));
  notifyLocalListeners();
  return updatedUser;
}

export async function updateClientPhoneByAdmin(
  adminUser: UserProfile,
  clientUid: string,
  rawPhone: string
): Promise<UserProfile> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }
  const normPhone = normalizeNigerPhone(rawPhone);
  if (normPhone.length < 11 || normPhone.length > 20) {
    throw new Error(
      'Numéro de téléphone invalide. Saisissez un numéro nigérien à 8 chiffres (ex: 96 11 22 33).'
    );
  }

  const userRef = doc(db, 'users', clientUid);
  let targetUser = memoryState.users.find((u) => u.uid === clientUid) || null;
  if (!targetUser) {
    const snap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
    if (snap.exists()) {
      targetUser = snap.data() as UserProfile;
    }
  }
  if (!targetUser) {
    throw new Error('Compte client introuvable dans Firestore.');
  }

  try {
    await updateDoc(userRef, { phone: normPhone });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `users/${clientUid}`);
  }

  const updatedUser: UserProfile = {
    ...targetUser,
    phone: normPhone,
  };
  const idx = memoryState.users.findIndex((u) => u.uid === clientUid);
  if (idx >= 0) {
    memoryState.users[idx] = updatedUser;
  } else {
    memoryState.users.push(updatedUser);
  }

  notifyLocalListeners();
  return updatedUser;
}

export async function updateSelfRecoveryEmail(
  user: UserProfile,
  recoveryEmail: string
): Promise<UserProfile> {
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
    throw new Error('Session expirée : veuillez vous reconnecter.');
  }
  const cleanEmail = validateDeliverableRecoveryEmail(recoveryEmail);
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      recoveryEmail: cleanEmail,
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `users/${user.uid}`);
  }

  const updatedUser: UserProfile = {
    ...user,
    recoveryEmail: cleanEmail,
  };
  const idx = memoryState.users.findIndex((u) => u.uid === user.uid);
  if (idx >= 0) {
    memoryState.users[idx] = updatedUser;
  } else {
    memoryState.users.push(updatedUser);
  }
  localStorage.setItem('msbukata_session', JSON.stringify(updatedUser));
  notifyLocalListeners();
  return updatedUser;
}

export async function saveUserRecoveryEmailByAdmin(params: {
  adminUser: UserProfile;
  targetUid: string;
  targetRole: 'client' | 'partner';
  targetName: string;
  targetPhone: string;
  recoveryEmail: string;
}): Promise<string> {
  const { adminUser, targetUid, targetRole, targetName, targetPhone, recoveryEmail } = params;
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const cleanEmail = validateDeliverableRecoveryEmail(recoveryEmail);
  const normPhone = isRealNigerPhone(targetPhone, targetRole)
    ? normalizeNigerPhone(targetPhone)
    : UNSET_PHONE_PLACEHOLDER;

  try {
    const userRef = doc(db, 'users', targetUid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      await updateDoc(userRef, { recoveryEmail: cleanEmail });
      const existingData = snap.data() as UserProfile;
      const updatedUser: UserProfile = { ...existingData, recoveryEmail: cleanEmail };
      const idx = memoryState.users.findIndex((u) => u.uid === targetUid);
      if (idx >= 0) memoryState.users[idx] = updatedUser;
      else memoryState.users.push(updatedUser);
    } else {
      const createdUser: UserProfile = {
        uid: targetUid,
        phone: normPhone,
        syntheticEmail: isRealNigerPhone(normPhone, targetRole)
          ? phoneToSyntheticEmail(normPhone)
          : cleanEmail,
        recoveryEmail: cleanEmail,
        fullName: (targetName || 'Utilisateur MS-Bukata').trim().slice(0, 100),
        role: targetRole,
        createdAt: new Date().toISOString(),
      };
      await setDoc(userRef, createdUser);
      memoryState.users.push(createdUser);
    }
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `users/${targetUid}`);
  }

  notifyLocalListeners();
  return cleanEmail;
}

export async function sendTransactionalEmailByAdmin(params: {
  adminUser: UserProfile;
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<{ success: boolean; messageId: string; to: string }> {
  const { adminUser, to, subject, text, html } = params;
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const cleanTo = validateDeliverableRecoveryEmail(to);
  const result = await sendTransactionalEmail({
    to: cleanTo,
    subject,
    text,
    html,
  });

  await recordAuditLog({
    actor: adminUser,
    action: 'SEND_TRANSACTIONAL_EMAIL',
    targetCollection: 'notifications',
    targetId: result.messageId || cleanTo,
    details: `E-mail transactionnel envoyé via relais Brevo à ${cleanTo} : "${subject.trim()}".`.slice(
      0,
      500
    ),
  });

  return result;
}

export async function completeForcedPasswordChange(params: {
  user: UserProfile;
  newPassword: string;
  currentTempPassword?: string;
}): Promise<UserProfile> {
  const { user, newPassword, currentTempPassword } = params;
  const cleanNewPassword = newPassword.trim();
  if (cleanNewPassword.length < 6) {
    throw new Error('Votre nouveau mot de passe doit comporter au moins 6 caractères.');
  }
  if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
    throw new Error('Session expirée : veuillez vous reconnecter avec votre mot de passe temporaire.');
  }

  try {
    await updatePassword(auth.currentUser, cleanNewPassword);
  } catch (authErr: unknown) {
    const code = (authErr as { code?: string })?.code;
    if (code === 'auth/requires-recent-login') {
      const loginEmail = auth.currentUser.email;
      const hasGoogleProvider = auth.currentUser.providerData?.some(
        (p) => p.providerId === 'google.com'
      );
      if (loginEmail && currentTempPassword && currentTempPassword.trim().length > 0) {
        const cred = EmailAuthProvider.credential(loginEmail, currentTempPassword.trim());
        await reauthenticateWithCredential(auth.currentUser, cred);
        await updatePassword(auth.currentUser, cleanNewPassword);
      } else if (hasGoogleProvider) {
        await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider());
        await updatePassword(auth.currentUser, cleanNewPassword);
      } else {
        const err = new Error(
          'Pour des raisons de sécurité, veuillez confirmer votre mot de passe actuel ou temporaire.'
        ) as Error & { code?: string };
        err.code = 'REQUIRES_REAUTH';
        throw err;
      }
    } else if (code === 'auth/weak-password') {
      throw new Error('Le nouveau mot de passe est trop faible (minimum 6 caractères).');
    } else {
      throw new Error(
        authErr instanceof Error
          ? authErr.message
          : 'Impossible de mettre à jour le mot de passe.'
      );
    }
  }

  const userRef = doc(db, 'users', user.uid);
  const existingSnap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
  const existingRaw = existingSnap.exists() ? (existingSnap.data() as UserProfile) : null;

  try {
    if (existingSnap.exists()) {
      await updateDoc(userRef, {
        mustChangePassword: false,
        tempPasswordHash: deleteField(),
        tempPasswordExpiresAt: deleteField(),
      });
    } else {
      await setDoc(userRef, {
        ...user,
        mustChangePassword: false,
      });
    }
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `users/${user.uid}`);
  }

  const updatedUser: UserProfile = {
    ...(existingRaw ? { ...user, ...existingRaw } : user),
    mustChangePassword: false,
  };

  const idx = memoryState.users.findIndex((u) => u.uid === user.uid);
  if (idx >= 0) {
    memoryState.users[idx] = updatedUser;
  }
  localStorage.setItem('msbukata_session', JSON.stringify(updatedUser));
  notifyLocalListeners();
  return updatedUser;
}

export async function purgeLegacyTempPasswordFieldsByAdmin(
  adminUser: UserProfile
): Promise<{ scanned: number; cleaned: number }> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const usersSnap = await getDocsFromServer(collection(db, 'users')).catch(() =>
    getDocs(collection(db, 'users'))
  );

  const targets = usersSnap.docs.filter((d) => {
    const data = d.data() as Record<string, unknown>;
    return 'tempPasswordHash' in data || 'tempPasswordExpiresAt' in data;
  });

  if (targets.length > 0) {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const chunk = targets.slice(i, i + CHUNK_SIZE);
      for (const userDoc of chunk) {
        batch.update(userDoc.ref, {
          tempPasswordHash: deleteField(),
          tempPasswordExpiresAt: deleteField(),
        });
      }
      await batch.commit();
    }
  }

  await recordAuditLog({
    actor: adminUser,
    action: 'PURGE_LEGACY_TEMP_PASSWORD_FIELDS',
    targetCollection: 'users',
    targetId: 'legacy_temp_password_cleanup',
    details: `Nettoyage des champs temporaires obsolètes (tempPasswordHash / tempPasswordExpiresAt) : ${targets.length} compte(s) nettoyé(s) sur ${usersSnap.size}.`,
  });

  notifyLocalListeners();
  return { scanned: usersSnap.size, cleaned: targets.length };
}

/**
 * Synchronisation idempotente partners -> partnerPublic par lots de 100 écritures max,
 * avec repli unitaire en cas d'échec d'un lot et validation stricte isValidPartnerPublic.
 */
export async function syncPartnerPublicProfilesByAdmin(
  adminUser: UserProfile
): Promise<PartnerPublicSyncReport> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const [partnersSnap, publicSnap] = await Promise.all([
    getDocsFromServer(collection(db, 'partners')).catch(() => getDocs(collection(db, 'partners'))),
    getDocsFromServer(collection(db, 'partnerPublic')).catch(() =>
      getDocs(collection(db, 'partnerPublic'))
    ),
  ]);

  const existingPublicMap = new Map<string, Record<string, unknown>>(
    publicSnap.docs.map((d) => [d.id, d.data() as Record<string, unknown>])
  );

  let createdCount = 0;
  let updatedCount = 0;
  let ignoredCount = 0;
  const invalidProfiles: PartnerPublicSyncIssue[] = [];
  const errors: PartnerPublicSyncIssue[] = [];

  type SyncOp = {
    mode: 'create' | 'update';
    uid: string;
    businessName: string;
    payload: PartnerPublicProfile;
  };
  const operations: SyncOp[] = [];

  for (const pDoc of partnersSnap.docs) {
    const raw = pDoc.data() as Record<string, unknown>;
    const businessNameDisplay =
      typeof raw.businessName === 'string' && raw.businessName.trim().length > 0
        ? raw.businessName
        : pDoc.id;

    const validation = validatePartnerPublicRawForSync(pDoc.id, raw);
    if (!validation.valid) {
      invalidProfiles.push({
        uid: pDoc.id,
        businessName: businessNameDisplay,
        reason: validation.reason,
      });
      continue;
    }

    const existingPublic = existingPublicMap.get(pDoc.id);
    if (!existingPublic) {
      operations.push({
        mode: 'create',
        uid: pDoc.id,
        businessName: validation.payload.businessName,
        payload: validation.payload,
      });
    } else if (isSamePartnerPublicDoc(existingPublic, validation.payload)) {
      ignoredCount += 1;
    } else {
      operations.push({
        mode: 'update',
        uid: pDoc.id,
        businessName: validation.payload.businessName,
        payload: validation.payload,
      });
    }
  }

  const SYNC_BATCH_LIMIT = 100;
  for (let i = 0; i < operations.length; i += SYNC_BATCH_LIMIT) {
    const chunk = operations.slice(i, i + SYNC_BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.set(doc(db, 'partnerPublic', op.uid), op.payload);
    }

    try {
      await batch.commit();
      for (const op of chunk) {
        if (op.mode === 'create') createdCount += 1;
        else updatedCount += 1;
        upsertPartnerPublicInCache(op.payload);
      }
    } catch {
      // Un document invalide fait échouer tout le lot atomique : relancer un par un pour isoler les erreurs
      for (const op of chunk) {
        try {
          await setDoc(doc(db, 'partnerPublic', op.uid), op.payload);
          if (op.mode === 'create') createdCount += 1;
          else updatedCount += 1;
          upsertPartnerPublicInCache(op.payload);
        } catch (singleErr) {
          errors.push({
            uid: op.uid,
            businessName: op.businessName,
            reason:
              singleErr instanceof Error
                ? singleErr.message
                : 'Erreur d’écriture Firestore sur partnerPublic.',
          });
        }
      }
    }
  }

  let finalPublicCount = publicSnap.size + createdCount;
  try {
    const postPublicSnap = await getDocsFromServer(collection(db, 'partnerPublic')).catch(() =>
      getDocs(collection(db, 'partnerPublic'))
    );
    finalPublicCount = postPublicSnap.size;
    memoryState.partnerPublic = postPublicSnap.docs.map((d) =>
      normalizePartnerPublicDoc(d.id, d.data() as Record<string, unknown>)
    );
  } catch {
    // Keep estimated count if re-read fails
  }

  const report: PartnerPublicSyncReport = {
    totalPartnersRead: partnersSnap.size,
    createdCount,
    updatedCount,
    ignoredCount,
    errorCount: errors.length + invalidProfiles.length,
    partnersCount: partnersSnap.size,
    partnerPublicCount: finalPublicCount,
    countsMatch: partnersSnap.size === finalPublicCount,
    invalidProfiles,
    errors,
  };

  await recordAuditLog({
    actor: adminUser,
    action: 'SYNC_PARTNER_PUBLIC_PROFILES',
    targetCollection: 'partnerPublic',
    targetId: 'batch_sync',
    details: `Sync partnerPublic : ${report.totalPartnersRead} lu(s), ${report.createdCount} créé(s), ${report.updatedCount} mis à jour, ${report.ignoredCount} ignoré(s), ${report.errorCount} erreur(s)/invalide(s).`,
  });

  notifyLocalListeners();
  return report;
}

/**
 * Option B (idempotent) : masque partnerPhone -> 'non_renseigne' sur les demandes
 * dont le statut est uniquement en_attente, refusee ou annulee.
 * Ne touche JAMAIS aux demandes acceptee, en_cours ou terminee.
 */
export async function maskPendingRequestsPartnerPhoneByAdmin(
  adminUser: UserProfile
): Promise<MaskRequestsPartnerPhoneReport> {
  if (adminUser.role !== 'admin' || !auth.currentUser) {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const reqSnap = await getDocsFromServer(collection(db, 'requests')).catch(() =>
    getDocs(collection(db, 'requests'))
  );

  const MASKABLE_STATUSES = new Set<string>(['en_attente', 'refusee', 'annulee']);
  const operations: Array<{ id: string; ref: ReturnType<typeof doc> }> = [];
  let ignoredCount = 0;

  for (const rDoc of reqSnap.docs) {
    const data = rDoc.data() as Partial<ServiceRequest>;
    if (
      typeof data.status === 'string' &&
      MASKABLE_STATUSES.has(data.status) &&
      data.partnerPhone !== UNSET_PHONE_PLACEHOLDER
    ) {
      operations.push({ id: rDoc.id, ref: rDoc.ref });
    } else {
      ignoredCount += 1;
    }
  }

  let updatedCount = 0;
  const errors: Array<{ id: string; reason: string }> = [];
  const MASK_BATCH_LIMIT = 100;

  for (let i = 0; i < operations.length; i += MASK_BATCH_LIMIT) {
    const chunk = operations.slice(i, i + MASK_BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(op.ref, { partnerPhone: UNSET_PHONE_PLACEHOLDER });
    }

    try {
      await batch.commit();
      updatedCount += chunk.length;
      const chunkIds = new Set(chunk.map((op) => op.id));
      memoryState.requests = memoryState.requests.map((r) =>
        chunkIds.has(r.id) ? { ...r, partnerPhone: UNSET_PHONE_PLACEHOLDER } : r
      );
    } catch {
      for (const op of chunk) {
        try {
          await updateDoc(op.ref, { partnerPhone: UNSET_PHONE_PLACEHOLDER });
          updatedCount += 1;
          memoryState.requests = memoryState.requests.map((r) =>
            r.id === op.id ? { ...r, partnerPhone: UNSET_PHONE_PLACEHOLDER } : r
          );
        } catch (singleErr) {
          errors.push({
            id: op.id,
            reason:
              singleErr instanceof Error
                ? singleErr.message
                : 'Erreur lors du masquage partnerPhone.',
          });
        }
      }
    }
  }

  const report: MaskRequestsPartnerPhoneReport = {
    scannedCount: reqSnap.size,
    eligibleCount: operations.length,
    updatedCount,
    ignoredCount,
    errorCount: errors.length,
    errors,
  };

  await recordAuditLog({
    actor: adminUser,
    action: 'MASK_PENDING_REQUESTS_PARTNER_PHONE',
    targetCollection: 'requests',
    targetId: 'batch_mask',
    details: `Masquage partnerPhone : ${report.scannedCount} analysée(s), ${report.updatedCount} modifiée(s), ${report.ignoredCount} ignorée(s), ${report.errorCount} erreur(s).`,
  });

  notifyLocalListeners();
  return report;
}

