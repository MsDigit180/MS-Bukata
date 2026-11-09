import {
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_COMMISSION_SETTINGS,
  DEFAULT_SERVICES,
} from '../data/seedData';
import {
  AppNotification,
  CommissionSettings,
  Dispute,
  DisputeStatus,
  PartnerAggregatedStats,
  PartnerProfile,
  PartnerStatus,
  RequestStatus,
  Review,
  ServiceRequest,
  ServiceVertical,
  UrgencyLevel,
  UserProfile,
  VerticalId,
} from '../types/models';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  normalizeNigerPhone,
  phoneToSyntheticEmail,
  secondaryPartnerAuth,
} from './firebaseClient';

// Cache mémoire local alimenté exclusivement par les lectures Firestore
interface MemoryCache {
  services: ServiceVertical[];
  partners: PartnerProfile[];
  requests: ServiceRequest[];
  reviews: Review[];
  disputes: Dispute[];
  notifications: AppNotification[];
  commissionSettings: CommissionSettings;
  users: UserProfile[];
}

const memoryState: MemoryCache = {
  services: [],
  partners: [],
  requests: [],
  reviews: [],
  disputes: [],
  notifications: [],
  commissionSettings: { ...DEFAULT_COMMISSION_SETTINGS },
  users: [],
};

function notifyLocalListeners() {
  window.dispatchEvent(new CustomEvent('bukata-db-updated'));
}

/**
 * Initialise les paramètres de configuration dans Firestore s'ils n'existent pas encore
 * (Grille des commissions et catégories de services MVP).
 * Aucune fausse donnée utilisateur, partenaire, demande ou avis n'est créée.
 */
let isInitRunning = false;
export async function initFirestoreConfiguration(): Promise<void> {
  if (isInitRunning) return;
  isInitRunning = true;
  try {
    const settingsRef = doc(db, 'settings', 'commissions');
    const existingSettings = await getDoc(settingsRef);

    if (!existingSettings.exists()) {
      await setDoc(settingsRef, DEFAULT_COMMISSION_SETTINGS);
      // Enregistrer les 3 filières d'excellence du MVP
      for (const s of DEFAULT_SERVICES) {
        await setDoc(doc(db, 'services', s.id), s);
      }
    }

    // Charger les données réelles depuis Firestore
    await refreshAllMemoryCacheFromFirestore();
  } catch (err) {
    console.warn('Initialisation configuration Firestore :', err);
  } finally {
    isInitRunning = false;
  }
}

/**
 * Charge les collections réelles depuis Firestore dans le memoryState
 */
export async function refreshAllMemoryCacheFromFirestore(): Promise<void> {
  try {
    // 1. Services
    const servSnap = await getDocs(collection(db, 'services'));
    if (!servSnap.empty) {
      memoryState.services = servSnap.docs.map((d) => d.data() as ServiceVertical);
    } else {
      memoryState.services = [];
    }

    // 2. Settings
    const setSnap = await getDoc(doc(db, 'settings', 'commissions'));
    if (setSnap.exists()) {
      memoryState.commissionSettings = setSnap.data() as CommissionSettings;
    }

    // 3. Partners
    const partSnap = await getDocs(collection(db, 'partners'));
    if (!partSnap.empty) {
      memoryState.partners = partSnap.docs.map((d) => d.data() as PartnerProfile);
    } else {
      memoryState.partners = [];
    }

    // 4. Requests (si authentifié)
    if (auth.currentUser) {
      const reqSnap = await getDocs(collection(db, 'requests'));
      if (!reqSnap.empty) {
        memoryState.requests = reqSnap.docs.map((d) => d.data() as ServiceRequest);
      } else {
        memoryState.requests = [];
      }
    }

    // 5. Reviews
    const revSnap = await getDocs(collection(db, 'reviews'));
    if (!revSnap.empty) {
      memoryState.reviews = revSnap.docs.map((d) => d.data() as Review);
    } else {
      memoryState.reviews = [];
    }

    // 6. Disputes (si authentifié)
    if (auth.currentUser) {
      const dispSnap = await getDocs(collection(db, 'disputes'));
      if (!dispSnap.empty) {
        memoryState.disputes = dispSnap.docs.map((d) => d.data() as Dispute);
      } else {
        memoryState.disputes = [];
      }
    }

    // 7. Users (si admin)
    if (auth.currentUser) {
      try {
        const userSnap = await getDocs(collection(db, 'users'));
        if (!userSnap.empty) {
          memoryState.users = userSnap.docs.map((d) => d.data() as UserProfile);
        }
      } catch {
        // Normal pour un utilisateur non-admin selon les security rules
      }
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

  if (!Number.isInteger(declaredAmount) || declaredAmount < 500) {
    return {
      allowed: false,
      reason: 'Validation refusée (firestore.rules) : declaredAmount doit être un entier >= 500 FCFA.',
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
      commissionRate >= settings.electrical.minRate &&
      commissionRate <= settings.electrical.maxRate;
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
// SERVICES (FILIÈRES)
// =============================================================================

export function getServices(): ServiceVertical[] {
  return memoryState.services;
}

export function subscribeServices(callback: (services: ServiceVertical[]) => void): () => void {
  return onSnapshot(
    collection(db, 'services'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as ServiceVertical);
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
    throw new Error('Accès refusé : seul un administrateur peut créer une filière.');
  }

  const rawId = service.id || service.title.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const id = rawId as VerticalId;

  const newVert: ServiceVertical = {
    id,
    title: service.title.trim(),
    shortTitle: (service.shortTitle || service.title).trim(),
    billingModelLabel: service.billingModelLabel || 'Prestation ponctuelle',
    commissionRuleLabel: service.commissionRuleLabel || '10% du montant',
    settlementCycle: service.settlementCycle || 'hebdomadaire',
    settlementCycleLabel: service.settlementCycleLabel || 'Règlement hebdomadaire',
    targetPartnerCapacity: service.targetPartnerCapacity || 'Partenaires vérifiés',
    description: service.description.trim(),
    examples: service.examples || ['Intervention à domicile', 'Diagnostic et réparation'],
  };

  try {
    await setDoc(doc(db, 'services', id), newVert);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `services/${id}`);
  }

  const existingIdx = memoryState.services.findIndex((s) => s.id === id);
  if (existingIdx >= 0) {
    memoryState.services[existingIdx] = newVert;
  } else {
    memoryState.services.push(newVert);
  }
  notifyLocalListeners();
  return newVert;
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

  memoryState.services = memoryState.services.filter((s) => s.id !== serviceId);
  notifyLocalListeners();
}

// =============================================================================
// COMMISSION SETTINGS
// =============================================================================

export function getCommissionSettings(): CommissionSettings {
  return memoryState.commissionSettings;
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
): Array<PartnerProfile & { stats: PartnerAggregatedStats }> {
  return memoryState.partners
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

export function subscribePartners(
  callback: (partners: Array<PartnerProfile & { stats: PartnerAggregatedStats }>) => void
): () => void {
  return onSnapshot(
    collection(db, 'partners'),
    (snap) => {
      memoryState.partners = snap.docs.map((d) => d.data() as PartnerProfile);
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

export async function createPartnerByAdmin(params: {
  adminUser: UserProfile;
  fullName: string;
  businessName: string;
  phone: string;
  tempPassword: string;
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
  const syntheticEmail = phoneToSyntheticEmail(normalizedPhone);

  const newUid = `partner-${verticalId.slice(0, 3)}-${Date.now().toString().slice(-4)}`;

  const now = new Date().toISOString();
  const newUserDoc: UserProfile = {
    uid: newUid,
    phone: normalizedPhone,
    syntheticEmail,
    fullName: fullName.trim(),
    role: 'partner',
    niameyZone: zones[0] || 'Plateau (Commune I)',
    password: tempPassword.trim(),
    createdAt: now,
  };

  const newPartnerDoc: PartnerProfile = {
    uid: newUid,
    fullName: fullName.trim(),
    businessName: businessName.trim(),
    phone: normalizedPhone,
    verticalId,
    status: initialStatus,
    isExclusive,
    indicativePriceLabel: indicativePriceLabel.trim(),
    basePriceFcfa,
    zones,
    bio: bio.trim(),
    availabilityNote: availabilityNote.trim(),
    customCommissionRate,
    warningCount: 0,
    antiBypassAcceptedAt: now,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'users', newUid), newUserDoc);
    await setDoc(doc(db, 'partners', newUid), newPartnerDoc);
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `partners/${newUid}`);
  }

  memoryState.users.push(newUserDoc);
  memoryState.partners.unshift(newPartnerDoc);
  notifyLocalListeners();
  return newPartnerDoc;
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
  try {
    await updateDoc(doc(db, 'partners', partnerId), { status: nextStatus });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `partners/${partnerId}`);
  }

  memoryState.partners[idx] = updated;
  notifyLocalListeners();
  return updated;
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

  try {
    await updateDoc(doc(db, 'partners', partnerId), {
      warningCount: nextWarnings,
      status: nextStatus,
    });
    await setDoc(doc(db, 'notifications', notifId), notif);
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `partners/${partnerId}`);
  }

  memoryState.partners[idx] = updated;
  memoryState.notifications.unshift(notif);
  notifyLocalListeners();
  return updated;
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

export async function submitClientReview(params: {
  client: UserProfile;
  requestId: string;
  rating: number;
  comment: string;
}): Promise<Review> {
  const { client, requestId, rating, comment } = params;

  const reqIdx = memoryState.requests.findIndex((r) => r.id === requestId);
  if (reqIdx === -1) throw new Error('Demande introuvable.');
  const req = memoryState.requests[reqIdx];

  const now = new Date().toISOString();
  const review: Review = {
    id: requestId,
    requestId,
    clientId: client.uid,
    clientName: client.fullName,
    partnerId: req.partnerId,
    verticalId: req.verticalId,
    rating,
    comment: comment.trim(),
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'reviews', requestId), review);
    await updateDoc(doc(db, 'requests', requestId), { hasReview: true, updatedAt: now });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `reviews/${requestId}`);
  }

  memoryState.reviews.unshift(review);
  memoryState.requests[reqIdx] = { ...req, hasReview: true, updatedAt: now };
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
  callback: (requests: ServiceRequest[]) => void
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

      callback(getRequestsForUser(user));
      notifyLocalListeners();
    },
    (err) => {
      console.warn('Abonnement Firestore /requests :', err);
      callback(getRequestsForUser(user));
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

  const partner = memoryState.partners.find((p) => p.uid === partnerId);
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
    partnerName: partner.fullName,
    partnerBusinessName: partner.businessName,
    partnerPhone: partner.phone,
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

  const partnerNotifId = `notif-${Date.now()}-partner`;
  const partnerNotif: AppNotification = {
    id: partnerNotifId,
    recipientId: partner.uid,
    senderId: client.uid,
    requestId: newReq.id,
    title: `Nouvelle demande (${niameyZone})`,
    message: `${client.fullName} a envoyé une demande ${urgency} : "${description.slice(0, 70)}..."`,
    whatsappPhone: client.phone,
    whatsappPreFilledText: `Bonjour ${client.fullName}, ici ${partner.businessName} via MS-Bukata concernant votre demande #${newReq.id}.`,
    read: false,
    createdAt: now,
  };

  try {
    await setDoc(doc(db, 'requests', newReq.id), newReq);
    await setDoc(doc(db, 'notifications', partnerNotifId), partnerNotif);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `requests/${newReq.id}`);
  }

  memoryState.requests.unshift(newReq);
  memoryState.notifications.unshift(partnerNotif);
  notifyLocalListeners();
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
  return updated;
}

export async function updateRequestStatusByPartner(
  partnerUser: UserProfile,
  requestId: string,
  nextStatus: 'acceptee' | 'refusee' | 'en_cours'
): Promise<ServiceRequest> {
  const idx = memoryState.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const current = memoryState.requests[idx];

  const now = new Date().toISOString();
  const updated: ServiceRequest = {
    ...current,
    status: nextStatus,
    updatedAt: now,
    acceptedAt: nextStatus === 'acceptee' ? now : current.acceptedAt,
    startedAt: nextStatus === 'en_cours' ? now : current.startedAt,
  };

  try {
    await updateDoc(doc(db, 'requests', requestId), {
      status: updated.status,
      updatedAt: updated.updatedAt,
      acceptedAt: updated.acceptedAt,
      startedAt: updated.startedAt,
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  memoryState.requests[idx] = updated;
  notifyLocalListeners();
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

  try {
    await updateDoc(doc(db, 'requests', requestId), {
      status: 'terminee',
      declaredAmount: declaredAmountFcfa,
      commissionRate: finalRate,
      commissionAmount: finalCommission,
      commissionPaid: false,
      completedAt: now,
      updatedAt: now,
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.UPDATE, `requests/${requestId}`);
  }

  memoryState.requests[idx] = updated;
  notifyLocalListeners();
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

  notifyLocalListeners();
  return count;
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

export async function createDispute(params: {
  actor: UserProfile;
  requestId: string;
  reason: string;
}): Promise<Dispute> {
  const { actor, requestId, reason } = params;
  const req = memoryState.requests.find((r) => r.id === requestId);
  if (!req) throw new Error('Demande associée introuvable.');

  const now = new Date().toISOString();
  const dispute: Dispute = {
    id: `disp-${Date.now().toString().slice(-5)}`,
    requestId: req.id,
    clientId: req.clientId,
    clientName: req.clientName,
    partnerId: req.partnerId,
    partnerName: `${req.partnerName} (${req.partnerBusinessName})`,
    openedByUid: actor.uid,
    openedByRole: actor.role === 'partner' ? 'partner' : 'client',
    reason: reason.trim(),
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

  memoryState.disputes[idx] = updated;
  notifyLocalListeners();
  return updated;
}

// =============================================================================
// NOTIFICATIONS
// =============================================================================

export function getNotificationsForUser(uid: string): AppNotification[] {
  return memoryState.notifications
    .filter((n) => n.recipientId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  memoryState.notifications = memoryState.notifications.map((n) =>
    n.id === notificationId && n.recipientId === uid ? { ...n, read: true } : n
  );

  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (e) {
    console.warn('Note notification update Firestore:', e);
  }

  notifyLocalListeners();
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  const unread = memoryState.notifications.filter(
    (n) => n.recipientId === uid && !n.read
  );
  memoryState.notifications = memoryState.notifications.map((n) =>
    n.recipientId === uid ? { ...n, read: true } : n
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

// =============================================================================
// USERS & PROFILE PERSISTENCE
// =============================================================================

export function getAllUsers(): UserProfile[] {
  return memoryState.users;
}

export async function fetchUserProfileFromFirestore(uid: string): Promise<UserProfile | null> {
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      let data = userSnap.data() as UserProfile;
      if (
        data.phone === '22791584459' ||
        data.syntheticEmail === '22791584459@bukata.app' ||
        data.syntheticEmail === 'admin.91584459.secure@bukata.app' ||
        uid === 'admin-fallback-91584459'
      ) {
        if (data.role !== 'admin') {
          data = { ...data, role: 'admin', fullName: data.fullName || 'Administrateur MS-Bukata' };
          try {
            await setDoc(doc(db, 'users', uid), data, { merge: true });
          } catch (e) {
            console.warn('Mise à jour rôle admin Firestore :', e);
          }
        }
      }
      const idx = memoryState.users.findIndex((u) => u.uid === uid);
      if (idx >= 0) {
        memoryState.users[idx] = data;
      } else {
        memoryState.users.push(data);
      }
      return data;
    }
    
    // Si uid admin fallback
    if (uid === 'admin-fallback-91584459') {
      const adminFallback: UserProfile = {
        uid: 'admin-fallback-91584459',
        phone: '22791584459',
        syntheticEmail: '22791584459@bukata.app',
        recoveryEmail: 'MsLawali85@gmail.com',
        fullName: 'Administrateur MS-Bukata',
        role: 'admin',
        niameyZone: 'Plateau (Commune I)',
        createdAt: new Date().toISOString(),
      };
      return adminFallback;
    }

    return null;
  } catch (e) {
    console.warn('Erreur lecture profil utilisateur Firestore :', e);
    if (uid === 'admin-fallback-91584459') {
      return {
        uid: 'admin-fallback-91584459',
        phone: '22791584459',
        syntheticEmail: '22791584459@bukata.app',
        fullName: 'Administrateur MS-Bukata',
        role: 'admin',
        niameyZone: 'Plateau (Commune I)',
        createdAt: new Date().toISOString(),
      };
    }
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
  const isAdminPhone = normPhone === '22791584459';

  const newUser: UserProfile = {
    uid: params.uid,
    phone: normPhone,
    syntheticEmail,
    recoveryEmail: params.recoveryEmail?.trim() || undefined,
    fullName: params.fullName.trim() || (isAdminPhone ? 'Administrateur MS-Bukata' : 'Client MS-Bukata'),
    role: isAdminPhone ? 'admin' : 'client',
    niameyZone: params.niameyZone,
    gpsLocation: params.gpsLocation,
    createdAt: new Date().toISOString(),
  };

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
  return newUser;
}

export async function updateUserPassword(params: {
  uid: string;
  oldPassword: string;
  newPassword: string;
}): Promise<UserProfile> {
  const { uid, oldPassword, newPassword } = params;
  if (!newPassword || newPassword.trim().length < 4) {
    throw new Error('Le nouveau mot de passe doit comporter au moins 4 caractères.');
  }

  const idx = memoryState.users.findIndex((u) => u.uid === uid);
  const user = idx >= 0 ? memoryState.users[idx] : null;

  if (auth.currentUser && auth.currentUser.uid === uid) {
    try {
      await updatePassword(auth.currentUser, newPassword.trim());
    } catch (authErr) {
      console.warn('Mise à jour mot de passe Firebase Auth :', authErr);
    }
  }

  const updatedUser: UserProfile = {
    ...(user || {
      uid,
      phone: '22790000000',
      syntheticEmail: '22790000000@bukata.app',
      fullName: 'Utilisateur',
      role: 'client',
      createdAt: new Date().toISOString(),
    }),
    password: newPassword.trim(),
  };

  try {
    await setDoc(doc(db, 'users', uid), { password: newPassword.trim() }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  if (idx >= 0) {
    memoryState.users[idx] = updatedUser;
  } else {
    memoryState.users.push(updatedUser);
  }

  notifyLocalListeners();
  return updatedUser;
}
