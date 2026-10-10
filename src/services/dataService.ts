import {
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  INITIAL_COMMISSION_SETTINGS,
  INITIAL_DISPUTES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PARTNERS,
  INITIAL_REQUESTS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
  INITIAL_USERS,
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

const STORAGE_KEY = 'ms_bukata_spark_db_v1';

interface LocalDatabaseState {
  users: UserProfile[];
  partners: PartnerProfile[];
  services: ServiceVertical[];
  commissionSettings: CommissionSettings;
  requests: ServiceRequest[];
  reviews: Review[];
  disputes: Dispute[];
  notifications: AppNotification[];
}

function loadDatabase(): LocalDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const state = JSON.parse(raw) as LocalDatabaseState;
      // Migration / mise à niveau pour le compte admin (numéro 90000000 et mot de passe 1234)
      const admin = state.users.find((u) => u.role === 'admin' || u.uid === 'admin-ms-001');
      if (admin) {
        if (admin.phone === '22790000001' || !admin.phone) {
          admin.phone = '22790000000';
          admin.syntheticEmail = '22790000000@bukata.app';
        }
        if (!admin.password || admin.password === 'admin2026') {
          admin.password = '1234';
        }
      }
      // S'assurer que tous les utilisateurs ont un mot de passe initial
      state.users.forEach((u) => {
        if (!u.password) {
          u.password = u.role === 'admin' ? '1234' : 'bukata2026';
        }
      });
      return state;
    }
  } catch {
    // Fallback
  }
  const initial: LocalDatabaseState = {
    users: INITIAL_USERS,
    partners: INITIAL_PARTNERS,
    services: INITIAL_SERVICES,
    commissionSettings: INITIAL_COMMISSION_SETTINGS,
    requests: INITIAL_REQUESTS,
    reviews: INITIAL_REVIEWS,
    disputes: INITIAL_DISPUTES,
    notifications: INITIAL_NOTIFICATIONS,
  };
  saveDatabase(initial);
  return initial;
}

function saveDatabase(state: LocalDatabaseState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('bukata-db-updated'));
  } catch {
    // Ignore storage quota
  }
}

export function resetDemoDatabase(): void {
  localStorage.removeItem(STORAGE_KEY);
  loadDatabase();
}

/**
 * Synchronise les données initiales vers Firestore au premier chargement
 */
export async function syncInitialDataToFirestore(): Promise<void> {
  try {
    if (!auth.currentUser) return;
    const settingsRef = doc(db, 'settings', 'commissions');
    const existing = await getDoc(settingsRef);
    if (!existing.exists()) {
      await setDoc(settingsRef, INITIAL_COMMISSION_SETTINGS);
      for (const p of INITIAL_PARTNERS) {
        await setDoc(doc(db, 'partners', p.uid), p);
      }
      for (const u of INITIAL_USERS) {
        await setDoc(doc(db, 'users', u.uid), u);
      }
      for (const r of INITIAL_REQUESTS) {
        await setDoc(doc(db, 'requests', r.id), r);
      }
    } else {
      // S'assurer que le compte admin dans Firestore a bien le numéro 22790000000 et son mot de passe
      const adminDoc = INITIAL_USERS.find((u) => u.role === 'admin');
      if (adminDoc) {
        await setDoc(doc(db, 'users', adminDoc.uid), {
          phone: adminDoc.phone,
          syntheticEmail: adminDoc.syntheticEmail,
          password: adminDoc.password,
        }, { merge: true });
      }
    }
  } catch {
    // Local cache fallback active, no noisy errors
  }
}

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
      reason: 'Accès refusé (firestore.rules) : seul le partenaire assigné (resource.data.partnerId == request.auth.uid) peut clôturer cette demande.',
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

export function getServices(): ServiceVertical[] {
  return loadDatabase().services;
}

export function createServiceVertical(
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
): ServiceVertical {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un admin peut créer une filière.');
  }
  const dbLocal = loadDatabase();
  const rawId = service.id || service.title.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const id = rawId as VerticalId;
  if (dbLocal.services.some((s) => s.id === id)) {
    throw new Error('Une filière avec cet identifiant existe déjà.');
  }
  const newVert: ServiceVertical = {
    id,
    title: service.title,
    shortTitle: service.shortTitle || service.title,
    billingModelLabel: service.billingModelLabel || 'Prestation ponctuelle',
    commissionRuleLabel: service.commissionRuleLabel || '10% du montant',
    settlementCycle: service.settlementCycle || 'hebdomadaire',
    settlementCycleLabel: service.settlementCycleLabel || 'Règlement hebdomadaire',
    targetPartnerCapacity: service.targetPartnerCapacity || '5 à 10 partenaires',
    description: service.description,
    examples: service.examples || ['Intervention à domicile', 'Diagnostic et réparation'],
  };
  dbLocal.services.push(newVert);
  saveDatabase(dbLocal);
  return newVert;
}

export function deleteServiceVertical(actor: UserProfile, serviceId: string): void {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé : seul un admin peut supprimer une filière.');
  }
  const dbLocal = loadDatabase();
  if (dbLocal.services.length <= 1) {
    throw new Error('Impossible de supprimer la dernière filière active.');
  }
  dbLocal.services = dbLocal.services.filter((s) => s.id !== serviceId);
  saveDatabase(dbLocal);
}


export function getCommissionSettings(): CommissionSettings {
  return loadDatabase().commissionSettings;
}

export function updateCommissionSettings(
  actor: UserProfile,
  nextSettings: Omit<CommissionSettings, 'updatedAt' | 'updatedByUid'>
): CommissionSettings {
  if (actor.role !== 'admin') {
    throw new Error('Accès refusé (firestore.rules) : seul un admin peut modifier settings/commissions.');
  }
  const dbLocal = loadDatabase();
  const updated: CommissionSettings = {
    ...nextSettings,
    updatedAt: new Date().toISOString(),
    updatedByUid: actor.uid,
  };
  dbLocal.commissionSettings = updated;
  saveDatabase(dbLocal);

  // Firestore update
  setDoc(doc(db, 'settings', 'commissions'), updated).catch((err: unknown) => {
    console.warn('Firestore settings update note:', err);
  });

  return updated;
}

export function getPartnerStats(partnerId: string): PartnerAggregatedStats {
  const dbLocal = loadDatabase();
  const partnerReviews = dbLocal.reviews.filter((r) => r.partnerId === partnerId);
  const partnerRequests = dbLocal.requests.filter((r) => r.partnerId === partnerId);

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

export function getVisiblePartnersForClient(verticalId?: VerticalId): Array<PartnerProfile & { stats: PartnerAggregatedStats }> {
  const dbLocal = loadDatabase();
  return dbLocal.partners
    .filter((p) => p.status === 'actif' && (!verticalId || p.verticalId === verticalId))
    .map((p) => ({
      ...p,
      stats: getPartnerStats(p.uid),
    }));
}

export function getAllPartnersForAdmin(): Array<PartnerProfile & { stats: PartnerAggregatedStats }> {
  const dbLocal = loadDatabase();
  return dbLocal.partners.map((p) => ({
    ...p,
    stats: getPartnerStats(p.uid),
  }));
}

export function getPartnerById(uid: string): (PartnerProfile & { stats: PartnerAggregatedStats }) | null {
  const dbLocal = loadDatabase();
  const found = dbLocal.partners.find((p) => p.uid === uid);
  if (!found) return null;
  return {
    ...found,
    stats: getPartnerStats(found.uid),
  };
}

export function getReviewsForPartner(partnerId: string, pageSize = 10): Review[] {
  const dbLocal = loadDatabase();
  return dbLocal.reviews
    .filter((r) => r.partnerId === partnerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, pageSize);
}

export function getReviewsForClient(clientId: string): Review[] {
  const dbLocal = loadDatabase();
  return dbLocal.reviews
    .filter((r) => r.clientId === clientId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getRequestsForUser(
  user: UserProfile,
  options?: { statusFilter?: RequestStatus | 'all'; pageSize?: number }
): ServiceRequest[] {
  const dbLocal = loadDatabase();
  const limitCount = options?.pageSize || 25;

  let list = dbLocal.requests;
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

  const dbLocal = loadDatabase();
  const partner = dbLocal.partners.find((p) => p.uid === partnerId);
  if (!partner || partner.status !== 'actif') {
    throw new Error('Validation refusée (firestore.rules) : le partenaire sélectionné n’est pas actif.');
  }

  const now = new Date().toISOString();
  const newReq: ServiceRequest = {
    id: `req-${Date.now().toString().slice(-5)}`,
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

  try {
    await setDoc(doc(db, 'requests', newReq.id), newReq);
  } catch (error) {
    console.warn('Firestore direct write fallback to local store:', error);
  }

  dbLocal.requests.unshift(newReq);
  
  // Notification pour le partenaire assigné
  dbLocal.notifications.unshift({
    id: `notif-${Date.now()}-partner`,
    recipientId: partner.uid,
    senderId: client.uid,
    requestId: newReq.id,
    title: `Nouvelle demande (${niameyZone})`,
    message: `${client.fullName} a envoyé une demande ${urgency} : "${description.slice(0, 70)}..."`,
    whatsappPhone: client.phone,
    whatsappPreFilledText: `Bonjour ${client.fullName}, ici ${partner.businessName} via MS-Bukata concernant votre demande #${newReq.id}.`,
    read: false,
    createdAt: now,
  });

  // Notification pour l'administrateur / les admins
  const admins = dbLocal.users.filter((u) => u.role === 'admin');
  admins.forEach((admin, idx) => {
    dbLocal.notifications.unshift({
      id: `notif-${Date.now()}-admin-${idx}`,
      recipientId: admin.uid,
      senderId: client.uid,
      requestId: newReq.id,
      title: `Nouvelle demande sur la plateforme (${niameyZone})`,
      message: `Client : ${client.fullName} -> Partenaire : ${partner.businessName} (${urgency}).`,
      read: false,
      createdAt: now,
    });
  });

  saveDatabase(dbLocal);
  return newReq;
}

export async function cancelRequestByClient(
  client: UserProfile,
  requestId: string
): Promise<ServiceRequest> {
  const dbLocal = loadDatabase();
  const idx = dbLocal.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const current = dbLocal.requests[idx];

  if (current.clientId !== client.uid) {
    throw new Error('Accès refusé (firestore.rules) : vous ne pouvez modifier que vos propres demandes.');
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
    console.warn('Firestore update note:', e);
  }

  dbLocal.requests[idx] = updated;
  saveDatabase(dbLocal);
  return updated;
}

export async function updateRequestStatusByPartner(
  partnerUser: UserProfile,
  requestId: string,
  nextStatus: 'acceptee' | 'refusee' | 'en_cours'
): Promise<ServiceRequest> {
  const dbLocal = loadDatabase();
  const idx = dbLocal.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const current = dbLocal.requests[idx];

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
    console.warn('Firestore update note:', e);
  }

  dbLocal.requests[idx] = updated;
  saveDatabase(dbLocal);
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

  const dbLocal = loadDatabase();
  const idx = dbLocal.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const current = dbLocal.requests[idx];
  const partnerProfile = dbLocal.partners.find((p) => p.uid === partnerUser.uid);
  const settings = dbLocal.commissionSettings;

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
    console.warn('Firestore update note:', e);
  }

  dbLocal.requests[idx] = updated;
  saveDatabase(dbLocal);
  return updated;
}

export async function submitClientReview(params: {
  client: UserProfile;
  requestId: string;
  rating: number;
  comment: string;
}): Promise<Review> {
  const { client, requestId, rating, comment } = params;
  const dbLocal = loadDatabase();

  const reqIdx = dbLocal.requests.findIndex((r) => r.id === requestId);
  if (reqIdx === -1) throw new Error('Demande introuvable.');
  const req = dbLocal.requests[reqIdx];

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
    console.warn('Firestore review write note:', e);
  }

  dbLocal.reviews.unshift(review);
  dbLocal.requests[reqIdx] = { ...req, hasReview: true, updatedAt: now };
  saveDatabase(dbLocal);
  return review;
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

  if (adminUser.role !== 'admin') {
    throw new Error('Accès refusé : réservé à l’administrateur.');
  }

  const normalizedPhone = normalizeNigerPhone(phone);
  const syntheticEmail = phoneToSyntheticEmail(normalizedPhone);
  const dbLocal = loadDatabase();

  let newUid = `partner-${verticalId.slice(0, 3)}-${Date.now().toString().slice(-4)}`;

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryPartnerAuth,
      syntheticEmail,
      tempPassword
    );
    newUid = cred.user.uid;
    await firebaseSignOut(secondaryPartnerAuth);
  } catch (authError) {
    console.info('Secondary auth creator handled:', authError);
  }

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
    console.warn('Firestore write partner doc note:', e);
  }

  dbLocal.users.push(newUserDoc);
  dbLocal.partners.unshift(newPartnerDoc);
  saveDatabase(dbLocal);
  return newPartnerDoc;
}

export async function updatePartnerStatusByAdmin(
  adminUser: UserProfile,
  partnerId: string,
  nextStatus: PartnerStatus
): Promise<PartnerProfile> {
  const dbLocal = loadDatabase();
  const idx = dbLocal.partners.findIndex((p) => p.uid === partnerId);
  if (idx === -1) throw new Error('Partenaire introuvable.');

  const updated: PartnerProfile = { ...dbLocal.partners[idx], status: nextStatus };
  try {
    await updateDoc(doc(db, 'partners', partnerId), { status: nextStatus });
  } catch (e) {
    console.warn('Firestore update status note:', e);
  }

  dbLocal.partners[idx] = updated;
  saveDatabase(dbLocal);
  return updated;
}

export async function issue48hWarningToPartner(
  adminUser: UserProfile,
  partnerId: string,
  requestId: string
): Promise<PartnerProfile> {
  const dbLocal = loadDatabase();
  const idx = dbLocal.partners.findIndex((p) => p.uid === partnerId);
  if (idx === -1) throw new Error('Partenaire introuvable.');

  const partner = dbLocal.partners[idx];
  const nextWarnings = partner.warningCount + 1;
  const nextStatus: PartnerStatus = nextWarnings >= 3 ? 'suspendu' : partner.status;

  const updated: PartnerProfile = {
    ...partner,
    warningCount: nextWarnings,
    status: nextStatus,
  };

  dbLocal.partners[idx] = updated;
  dbLocal.notifications.unshift({
    id: `notif-${Date.now()}`,
    recipientId: partnerId,
    senderId: adminUser.uid,
    requestId,
    title: `Avertissement #${nextWarnings} — Délai 48h`,
    message: `La demande #${requestId} dépasse 48h sans clôture.`,
    read: false,
    createdAt: new Date().toISOString(),
  });

  saveDatabase(dbLocal);
  return updated;
}

export async function markCommissionPaidByAdmin(
  adminUser: UserProfile,
  requestId: string
): Promise<ServiceRequest> {
  const dbLocal = loadDatabase();
  const idx = dbLocal.requests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Demande introuvable.');
  const req = dbLocal.requests[idx];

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
    console.warn('Firestore update commissionPaid note:', e);
  }

  dbLocal.requests[idx] = updated;
  saveDatabase(dbLocal);
  return updated;
}

export async function markAllPartnerCommissionsPaidByAdmin(
  adminUser: UserProfile,
  partnerId: string
): Promise<number> {
  const dbLocal = loadDatabase();
  const now = new Date().toISOString();
  let count = 0;

  dbLocal.requests = dbLocal.requests.map((req) => {
    if (req.partnerId === partnerId && req.status === 'terminee' && !req.commissionPaid) {
      count += 1;
      return {
        ...req,
        commissionPaid: true,
        commissionPaidAt: now,
        updatedAt: now,
      };
    }
    return req;
  });

  saveDatabase(dbLocal);
  return count;
}

export function getDisputesForUser(user: UserProfile): Dispute[] {
  const dbLocal = loadDatabase();
  if (user.role === 'admin') {
    return [...dbLocal.disputes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return dbLocal.disputes
    .filter((d) => d.clientId === user.uid || d.partnerId === user.uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createDispute(params: {
  actor: UserProfile;
  requestId: string;
  reason: string;
}): Dispute {
  const { actor, requestId, reason } = params;
  const dbLocal = loadDatabase();
  const req = dbLocal.requests.find((r) => r.id === requestId);
  if (!req) throw new Error('Demande associée introuvable.');

  const now = new Date().toISOString();
  const dispute: Dispute = {
    id: `disp-${Date.now().toString().slice(-4)}`,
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

  dbLocal.disputes.unshift(dispute);
  saveDatabase(dbLocal);
  return dispute;
}

export function resolveDisputeByAdmin(params: {
  adminUser: UserProfile;
  disputeId: string;
  status: DisputeStatus;
  adminResolutionNote: string;
}): Dispute {
  const { disputeId, status, adminResolutionNote } = params;
  const dbLocal = loadDatabase();
  const idx = dbLocal.disputes.findIndex((d) => d.id === disputeId);
  if (idx === -1) throw new Error('Litige introuvable.');

  const now = new Date().toISOString();
  const updated: Dispute = {
    ...dbLocal.disputes[idx],
    status,
    adminResolutionNote: adminResolutionNote.trim(),
    resolvedAt: status.startsWith('resolu') ? now : null,
  };

  dbLocal.disputes[idx] = updated;
  saveDatabase(dbLocal);
  return updated;
}

export function getNotificationsForUser(uid: string): AppNotification[] {
  const dbLocal = loadDatabase();
  return dbLocal.notifications
    .filter((n) => n.recipientId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12);
}

export function markNotificationRead(uid: string, notificationId: string): void {
  const dbLocal = loadDatabase();
  dbLocal.notifications = dbLocal.notifications.map((n) =>
    n.id === notificationId && n.recipientId === uid ? { ...n, read: true } : n
  );
  saveDatabase(dbLocal);
}

export function markAllNotificationsRead(uid: string): void {
  const dbLocal = loadDatabase();
  dbLocal.notifications = dbLocal.notifications.map((n) =>
    n.recipientId === uid ? { ...n, read: true } : n
  );
  saveDatabase(dbLocal);
}

export function getAllUsers(): UserProfile[] {
  return loadDatabase().users;
}

export function registerNewClientProfile(params: {
  phone: string;
  fullName: string;
  recoveryEmail?: string;
  niameyZone: string;
  gpsLocation?: { lat: number; lng: number };
  password?: string;
}): UserProfile {
  const normPhone = normalizeNigerPhone(params.phone);
  const dbLocal = loadDatabase();
  const newUser: UserProfile = {
    uid: `client-${Date.now().toString().slice(-5)}`,
    phone: normPhone,
    syntheticEmail: phoneToSyntheticEmail(normPhone),
    recoveryEmail: params.recoveryEmail?.trim() || undefined,
    fullName: params.fullName.trim(),
    role: 'client',
    niameyZone: params.niameyZone,
    gpsLocation: params.gpsLocation,
    password: params.password?.trim() || 'bukata2026',
    createdAt: new Date().toISOString(),
  };

  dbLocal.users.push(newUser);
  saveDatabase(dbLocal);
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

  const dbLocal = loadDatabase();
  const idx = dbLocal.users.findIndex((u) => u.uid === uid);
  if (idx === -1) {
    throw new Error('Compte utilisateur introuvable.');
  }

  const user = dbLocal.users[idx];
  const expectedOld = user.password || (user.role === 'admin' ? '1234' : 'bukata2026');
  const isMatch =
    oldPassword.trim() === expectedOld ||
    (user.role === 'admin' &&
      (expectedOld === 'admin2026' || !user.password) &&
      oldPassword.trim() === '1234');

  if (!isMatch) {
    throw new Error('L’ancien mot de passe saisi est incorrect.');
  }

  const updatedUser: UserProfile = {
    ...user,
    password: newPassword.trim(),
  };

  dbLocal.users[idx] = updatedUser;
  saveDatabase(dbLocal);

  // Synchronisation avec Firestore
  try {
    const userRef = doc(db, 'users', uid);
    await setDoc(userRef, { password: newPassword.trim() }, { merge: true });
  } catch (err) {
    console.warn('Note: mot de passe sauvegardé localement, synchronisation Firestore:', err);
  }

  return updatedUser;
}
