import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  Database,
  EyeOff,
  FolderTree,
  KeyRound,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  UserPlus,
  UserX,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import { D3CategoryComparisonChart } from '../components/D3CategoryComparisonChart';
import {
  getRelayConfig,
  resetRelayUrlOverride,
  saveRelayUrlOverride,
} from '../services/emailActions';
import {
  createAdminByAdmin,
  createPartnerByAdmin,
  createPartnerCatalogItem,
  createServiceCategory,
  createServiceVertical,
  createStarterCollectionRecords,
  deleteClientByAdmin,
  deletePartnerByAdmin,
  deletePartnerCatalogItem,
  deleteServiceCategory,
  deleteServiceVertical,
  getAllAdmins,
  getAllPartnersForAdmin,
  getAllUsers,
  getAuditLogs,
  getLogs,
  getCommissionSettings,
  getDisputesForUser,
  getHoursElapsedSinceStart,
  getLastInitError,
  getNotificationsForUser,
  getPartnerCatalogItems,
  getRequestsForUser,
  getReviewsForClient,
  getServiceCategories,
  getServices,
  getZones,
  initializeAllBaseCollections,
  inspectFirestoreCollectionsStatus,
  isRequestOverdue48h,
  issue48hWarningToPartner,
  markAllNotificationsRead,
  markAllPartnerCommissionsPaidByAdmin,
  markCommissionPaidByAdmin,
  markNotificationRead,
  maskPendingRequestsPartnerPhoneByAdmin,
  promoteUserToAdmin,
  purgeLegacyTempPasswordFieldsByAdmin,
  repairPartnerAuthLinkByAdmin,
  resolveDisputeByAdmin,
  revokeAdminByAdmin,
  saveUserRecoveryEmailByAdmin,
  sendPartnerAlertFromAdmin,
  sendTransactionalEmailByAdmin,
  subscribeAdmins,
  subscribeAuditLogs,
  subscribeLogs,
  subscribeNotificationsForUser,
  subscribePartners,
  subscribePartnerCatalogItems,
  subscribeRequestsForUser,
  subscribeServiceCategories,
  subscribeServices,
  subscribeUsers,
  subscribeZones,
  syncPartnerPublicProfilesByAdmin,
  updateAdminByAdmin,
  updateCommissionSettings,
  updateClientPhoneByAdmin,
  updatePartnerByAdmin,
  updatePartnerCatalogItem,
  updatePartnerStatusByAdmin,
  updateServiceCategory,
  updateServiceCategoryDoc,
} from '../services/dataService';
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
  NIAMEY_ZONES,
  NiameyZoneDoc,
  PartnerAggregatedStats,
  PartnerCatalogItem,
  PartnerProfile,
  PartnerPublicSyncReport,
  PartnerStatus,
  ServiceCategory,
  ServiceRequest,
  ServiceVertical,
  SettlementCycle,
  UserProfile,
  VerticalId,
} from '../types/models';
import {
  extractPhoneFromSyntheticEmail,
  formatNigerPhoneDisplay,
  isRealNigerPhone,
  normalizeNigerPhone,
} from '../services/firebaseClient';
import { playPartnerAlertChime } from '../services/fcmService';
import {
  getAdminToPartnerNewRequestAlertWhatsAppUrl,
  getAdminToPartnerReminderWhatsAppUrl,
} from '../utils/whatsapp';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DEFAULT_SERVICES,
  FIRESTORE_COLLECTIONS_CATALOG,
} from '../data/seedData';
import {
  buildServiceCategoriesList,
  groupServicesByCategory,
} from '../utils/serviceCatalog';

type AdminTab =
  | 'dashboard'
  | 'notifications'
  | 'partners'
  | 'admins'
  | 'clients'
  | 'services'
  | 'commissions'
  | 'disputes'
  | 'collections';

const SUPER_ADMIN_EMAIL = 'mslawali85@gmail.com';

const inputBaseClass =
  'w-full min-h-[40px] px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600';

const textareaBaseClass =
  'w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600';

function resolveClientPhoneNumber(
  client: Pick<UserProfile, 'uid' | 'phone' | 'role' | 'syntheticEmail'>,
  requests: ServiceRequest[]
): string | null {
  if (isRealNigerPhone(client.phone, client.role, client.syntheticEmail)) {
    return client.phone;
  }
  const fromSynthetic = extractPhoneFromSyntheticEmail(client.syntheticEmail);
  if (fromSynthetic && isRealNigerPhone(fromSynthetic, client.role, client.syntheticEmail)) {
    return fromSynthetic;
  }
  const reqWithPhone = requests.find(
    (r) => r.clientId === client.uid && isRealNigerPhone(r.clientPhone, 'client')
  );
  if (reqWithPhone) {
    return reqWithPhone.clientPhone;
  }
  return null;
}

function resolveRequestClientPhoneDisplay(
  req: ServiceRequest,
  users: UserProfile[]
): string {
  if (isRealNigerPhone(req.clientPhone, 'client')) {
    return formatNigerPhoneDisplay(req.clientPhone);
  }
  const linkedClient = users.find((u) => u.uid === req.clientId);
  if (
    linkedClient &&
    isRealNigerPhone(linkedClient.phone, linkedClient.role, linkedClient.syntheticEmail)
  ) {
    return formatNigerPhoneDisplay(linkedClient.phone);
  }
  if (linkedClient) {
    const fromSynthetic = extractPhoneFromSyntheticEmail(linkedClient.syntheticEmail);
    if (
      fromSynthetic &&
      isRealNigerPhone(fromSynthetic, linkedClient.role, linkedClient.syntheticEmail)
    ) {
      return formatNigerPhoneDisplay(fromSynthetic);
    }
  }
  return 'Numéro non renseigné';
}

function resolveRequestPartnerPhone(
  req: ServiceRequest,
  partners: PartnerProfile[]
): string | null {
  if (isRealNigerPhone(req.partnerPhone, 'partner')) {
    return normalizeNigerPhone(req.partnerPhone);
  }
  const linkedPartner = partners.find((p) => p.uid === req.partnerId);
  if (linkedPartner && isRealNigerPhone(linkedPartner.phone, 'partner')) {
    return normalizeNigerPhone(linkedPartner.phone);
  }
  return null;
}

function resolveRequestPartnerPhoneDisplay(
  req: ServiceRequest,
  partners: PartnerProfile[]
): string {
  const phone = resolveRequestPartnerPhone(req, partners);
  return phone ? formatNigerPhoneDisplay(phone) : 'Numéro non renseigné';
}

export const AdminSpace: React.FC = () => {
  const { currentUser } = useAuth();
  const { isDark } = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const effectiveAdmin = currentUser as UserProfile;

  const [activeTab, setActiveTab] = useState<AdminTab>(() =>
    searchParams.get('tab') === 'notifications' ? 'notifications' : 'dashboard'
  );
  const [partners, setPartners] = useState<
    Array<PartnerProfile & { stats: PartnerAggregatedStats }>
  >([]);
  const [admins, setAdmins] = useState<AdminRecord[]>(() => getAllAdmins());
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<AppNotification[]>(() =>
    effectiveAdmin?.uid ? getNotificationsForUser(effectiveAdmin.uid, true) : []
  );
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [alertTarget, setAlertTarget] = useState<{
    req: ServiceRequest;
    notifId?: string;
  } | null>(null);
  const [alertCustomNote, setAlertCustomNote] = useState('');
  const [sendingPartnerAlert, setSendingPartnerAlert] = useState(false);
  const [busyAlertReqId, setBusyAlertReqId] = useState<string | null>(null);
  const [lastSentAlert, setLastSentAlert] = useState<{
    partnerName: string;
    reqId: string;
    whatsappUrl: string | null;
  } | null>(null);
  const knownAdminNotifIdsRef = useRef<Set<string>>(new Set());
  const notifStreamInitRef = useRef(false);

  // Envoi d'e-mail transactionnel Brevo (Cloud Function v2)
  const [txEmailTo, setTxEmailTo] = useState('');
  const [txEmailSubject, setTxEmailSubject] = useState('');
  const [txEmailMessage, setTxEmailMessage] = useState('');
  const [txEmailSending, setTxEmailSending] = useState(false);
  const [txEmailError, setTxEmailError] = useState<string | null>(null);
  const [txEmailSuccess, setTxEmailSuccess] = useState<string | null>(null);
  const [showRelayConfig, setShowRelayConfig] = useState(false);
  const [relayUrlInput, setRelayUrlInput] = useState(() => getRelayConfig().relayUrl);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [zonesDocs, setZonesDocs] = useState<NiameyZoneDoc[]>(() => getZones());
  const [inspectingClient, setInspectingClient] = useState<UserProfile | null>(null);
  const [editingClientPhone, setEditingClientPhone] = useState(false);
  const [clientPhoneInput, setClientPhoneInput] = useState('');
  const [savingClientPhone, setSavingClientPhone] = useState(false);
  const [clientPhoneError, setClientPhoneError] = useState<string | null>(null);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [commSettings, setCommSettings] = useState<CommissionSettings>(() =>
    getCommissionSettings()
  );
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Filtres Partenaires
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerStatusFilter, setPartnerStatusFilter] = useState<'all' | PartnerStatus>('all');

  // Création Partenaire
  const [showCreatePartnerModal, setShowCreatePartnerModal] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newBusinessName, setNewBusinessName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newTempPassword, setNewTempPassword] = useState('');
  const [newPartnerRecoveryEmail, setNewPartnerRecoveryEmail] = useState('');
  const [newCommissionRate, setNewCommissionRate] = useState('12');
  const [newPriceLabel, setNewPriceLabel] = useState('');
  const [newBasePrice, setNewBasePrice] = useState('15000');
  const [newBio, setNewBio] = useState('');
  const [newAvailability, setNewAvailability] = useState('Disponible 7j/7 à Niamey');
  const [newIsExclusive, setNewIsExclusive] = useState(false);
  const [newSelectedZones, setNewSelectedZones] = useState<string[]>([
    NIAMEY_ZONES[0],
  ]);
  const [newPartnerVerticalId, setNewPartnerVerticalId] = useState<VerticalId>('it_services');
  const [newInitialStatus, setNewInitialStatus] = useState<PartnerStatus>('actif');
  const [creatingPartner, setCreatingPartner] = useState(false);
  const [createPartnerError, setCreatePartnerError] = useState<string | null>(null);
  const [repairPartnerTarget, setRepairPartnerTarget] = useState<
    (PartnerProfile & { stats: PartnerAggregatedStats }) | null
  >(null);
  const [repairPassword, setRepairPassword] = useState('');
  const [repairingPartner, setRepairingPartner] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);

  // Édition Partenaire
  const [editingPartner, setEditingPartner] = useState<
    (PartnerProfile & { stats: PartnerAggregatedStats }) | null
  >(null);
  const [editPartnerFullName, setEditPartnerFullName] = useState('');
  const [editPartnerBusinessName, setEditPartnerBusinessName] = useState('');
  const [editPartnerPhone, setEditPartnerPhone] = useState('');
  const [editPartnerRecoveryEmail, setEditPartnerRecoveryEmail] = useState('');
  const [editPartnerVerticalId, setEditPartnerVerticalId] = useState<VerticalId>('it_services');
  const [editPartnerStatus, setEditPartnerStatus] = useState<PartnerStatus>('actif');
  const [editPartnerIsExclusive, setEditPartnerIsExclusive] = useState(false);
  const [editPartnerCommissionRate, setEditPartnerCommissionRate] = useState('');
  const [editPartnerPriceLabel, setEditPartnerPriceLabel] = useState('');
  const [editPartnerBasePrice, setEditPartnerBasePrice] = useState('0');
  const [editPartnerAvailability, setEditPartnerAvailability] = useState('');
  const [editPartnerBio, setEditPartnerBio] = useState('');
  const [editPartnerZones, setEditPartnerZones] = useState<string[]>([]);
  const [editPartnerWarningCount, setEditPartnerWarningCount] = useState(0);
  const [savingPartnerEdit, setSavingPartnerEdit] = useState(false);

  // Catalogue partenaire (Admin)
  const [adminPartnerCatalogItems, setAdminPartnerCatalogItems] = useState<PartnerCatalogItem[]>([]);
  const [adminShowCatalogModal, setAdminShowCatalogModal] = useState(false);
  const [adminEditingCatalogItem, setAdminEditingCatalogItem] = useState<PartnerCatalogItem | null>(null);
  const [adminCatTitle, setAdminCatTitle] = useState('');
  const [adminCatPrice, setAdminCatPrice] = useState('10000');
  const [adminCatCategory, setAdminCatCategory] = useState('');
  const [adminCatDescription, setAdminCatDescription] = useState('');
  const [adminCatPriceLabel, setAdminCatPriceLabel] = useState('À partir de');
  const [adminCatImageUrl, setAdminCatImageUrl] = useState('');
  const [adminCatIsActive, setAdminCatIsActive] = useState(true);
  const [adminCatBusy, setAdminCatBusy] = useState(false);

  useEffect(() => {
    if (!editingPartner) {
      setAdminPartnerCatalogItems([]);
      return;
    }
    const unsub = subscribePartnerCatalogItems(editingPartner.uid, (items) => {
      setAdminPartnerCatalogItems(items);
    });
    return () => {
      unsub();
    };
  }, [editingPartner]);

  const adminOpenCreateCatalog = () => {
    if (!editingPartner) return;
    setAdminEditingCatalogItem(null);
    setAdminCatTitle('');
    setAdminCatPrice('10000');
    setAdminCatCategory(editingPartner.verticalId);
    setAdminCatDescription('');
    setAdminCatPriceLabel('À partir de');
    setAdminCatImageUrl('');
    setAdminCatIsActive(true);
    setAdminShowCatalogModal(true);
  };

  const adminOpenEditCatalog = (item: PartnerCatalogItem) => {
    setAdminEditingCatalogItem(item);
    setAdminCatTitle(item.title);
    setAdminCatPrice(String(item.priceFcfa));
    setAdminCatCategory(item.category || '');
    setAdminCatDescription(item.description || '');
    setAdminCatPriceLabel(item.priceLabel || '');
    setAdminCatImageUrl(item.imageUrl || '');
    setAdminCatIsActive(item.isActive);
    setAdminShowCatalogModal(true);
  };

  const adminSaveCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAdmin || !editingPartner || adminCatBusy) return;
    const price = Number(adminCatPrice);
    if (!adminCatTitle.trim() || !Number.isFinite(price) || price < 0) {
      alert('Veuillez renseigner un titre valide et un prix correct en FCFA.');
      return;
    }
    setAdminCatBusy(true);
    try {
      if (adminEditingCatalogItem) {
        await updatePartnerCatalogItem({
          actor: effectiveAdmin,
          catalogId: adminEditingCatalogItem.id,
          updates: {
            title: adminCatTitle.trim(),
            description: adminCatDescription.trim() || undefined,
            priceFcfa: price,
            priceLabel: adminCatPriceLabel.trim() || undefined,
            category: adminCatCategory.trim() || undefined,
            isActive: adminCatIsActive,
            imageUrl: adminCatImageUrl.trim() || undefined,
          },
        });
      } else {
        await createPartnerCatalogItem({
          actor: effectiveAdmin,
          partnerId: editingPartner.uid,
          verticalId: editingPartner.verticalId,
          title: adminCatTitle.trim(),
          description: adminCatDescription.trim() || undefined,
          priceFcfa: price,
          priceLabel: adminCatPriceLabel.trim() || undefined,
          category: adminCatCategory.trim() || undefined,
          isActive: adminCatIsActive,
          imageUrl: adminCatImageUrl.trim() || undefined,
        });
      }
      setAdminShowCatalogModal(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement de la prestation.');
    } finally {
      setAdminCatBusy(false);
    }
  };

  const adminDeleteCatalogItem = async (item: PartnerCatalogItem) => {
    if (!effectiveAdmin || !window.confirm(`Supprimer la prestation "${item.title}" du catalogue de ce partenaire ?`)) return;
    try {
      await deletePartnerCatalogItem(effectiveAdmin, item.id);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Impossible de supprimer cette prestation.');
    }
  };

  // Aide manuelle d'accès Client / Partenaire (procédure WhatsApp sans changement de mot de passe)
  const [supportAccessTarget, setSupportAccessTarget] = useState<{
    uid: string;
    role: 'client' | 'partner';
    fullName: string;
    businessName?: string;
    phone: string;
    syntheticEmail?: string;
    recoveryEmail?: string;
  } | null>(null);

  // Gestion Comptes Administrateurs
  const [showCreateAdminModal, setShowCreateAdminModal] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPhone, setNewAdminPhone] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [savingAdminAction, setSavingAdminAction] = useState(false);

  const [showPromoteAdminModal, setShowPromoteAdminModal] = useState(false);
  const [promoteSearch, setPromoteSearch] = useState('');

  const [editingAdminRecord, setEditingAdminRecord] = useState<AdminRecord | null>(null);
  const [editAdminName, setEditAdminName] = useState('');
  const [editAdminEmail, setEditAdminEmail] = useState('');
  const [editAdminPhone, setEditAdminPhone] = useState('');

  // Recherche & suppression de compte client
  const [clientSearch, setClientSearch] = useState('');
  const [deletingClientTarget, setDeletingClientTarget] = useState<UserProfile | null>(null);
  const [deleteClientActivity, setDeleteClientActivity] = useState(false);
  const [deletingClientBusy, setDeletingClientBusy] = useState(false);
  const [deleteClientError, setDeleteClientError] = useState<string | null>(null);

  const [collectionsStatus, setCollectionsStatus] = useState<FirestoreCollectionStatus[]>(() =>
    FIRESTORE_COLLECTIONS_CATALOG.map((c) => ({
      name: c.name,
      label: c.label,
      description: c.description,
      category: c.category,
      docCount: 0,
      exists: false,
    }))
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => getAuditLogs());
  const [traceabilityLogs, setTraceabilityLogs] = useState<FirestoreLog[]>(() => getLogs());
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [syncPublicReport, setSyncPublicReport] = useState<PartnerPublicSyncReport | null>(null);
  const [maskRequestsReport, setMaskRequestsReport] =
    useState<MaskRequestsPartnerPhoneReport | null>(null);

  const [resolvingDispute, setResolvingDispute] = useState<Dispute | null>(null);
  const [resolutionStatus, setResolutionStatus] =
    useState<DisputeStatus>('resolu_client');
  const [resolutionNote, setResolutionNote] = useState('');

  const [itRateInput, setItRateInput] = useState('12');
  const [tutRateInput, setTutRateInput] = useState('10');
  const [elecDefaultInput, setElecDefaultInput] = useState('11');

  const [showCreateFiliereModal, setShowCreateFiliereModal] = useState(false);
  const [newFiliereCategoryId, setNewFiliereCategoryId] = useState('tech_digital');
  const [newCustomCategoryLabel, setNewCustomCategoryLabel] = useState('');
  const [newFiliereTitle, setNewFiliereTitle] = useState('');
  const [newFiliereShortTitle, setNewFiliereShortTitle] = useState('');
  const [newFiliereDesc, setNewFiliereDesc] = useState('');
  const [newFiliereBilling, setNewFiliereBilling] = useState('Prestation ponctuelle');
  const [newFiliereCommissionRule, setNewFiliereCommissionRule] = useState('10 % du montant déclaré');
  const [newFiliereCycle, setNewFiliereCycle] = useState<SettlementCycle>('hebdomadaire');
  const [newFiliereExamples, setNewFiliereExamples] = useState('');

  const [serviceCategoryFilter, setServiceCategoryFilter] = useState<string>('all');
  const [services, setServices] = useState<ServiceVertical[]>(() => getServices());
  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>(() =>
    getServiceCategories()
  );

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ServiceCategory | null>(null);
  const [catLabelInput, setCatLabelInput] = useState('');
  const [catDescriptionInput, setCatDescriptionInput] = useState('');
  const [catOrderInput, setCatOrderInput] = useState('1');
  const [catIsActiveInput, setCatIsActiveInput] = useState(true);

  const availableZones = useMemo(() => {
    const active = zonesDocs
      .filter((z) => z.isActive)
      .sort((a, b) => a.order - b.order)
      .map((z) => z.name);
    return active.length > 0 ? active : [...NIAMEY_ZONES];
  }, [zonesDocs]);

  const categoriesList = useMemo(
    () => buildServiceCategoriesList(services, serviceCategories),
    [services, serviceCategories]
  );

  const orderedCategoriesForAdmin = useMemo(
    () => [...serviceCategories].sort((a, b) => a.order - b.order),
    [serviceCategories]
  );

  const filteredAdminServices = useMemo(() => {
    const list =
      serviceCategoryFilter === 'all'
        ? services
        : services.filter((s) => (s.categoryId || 'autres') === serviceCategoryFilter);
    return [...list].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }, [services, serviceCategoryFilter]);

  const partnerModalServiceGroups = useMemo(
    () => groupServicesByCategory(services, serviceCategories),
    [services, serviceCategories]
  );

  const filteredPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    return partners.filter((p) => {
      if (partnerStatusFilter !== 'all' && p.status !== partnerStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.businessName.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.verticalId.toLowerCase().includes(q) ||
        p.zones.some((z) => z.toLowerCase().includes(q))
      );
    });
  }, [partners, partnerSearch, partnerStatusFilter]);

  const promotableUsers = useMemo(() => {
    const adminUids = new Set(admins.map((a) => a.uid));
    const q = promoteSearch.trim().toLowerCase();
    return users
      .filter((u) => !adminUids.has(u.uid) && u.role !== 'admin')
      .filter((u) => {
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          (u.recoveryEmail || '').toLowerCase().includes(q) ||
          u.syntheticEmail.toLowerCase().includes(q)
        );
      });
  }, [users, admins, promoteSearch]);

  const refreshCollectionsInspector = async () => {
    setCollectionsLoading(true);
    try {
      const statuses = await inspectFirestoreCollectionsStatus();
      setCollectionsStatus(statuses);
    } finally {
      setCollectionsLoading(false);
    }
  };

  const handleInitializeCollections = async () => {
    setBanner(null);
    setCollectionsLoading(true);
    try {
      const result = await initializeAllBaseCollections(effectiveAdmin);
      setCollectionsStatus(result.statuses);
      setBanner({
        type: 'success',
        text: `Collections de base synchronisées (${result.createdDocs} document(s) créé(s)).`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de la création des collections.',
      });
    } finally {
      setCollectionsLoading(false);
    }
  };

  const handleInitializeAllStarterCollections = async () => {
    setBanner(null);
    setCollectionsLoading(true);
    try {
      const result = await createStarterCollectionRecords(effectiveAdmin);
      setCollectionsStatus(result.statuses);
      setBanner({
        type: 'success',
        text: `Toutes les collections (services, settings/commissions, partners, requests, reviews) sont créées dans Firestore.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de la création des collections.',
      });
    } finally {
      setCollectionsLoading(false);
    }
  };

  const handlePurgeLegacyTempPasswordFields = async () => {
    setBanner(null);
    setCollectionsLoading(true);
    try {
      const result = await purgeLegacyTempPasswordFieldsByAdmin(effectiveAdmin);
      setBanner({
        type: 'success',
        text:
          result.cleaned > 0
            ? `${result.cleaned} compte(s) nettoyé(s) sur ${result.scanned} (champs tempPasswordHash / tempPasswordExpiresAt supprimés).`
            : `Aucun compte à nettoyer (${result.scanned} compte(s) analysé(s)).`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erreur lors du nettoyage des anciens champs de mot de passe.',
      });
    } finally {
      setCollectionsLoading(false);
    }
  };

  const handleSyncPartnerPublicProfiles = async () => {
    setBanner(null);
    setCollectionsLoading(true);
    try {
      const report = await syncPartnerPublicProfilesByAdmin(effectiveAdmin);
      setSyncPublicReport(report);
      const statuses = await inspectFirestoreCollectionsStatus();
      setCollectionsStatus(statuses);
      setBanner({
        type: report.errorCount > 0 || !report.countsMatch ? 'error' : 'success',
        text: `Synchronisation partnerPublic : ${report.totalPartnersRead} lu(s), ${report.createdCount} créé(s), ${report.updatedCount} mis à jour, ${report.ignoredCount} ignoré(s), ${report.errorCount} erreur(s)/invalide(s).`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la synchronisation des profils publics.',
      });
    } finally {
      setCollectionsLoading(false);
    }
  };

  const handleMaskPendingRequestsPartnerPhone = async () => {
    setBanner(null);
    setCollectionsLoading(true);
    try {
      const report = await maskPendingRequestsPartnerPhoneByAdmin(effectiveAdmin);
      setMaskRequestsReport(report);
      setBanner({
        type: report.errorCount > 0 ? 'error' : 'success',
        text: `Masquage partnerPhone : ${report.scannedCount} demande(s) analysée(s), ${report.updatedCount} modifiée(s), ${report.ignoredCount} ignorée(s), ${report.errorCount} erreur(s).`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erreur lors du masquage des numéros sur les demandes non acceptées.',
      });
    } finally {
      setCollectionsLoading(false);
    }
  };

  const handleCreateFiliere = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const isCustomCat = newFiliereCategoryId === '__custom__';
      const chosenCat = categoriesList.find((c) => c.id === newFiliereCategoryId);
      const resolvedLabel = isCustomCat
        ? newCustomCategoryLabel.trim() || 'Autres prestations'
        : chosenCat?.label || 'Autres prestations';
      const resolvedCatId = isCustomCat ? undefined : newFiliereCategoryId;
      const examplesList = newFiliereExamples
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      const cycleLabel =
        newFiliereCycle === 'mensuel'
          ? 'Règlement mensuel'
          : newFiliereCycle === 'apres_intervention'
          ? 'Règlement après intervention'
          : 'Règlement hebdomadaire';

      await createServiceVertical(effectiveAdmin, {
        categoryId: resolvedCatId,
        categoryLabel: resolvedLabel,
        title: newFiliereTitle,
        shortTitle: newFiliereShortTitle || undefined,
        description: newFiliereDesc,
        billingModelLabel: newFiliereBilling,
        commissionRuleLabel: newFiliereCommissionRule,
        settlementCycle: newFiliereCycle,
        settlementCycleLabel: cycleLabel,
        targetPartnerCapacity: 'Partenaires vérifiés',
        examples: examplesList.length > 0 ? examplesList : undefined,
      });
      setShowCreateFiliereModal(false);
      setNewFiliereTitle('');
      setNewFiliereShortTitle('');
      setNewFiliereDesc('');
      setNewFiliereExamples('');
      setNewCustomCategoryLabel('');
      setBanner({
        type: 'success',
        text: `Prestation "${newFiliereTitle}" ajoutée dans "${resolvedLabel}".`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erreur' });
    }
  };

  const handleReclassifyService = async (serviceId: string, nextCategoryId: string) => {
    setBanner(null);
    const cat = categoriesList.find((c) => c.id === nextCategoryId);
    if (!cat) return;
    try {
      await updateServiceCategory(effectiveAdmin, serviceId, cat.id, cat.label);
      setBanner({
        type: 'success',
        text: `Prestation classée dans "${cat.label}".`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erreur' });
    }
  };

  const handleDeleteFiliere = async (filiereId: string, title: string) => {
    if (!window.confirm(`Êtes-vous sûr de vouloir supprimer la prestation "${title}" ?`)) return;
    setBanner(null);
    try {
      await deleteServiceVertical(effectiveAdmin, filiereId);
      setBanner({ type: 'success', text: `Prestation "${title}" supprimée.` });
      loadAdminData();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erreur' });
    }
  };

  const openCreateCategoryModal = () => {
    setEditingCategory(null);
    setCatLabelInput('');
    setCatDescriptionInput('');
    setCatOrderInput(String(orderedCategoriesForAdmin.length + 1));
    setCatIsActiveInput(true);
    setShowCategoryModal(true);
  };

  const openEditCategoryModal = (cat: ServiceCategory) => {
    setEditingCategory(cat);
    setCatLabelInput(cat.label);
    setCatDescriptionInput(cat.description);
    setCatOrderInput(String(cat.order));
    setCatIsActiveInput(cat.isActive);
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const parsedOrder = Math.max(1, parseInt(catOrderInput || '1', 10) || 1);
      if (editingCategory) {
        await updateServiceCategoryDoc(effectiveAdmin, editingCategory.id, {
          label: catLabelInput,
          description: catDescriptionInput,
          order: parsedOrder,
          isActive: catIsActiveInput,
        });
        setBanner({
          type: 'success',
          text: `Catégorie "${catLabelInput.trim()}" mise à jour dans /serviceCategories.`,
        });
      } else {
        const created = await createServiceCategory(effectiveAdmin, {
          label: catLabelInput,
          description: catDescriptionInput,
          order: parsedOrder,
          isActive: catIsActiveInput,
        });
        setBanner({
          type: 'success',
          text: `Catégorie "${created.label}" créée dans /serviceCategories.`,
        });
      }
      setShowCategoryModal(false);
      loadAdminData();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erreur' });
    }
  };

  const handleDeleteCategory = async (cat: ServiceCategory) => {
    if (!window.confirm(`Supprimer la catégorie "${cat.label}" ?`)) return;
    setBanner(null);
    try {
      await deleteServiceCategory(effectiveAdmin, cat.id);
      setBanner({
        type: 'success',
        text: `Catégorie "${cat.label}" supprimée.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Erreur' });
    }
  };

  const loadAdminData = () => {
    setPartners(getAllPartnersForAdmin());
    setAdmins(getAllAdmins());
    setRequests(getRequestsForUser(effectiveAdmin, { pageSize: 100 }));
    if (effectiveAdmin?.uid) {
      setAdminNotifications(getNotificationsForUser(effectiveAdmin.uid, true));
    }
    setUsers(getAllUsers());
    setDisputes(getDisputesForUser(effectiveAdmin));
    setAuditLogs(getAuditLogs());
    setTraceabilityLogs(getLogs());
    const currentGrid = getCommissionSettings();
    setCommSettings(currentGrid);
    setItRateInput(String(currentGrid.it_services.defaultRate));
    setTutRateInput(String(currentGrid.tutoring.defaultRate));
    setElecDefaultInput(String(currentGrid.electrical.defaultRate));
  };

  useEffect(() => {
    if (searchParams.get('tab') === 'notifications') {
      setActiveTab('notifications');
    }
  }, [searchParams]);

  useEffect(() => {
    loadAdminData();
    refreshCollectionsInspector();
    const initErr = getLastInitError();
    if (initErr) {
      setBanner({ type: 'error', text: initErr });
    }
    const unsubServices = subscribeServices((list) => setServices(list));
    const unsubCategories = subscribeServiceCategories((cats) => setServiceCategories(cats));
    const unsubAudit = subscribeAuditLogs((logs) => setAuditLogs(logs));
    const unsubLogs = subscribeLogs((logs) => setTraceabilityLogs(logs));
    const unsubAdmins = subscribeAdmins((list) => setAdmins(list));
    const unsubUsers = subscribeUsers((list) => setUsers(list));
    const unsubPartners = subscribePartners((list) => setPartners(list));
    const unsubZones = subscribeZones((list) => setZonesDocs(list));
    const unsubRequests =
      effectiveAdmin?.role === 'admin'
        ? subscribeRequestsForUser(effectiveAdmin, (reqs) => setRequests(reqs))
        : () => {};
    const unsubNotifs =
      effectiveAdmin?.uid && effectiveAdmin.role === 'admin'
        ? subscribeNotificationsForUser(
            effectiveAdmin.uid,
            (notifs) => {
              if (!notifStreamInitRef.current) {
                knownAdminNotifIdsRef.current = new Set(notifs.map((n) => n.id));
                notifStreamInitRef.current = true;
              } else {
                const hasNewUnread = notifs.some(
                  (n) => !knownAdminNotifIdsRef.current.has(n.id) && !n.read
                );
                for (const n of notifs) {
                  knownAdminNotifIdsRef.current.add(n.id);
                }
                if (hasNewUnread) {
                  playPartnerAlertChime();
                }
              }
              setAdminNotifications(notifs);
            },
            true
          )
        : () => {};

    const handler = () => {
      loadAdminData();
      refreshCollectionsInspector();
      const latestErr = getLastInitError();
      if (latestErr) {
        setBanner({ type: 'error', text: latestErr });
      }
    };
    window.addEventListener('bukata-db-updated', handler);
    return () => {
      unsubServices();
      unsubCategories();
      unsubAudit();
      unsubLogs();
      unsubAdmins();
      unsubUsers();
      unsubPartners();
      unsubZones();
      unsubRequests();
      unsubNotifs();
      window.removeEventListener('bukata-db-updated', handler);
    };
  }, [effectiveAdmin?.uid]);

  const allVerticalStats = services.map((srv) => {
    const vReqs = requests.filter((r) => r.verticalId === srv.id);
    const completed = vReqs.filter((r) => r.status === 'terminee');
    const completionRate =
      vReqs.length > 0 ? Math.round((completed.length / vReqs.length) * 100) : 0;
    const unpaidFcfa = completed
      .filter((r) => !r.commissionPaid)
      .reduce((acc, r) => acc + (r.commissionAmount || 0), 0);
    const paidFcfa = completed
      .filter((r) => r.commissionPaid)
      .reduce((acc, r) => acc + (r.commissionAmount || 0), 0);

    return {
      name: srv.shortTitle,
      totalDemandes: vReqs.length,
      terminees: completed.length,
      tauxCompletion: completionRate,
      commissionsDues: unpaidFcfa,
      commissionsReglees: paidFcfa,
    };
  });

  const activeVerticalStats = allVerticalStats.filter((item) => item.totalDemandes > 0);
  const verticalStatsData =
    activeVerticalStats.length > 0 ? activeVerticalStats.slice(0, 8) : allVerticalStats.slice(0, 6);

  const d3ComparisonData = verticalStatsData.map((v) => ({
    category: v.name,
    label: v.name,
    requestsCount: v.totalDemandes,
    totalRevenue: v.terminees * 25000,
    averageRating: 4.6,
  }));

  const totalDeclaredVolume = requests
    .filter((r) => r.status === 'terminee')
    .reduce((acc, r) => acc + (r.declaredAmount || 0), 0);

  const unpaidCommissionRequests = requests.filter(
    (r) => r.status === 'terminee' && !r.commissionPaid && (r.commissionAmount || 0) > 0
  );

  const totalUnpaidCommissions = requests
    .filter((r) => r.status === 'terminee' && !r.commissionPaid)
    .reduce((acc, r) => acc + (r.commissionAmount || 0), 0);

  const totalPaidCommissions = requests
    .filter((r) => r.status === 'terminee' && r.commissionPaid)
    .reduce((acc, r) => acc + (r.commissionAmount || 0), 0);

  const overdue48hList = requests.filter((r) => isRequestOverdue48h(r));

  const unreadAdminNotifications = useMemo(
    () => adminNotifications.filter((n) => !n.read),
    [adminNotifications]
  );

  const displayedAdminNotifications = useMemo(
    () =>
      notifFilter === 'unread' ? unreadAdminNotifications : adminNotifications,
    [adminNotifications, unreadAdminNotifications, notifFilter]
  );

  const alertedRequestIds = useMemo(() => {
    const ids = new Set<string>();
    for (const log of traceabilityLogs) {
      if (log.action === 'ALERTE_PRESTATAIRE_ADMIN' && log.targetId) {
        ids.add(log.targetId);
      }
    }
    return ids;
  }, [traceabilityLogs]);

  const handleQuickAlertPartner = async (req: ServiceRequest, notifId?: string) => {
    if (!effectiveAdmin || busyAlertReqId) return;
    setBanner(null);
    setBusyAlertReqId(req.id);
    try {
      const res = await sendPartnerAlertFromAdmin({
        adminUser: effectiveAdmin,
        request: req,
        notificationIdToMarkRead: notifId,
      });
      setLastSentAlert({
        partnerName: req.partnerBusinessName,
        reqId: req.id,
        whatsappUrl: res.whatsappUrl,
      });
      setBanner({
        type: 'success',
        text: `Alerte envoyée sur l’espace prestataire de "${req.partnerBusinessName}" pour la demande #${req.id}.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’envoyer l’alerte au prestataire.',
      });
    } finally {
      setBusyAlertReqId(null);
    }
  };

  const handleSubmitCustomAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAdmin || !alertTarget || sendingPartnerAlert) return;
    setBanner(null);
    setSendingPartnerAlert(true);
    try {
      const res = await sendPartnerAlertFromAdmin({
        adminUser: effectiveAdmin,
        request: alertTarget.req,
        customNote: alertCustomNote,
        notificationIdToMarkRead: alertTarget.notifId,
      });
      setLastSentAlert({
        partnerName: alertTarget.req.partnerBusinessName,
        reqId: alertTarget.req.id,
        whatsappUrl: res.whatsappUrl,
      });
      setBanner({
        type: 'success',
        text: `Alerte personnalisée envoyée à "${alertTarget.req.partnerBusinessName}" pour la demande #${alertTarget.req.id}.`,
      });
      setAlertTarget(null);
      setAlertCustomNote('');
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’envoyer l’alerte au prestataire.',
      });
    } finally {
      setSendingPartnerAlert(false);
    }
  };

  const getServiceShortTitle = (verticalId: VerticalId): string => {
    return (
      services.find((s) => s.id === verticalId)?.shortTitle ||
      services.find((s) => s.id === verticalId)?.title ||
      verticalId
    );
  };

  const getDefaultCommissionForVertical = (verticalId: VerticalId): number => {
    if (verticalId === 'it_services') return commSettings.it_services.defaultRate;
    if (verticalId === 'tutoring') return commSettings.tutoring.defaultRate;
    if (verticalId === 'electrical') return commSettings.electrical.defaultRate;
    return 10;
  };

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingPartner) return;
    setBanner(null);
    setCreatePartnerError(null);
    if (newTempPassword.trim().length < 6) {
      setCreatePartnerError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    setCreatingPartner(true);
    try {
      const created = await createPartnerByAdmin({
        adminUser: effectiveAdmin,
        fullName: newPartnerName,
        businessName: newBusinessName,
        phone: newPhone,
        tempPassword: newTempPassword,
        recoveryEmail: newPartnerRecoveryEmail,
        verticalId: newPartnerVerticalId,
        indicativePriceLabel: newPriceLabel,
        basePriceFcfa: parseInt(newBasePrice || '15000', 10),
        zones: newSelectedZones.length > 0 ? newSelectedZones : [availableZones[0] || NIAMEY_ZONES[0]],
        bio: newBio,
        availabilityNote: newAvailability.trim() || 'Disponible à Niamey',
        isExclusive: newIsExclusive,
        customCommissionRate: parseInt(newCommissionRate || '12', 10),
        initialStatus: newInitialStatus,
      });

      setShowCreatePartnerModal(false);
      setNewPartnerName('');
      setNewBusinessName('');
      setNewPhone('');
      setNewTempPassword('');
      setNewPartnerRecoveryEmail('');
      setNewPriceLabel('');
      setNewBio('');
      setNewIsExclusive(false);
      setNewSelectedZones([availableZones[0] || NIAMEY_ZONES[0]]);
      setCreatePartnerError(null);
      setBanner({
        type: 'success',
        text: `Partenaire "${created.businessName}" créé avec accès Firebase Auth actif (UID: ${created.uid}).`,
      });
      loadAdminData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la création du partenaire.';
      setCreatePartnerError(msg);
      setBanner({
        type: 'error',
        text: msg,
      });
    } finally {
      setCreatingPartner(false);
    }
  };

  const handleRepairPartnerAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repairPartnerTarget || repairingPartner) return;
    setRepairError(null);
    setBanner(null);
    setRepairingPartner(true);
    try {
      const migrated = await repairPartnerAuthLinkByAdmin({
        adminUser: effectiveAdmin,
        oldPartnerId: repairPartnerTarget.uid,
        password: repairPassword,
      });
      setRepairPartnerTarget(null);
      setRepairPassword('');
      setBanner({
        type: 'success',
        text: `Accès partenaire réparé et lié à Firebase Auth pour "${migrated.businessName}".`,
      });
      loadAdminData();
    } catch (err) {
      setRepairError(
        err instanceof Error ? err.message : 'Impossible de lier le compte Auth du partenaire.'
      );
    } finally {
      setRepairingPartner(false);
    }
  };

  const openEditPartnerModal = (p: PartnerProfile & { stats: PartnerAggregatedStats }) => {
    const linkedUser = users.find((u) => u.uid === p.uid);
    setEditingPartner(p);
    setEditPartnerFullName(p.fullName || '');
    setEditPartnerBusinessName(p.businessName || '');
    setEditPartnerPhone(p.phone || '');
    setEditPartnerRecoveryEmail(linkedUser?.recoveryEmail || '');
    setEditPartnerVerticalId(p.verticalId);
    setEditPartnerStatus(p.status);
    setEditPartnerIsExclusive(Boolean(p.isExclusive));
    setEditPartnerCommissionRate(
      typeof p.customCommissionRate === 'number' ? String(p.customCommissionRate) : ''
    );
    setEditPartnerPriceLabel(p.indicativePriceLabel || '');
    setEditPartnerBasePrice(String(p.basePriceFcfa ?? 0));
    setEditPartnerAvailability(p.availabilityNote || 'Disponible à Niamey');
    setEditPartnerBio(p.bio || '');
    setEditPartnerZones(p.zones && p.zones.length > 0 ? [...p.zones] : [availableZones[0] || NIAMEY_ZONES[0]]);
    setEditPartnerWarningCount(p.warningCount || 0);
  };

  const toggleEditPartnerZone = (zone: string) => {
    setEditPartnerZones((prev) =>
      prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]
    );
  };

  const handleSavePartnerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartner) return;
    setBanner(null);
    setSavingPartnerEdit(true);
    try {
      const parsedCommission =
        editPartnerCommissionRate.trim() !== ''
          ? Number(editPartnerCommissionRate)
          : undefined;
      const updated = await updatePartnerByAdmin(effectiveAdmin, editingPartner.uid, {
        fullName: editPartnerFullName,
        businessName: editPartnerBusinessName,
        phone: editPartnerPhone,
        recoveryEmail: editPartnerRecoveryEmail,
        verticalId: editPartnerVerticalId,
        status: editPartnerStatus,
        isExclusive: editPartnerIsExclusive,
        indicativePriceLabel: editPartnerPriceLabel,
        basePriceFcfa: parseInt(editPartnerBasePrice || '0', 10) || 0,
        zones: editPartnerZones,
        bio: editPartnerBio,
        availabilityNote: editPartnerAvailability,
        customCommissionRate: parsedCommission,
        warningCount: editPartnerWarningCount,
      });
      if (editPartnerRecoveryEmail.trim() && !users.some((u) => u.uid === editingPartner.uid)) {
        await saveUserRecoveryEmailByAdmin({
          adminUser: effectiveAdmin,
          targetUid: editingPartner.uid,
          targetRole: 'partner',
          targetName: editPartnerFullName || updated.fullName,
          targetPhone: editPartnerPhone || updated.phone,
          recoveryEmail: editPartnerRecoveryEmail,
        });
      }
      setEditingPartner(null);
      setBanner({
        type: 'success',
        text: `Compte partenaire "${updated.businessName}" mis à jour dans Firestore.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de la mise à jour du partenaire.',
      });
    } finally {
      setSavingPartnerEdit(false);
    }
  };

  const openSupportAccessModal = (target: {
    uid: string;
    role: 'client' | 'partner';
    fullName: string;
    businessName?: string;
    phone: string;
    syntheticEmail?: string;
    recoveryEmail?: string;
  }) => {
    setSupportAccessTarget(target);
  };

  const handleSendTransactionalEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (txEmailSending) return;
    setTxEmailError(null);
    setTxEmailSuccess(null);
    setTxEmailSending(true);
    try {
      const escapedBody = txEmailMessage
        .trim()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');
      const res = await sendTransactionalEmailByAdmin({
        adminUser: effectiveAdmin,
        to: txEmailTo,
        subject: txEmailSubject,
        text: txEmailMessage,
        html: `<div style="font-family:Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#1e293b;"><h2 style="margin:0 0 12px;color:#0c74c9;">MS-Bukata — Niamey</h2><p style="font-size:14px;line-height:1.6;">${escapedBody}</p></div>`,
      });
      setTxEmailSuccess(`E-mail envoyé avec succès à ${res.to} (ID : ${res.messageId}).`);
      setTxEmailSubject('');
      setTxEmailMessage('');
    } catch (err) {
      setTxEmailError(
        err instanceof Error
          ? err.message
          : 'Impossible d’envoyer l’e-mail via Brevo SMTP.'
      );
    } finally {
      setTxEmailSending(false);
    }
  };

  const handlePartnerStatusChange = async (
    partnerId: string,
    nextStatus: PartnerStatus
  ) => {
    setBanner(null);
    try {
      const updated = await updatePartnerStatusByAdmin(
        effectiveAdmin,
        partnerId,
        nextStatus
      );
      setBanner({
        type: 'success',
        text: `Statut de "${updated.businessName}" changé en ${nextStatus.toUpperCase()}.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  // Gestion Admins Handlers
  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setSavingAdminAction(true);
    try {
      const created = await createAdminByAdmin({
        actor: effectiveAdmin,
        fullName: newAdminName,
        phone: newAdminPhone,
        contactEmail: newAdminEmail || undefined,
        tempPassword: newAdminPassword,
      });
      setShowCreateAdminModal(false);
      setNewAdminName('');
      setNewAdminPhone('');
      setNewAdminEmail('');
      setNewAdminPassword('');
      setBanner({
        type: 'success',
        text: `Administrateur "${created.fullName}" créé dans /admins et /users sans interrompre votre session.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossible de créer l’administrateur.',
      });
    } finally {
      setSavingAdminAction(false);
    }
  };

  const handlePromoteUserToAdmin = async (user: UserProfile) => {
    if (
      !window.confirm(
        `Confirmer l’attribution des droits administrateur à "${user.fullName}" (+${user.phone}) ?`
      )
    ) {
      return;
    }
    setBanner(null);
    setSavingAdminAction(true);
    try {
      const promoted = await promoteUserToAdmin(effectiveAdmin, user.uid);
      setShowPromoteAdminModal(false);
      setPromoteSearch('');
      setBanner({
        type: 'success',
        text: `"${promoted.fullName}" dispose désormais des privilèges administrateur.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossible de promouvoir ce compte.',
      });
    } finally {
      setSavingAdminAction(false);
    }
  };

  const openEditAdminModal = (adm: AdminRecord) => {
    const linkedUser = users.find((u) => u.uid === adm.uid);
    setEditingAdminRecord(adm);
    setEditAdminName(adm.fullName);
    setEditAdminEmail(adm.email);
    setEditAdminPhone(linkedUser?.phone || '');
  };

  const handleSaveAdminEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdminRecord) return;
    setBanner(null);
    setSavingAdminAction(true);
    try {
      const updated = await updateAdminByAdmin(effectiveAdmin, editingAdminRecord.uid, {
        fullName: editAdminName,
        email: editAdminEmail,
        phone: editAdminPhone || undefined,
      });
      setEditingAdminRecord(null);
      setBanner({
        type: 'success',
        text: `Compte administrateur "${updated.fullName}" mis à jour.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de la modification.',
      });
    } finally {
      setSavingAdminAction(false);
    }
  };

  const handleRevokeAdmin = async (adm: AdminRecord) => {
    if (
      !window.confirm(
        `Révoquer l’accès administrateur de "${adm.fullName}" ? Ce compte repassera en rôle client.`
      )
    ) {
      return;
    }
    setBanner(null);
    try {
      await revokeAdminByAdmin(effectiveAdmin, adm.uid);
      setBanner({
        type: 'success',
        text: `Droits administrateur révoqués pour "${adm.fullName}".`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossible de révoquer cet administrateur.',
      });
    }
  };

  const openDeleteClientModal = (client: UserProfile) => {
    setDeletingClientTarget(client);
    setDeleteClientActivity(false);
    setDeleteClientError(null);
  };

  const handleConfirmDeleteClient = async () => {
    if (!deletingClientTarget || deletingClientBusy) return;
    setDeletingClientBusy(true);
    setDeleteClientError(null);
    setBanner(null);

    try {
      const targetName = deletingClientTarget.fullName;
      const targetUid = deletingClientTarget.uid;
      await deleteClientByAdmin(effectiveAdmin, targetUid, {
        deleteAssociatedActivity: deleteClientActivity,
      });
      if (inspectingClient?.uid === targetUid) {
        setInspectingClient(null);
      }
      setDeletingClientTarget(null);
      setBanner({
        type: 'success',
        text: `Le compte client "${targetName}" a été supprimé.`,
      });
      loadAdminData();
    } catch (err) {
      setDeleteClientError(
        err instanceof Error ? err.message : 'Impossible de supprimer ce compte client.'
      );
    } finally {
      setDeletingClientBusy(false);
    }
  };

  const handleSaveClientPhoneByAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingClient || savingClientPhone) return;
    setClientPhoneError(null);
    setSavingClientPhone(true);
    try {
      const updated = await updateClientPhoneByAdmin(
        effectiveAdmin,
        inspectingClient.uid,
        clientPhoneInput
      );
      setInspectingClient(updated);
      setEditingClientPhone(false);
      setBanner({
        type: 'success',
        text: `Numéro ${formatNigerPhoneDisplay(updated.phone)} enregistré pour ${updated.fullName}.`,
      });
      loadAdminData();
    } catch (err) {
      setClientPhoneError(
        err instanceof Error ? err.message : 'Impossible de mettre à jour le numéro.'
      );
    } finally {
      setSavingClientPhone(false);
    }
  };

  const handleWarning48h = async (req: ServiceRequest) => {
    setBanner(null);
    try {
      const updatedPartner = await issue48hWarningToPartner(
        effectiveAdmin,
        req.partnerId,
        req.id
      );
      setBanner({
        type: 'success',
        text: `Avertissement envoyé à ${updatedPartner.businessName} (Avertissements : ${updatedPartner.warningCount}/3).`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleMarkSingleCommissionPaid = async (reqId: string) => {
    setBanner(null);
    try {
      const updated = await markCommissionPaidByAdmin(effectiveAdmin, reqId);
      setBanner({
        type: 'success',
        text: `Commission de ${updated.commissionAmount?.toLocaleString('fr-FR')} FCFA marquée "Réglée".`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleMarkAllPartnerPaid = async (partnerId: string, businessName: string) => {
    setBanner(null);
    try {
      const count = await markAllPartnerCommissionsPaidByAdmin(
        effectiveAdmin,
        partnerId
      );
      setBanner({
        type: 'success',
        text: `${count} commission(s) de "${businessName}" marquée(s) comme réglée(s).`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleSaveCommissionGrid = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const itVal = parseInt(itRateInput, 10) || 12;
      const tutVal = parseInt(tutRateInput, 10) || 10;
      const elecVal = Math.min(12, Math.max(10, parseInt(elecDefaultInput, 10) || 11));

      await updateCommissionSettings(effectiveAdmin, {
        it_services: { defaultRate: itVal, settlementCycle: 'hebdomadaire' },
        tutoring: { defaultRate: tutVal, settlementCycle: 'mensuel' },
        electrical: {
          minRate: 10,
          maxRate: 12,
          defaultRate: elecVal,
          settlementCycle: 'apres_intervention',
        },
      });
      setBanner({
        type: 'success',
        text: 'Grille settings/commissions mise à jour avec succès.',
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleResolveDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingDispute) return;
    try {
      await resolveDisputeByAdmin({
        adminUser: effectiveAdmin,
        disputeId: resolvingDispute.id,
        status: resolutionStatus,
        adminResolutionNote: resolutionNote,
      });
      setResolvingDispute(null);
      setResolutionNote('');
      setBanner({
        type: 'success',
        text: `Litige #${resolvingDispute.id} résolu.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const toggleZoneSelection = (zone: string) => {
    setNewSelectedZones((prev) =>
      prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]
    );
  };

  if (!effectiveAdmin || effectiveAdmin.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center space-y-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 mt-8">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Console d&apos;administration réservée
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Vous devez être connecté avec un compte administrateur validé dans Firestore pour accéder à cette interface.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* En-tête et onglets */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Supervision Pilote Niamey · Base Cloud Firestore
              </p>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                Administration MS-Bukata
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Connecté en tant que Super Administrateur (
                {effectiveAdmin.phone
                  ? formatNigerPhoneDisplay(effectiveAdmin.phone)
                  : effectiveAdmin.fullName || 'Administrateur'}
                )
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1.5 self-start cursor-pointer shadow-2xs"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                <span>Changer mon mot de passe admin</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCreateFiliereModal(true)}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-xl transition-colors flex items-center gap-1.5 self-start cursor-pointer shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un service</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl overflow-x-auto">
            {(
              [
                ['dashboard', 'Vue d’ensemble'],
                [
                  'notifications',
                  unreadAdminNotifications.length > 0
                    ? `Notifications (${unreadAdminNotifications.length})`
                    : `Notifications (${adminNotifications.length})`,
                ],
                ['partners', `Partenaires (${partners.length})`],
                ['admins', `Admins (${admins.length})`],
                ['clients', `Clients (${users.filter((u) => u.role === 'client').length})`],
                ['services', `Services (${requests.length})`],
                ['commissions', 'Commissions'],
                ['disputes', `Litiges (${disputes.filter((d) => d.status === 'ouvert').length})`],
                ['collections', 'Collections Firebase'],
              ] as const
            ).map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => {
                  setActiveTab(tabKey);
                  if (searchParams.get('tab')) {
                    setSearchParams({});
                  }
                }}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === tabKey
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : tabKey === 'notifications' && unreadAdminNotifications.length > 0
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tabKey === 'notifications' && (
                  <Bell
                    className={`w-3.5 h-3.5 ${
                      unreadAdminNotifications.length > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : ''
                    }`}
                  />
                )}
                <span>{tabLabel}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Volume déclaré</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {totalDeclaredVolume.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Commissions à encaisser</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-800 dark:text-amber-400">
              {totalUnpaidCommissions.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Commissions encaissées</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {totalPaidCommissions.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Alertes &gt;48h</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
              {overdue48hList.length}
            </p>
          </div>
        </div>
      </section>

      {['partners', 'services', 'settings', 'requests', 'reviews'].some((name) =>
        collectionsStatus.find((c) => c.name === name && !c.exists)
      ) && (
        <div className="p-4 sm:p-5 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                Collections Firestore à matérialiser dans {firebaseConfig.firestoreDatabaseId}
              </p>
              <p className="text-slate-700 dark:text-slate-300">
                Manquantes actuellement :{' '}
                <span className="font-mono font-semibold">
                  {['partners', 'services', 'settings', 'requests', 'reviews']
                    .filter((name) => collectionsStatus.find((c) => c.name === name && !c.exists))
                    .join(', ')}
                </span>
                . Cliquez pour écrire les documents initiaux conformes au schéma.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleInitializeAllStarterCollections}
            disabled={collectionsLoading}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>
              {collectionsLoading ? 'Création en cours...' : 'Créer les 5 collections Firestore'}
            </span>
          </button>
        </div>
      )}

      {banner && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          {lastSentAlert && lastSentAlert.whatsappUrl && banner.type === 'success' && (
            <a
              href={lastSentAlert.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Alerter aussi via WhatsApp ({lastSentAlert.partnerName})</span>
            </a>
          )}
        </div>
      )}

      {/* Bannière temps réel des nouvelles demandes non lues */}
      {unreadAdminNotifications.length > 0 && activeTab !== 'notifications' && (
        <section className="rounded-2xl border-2 border-[#0C74C9]/40 dark:border-sky-700 bg-[#EBF4FF] dark:bg-sky-950/40 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#0C74C9] text-white flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {unreadAdminNotifications.length} nouvelle{unreadAdminNotifications.length > 1 ? 's' : ''} notification{unreadAdminNotifications.length > 1 ? 's' : ''} de demande client
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Alertez directement le prestataire concerné depuis l’administration (plateforme + WhatsApp).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Ouvrir les notifications ({unreadAdminNotifications.length})
              </button>
              <button
                type="button"
                onClick={() => void markAllNotificationsRead(effectiveAdmin.uid, true)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Tout marquer lu
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {unreadAdminNotifications.slice(0, 3).map((notif) => {
              const linkedReq = notif.requestId
                ? requests.find((r) => r.id === notif.requestId)
                : undefined;
              const isAlerted = Boolean(linkedReq && alertedRequestIds.has(linkedReq.id));
              return (
                <div
                  key={notif.id}
                  className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {notif.title}
                      </span>
                      {linkedReq && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                          Prestataire : {linkedReq.partnerBusinessName}
                        </span>
                      )}
                      {isAlerted && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold">
                          Prestataire alerté
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {notif.message}
                    </p>
                  </div>

                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    {linkedReq && (
                      <>
                        <button
                          type="button"
                          disabled={busyAlertReqId === linkedReq.id}
                          onClick={() => void handleQuickAlertPartner(linkedReq, notif.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FF9800] hover:bg-[#F59E0B] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {busyAlertReqId === linkedReq.id
                              ? 'Envoi...'
                              : 'Alerter le prestataire'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAlertTarget({ req: linkedReq, notifId: notif.id });
                            setAlertCustomNote('');
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Avec message
                        </button>
                        {(() => {
                          const partnerWaUrl = getAdminToPartnerNewRequestAlertWhatsAppUrl(
                            linkedReq,
                            getServiceShortTitle(linkedReq.verticalId),
                            undefined,
                            resolveRequestPartnerPhone(linkedReq, partners)
                          );
                          if (!partnerWaUrl) return null;
                          return (
                            <a
                              href={partnerWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          );
                        })()}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void markNotificationRead(effectiveAdmin.uid, notif.id, true)
                      }
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium cursor-pointer whitespace-nowrap"
                    >
                      Lu
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Onglet Notifications & Alertes Prestataires */}
      {activeTab === 'notifications' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0C74C9] text-white flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Notifications des demandes de service ({adminNotifications.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Recevez chaque nouvelle demande client en temps réel et alertez immédiatement le prestataire concerné (sur son espace partenaire + WhatsApp).
                </p>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setNotifFilter('all')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg font-semibold cursor-pointer whitespace-nowrap ${
                    notifFilter === 'all'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Toutes ({adminNotifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('unread')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg font-semibold cursor-pointer whitespace-nowrap ${
                    notifFilter === 'unread'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Non lues ({unreadAdminNotifications.length})
                </button>
              </div>

              {unreadAdminNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead(effectiveAdmin.uid, true)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Tout marquer comme lu</span>
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {displayedAdminNotifications.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {notifFilter === 'unread'
                    ? 'Aucune notification non lue pour le moment.'
                    : 'Aucune notification de demande de service reçue pour le moment.'}
                </p>
              </div>
            ) : (
              displayedAdminNotifications.map((notif) => {
                const linkedReq = notif.requestId
                  ? requests.find((r) => r.id === notif.requestId)
                  : undefined;
                const isAlerted = Boolean(linkedReq && alertedRequestIds.has(linkedReq.id));

                return (
                  <div
                    key={notif.id}
                    className={`py-4 px-3 rounded-xl my-1 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs ${
                      notif.read
                        ? 'bg-transparent'
                        : 'bg-[#EBF4FF]/70 dark:bg-sky-950/30 border border-[#0C74C9]/20 dark:border-sky-800/60'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0 max-w-3xl">
                      <div className="flex items-center flex-wrap gap-2">
                        {!notif.read && (
                          <span className="w-2 h-2 rounded-full bg-[#FF9800] shrink-0" />
                        )}
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {notif.title}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {new Date(notif.createdAt).toLocaleDateString('fr-FR')}{' '}
                          {new Date(notif.createdAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {linkedReq && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              linkedReq.status === 'terminee'
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                : linkedReq.status === 'en_cours'
                                ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                                : linkedReq.status === 'acceptee'
                                ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300'
                                : linkedReq.status === 'annulee' || linkedReq.status === 'refusee'
                                ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {linkedReq.status.toUpperCase()}
                          </span>
                        )}
                        {isAlerted && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                            Prestataire alerté
                          </span>
                        )}
                      </div>

                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        {notif.message}
                      </p>

                      {linkedReq && (
                        <div className="flex items-center flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                          <span>
                            <strong>Client :</strong> {linkedReq.clientName} (
                            <span className="font-mono tabular-nums">
                              {resolveRequestClientPhoneDisplay(linkedReq, users)}
                            </span>
                            )
                          </span>
                          <span>·</span>
                          <span>
                            <strong>Prestataire :</strong> {linkedReq.partnerBusinessName} (
                            <span className="font-mono tabular-nums">
                              {resolveRequestPartnerPhoneDisplay(linkedReq, partners)}
                            </span>
                            )
                          </span>
                          <span>·</span>
                          <span>
                            <strong>Zone :</strong> {linkedReq.niameyZone}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center flex-wrap gap-2 shrink-0">
                      {linkedReq && (
                        <>
                          <button
                            type="button"
                            disabled={busyAlertReqId === linkedReq.id}
                            onClick={() => void handleQuickAlertPartner(linkedReq, notif.id)}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {busyAlertReqId === linkedReq.id
                                ? 'Envoi...'
                                : 'Alerter le prestataire'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setAlertTarget({ req: linkedReq, notifId: notif.id });
                              setAlertCustomNote('');
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Alerte + note
                          </button>

                          {(() => {
                            const partnerWaUrl = getAdminToPartnerNewRequestAlertWhatsAppUrl(
                              linkedReq,
                              getServiceShortTitle(linkedReq.verticalId),
                              undefined,
                              resolveRequestPartnerPhone(linkedReq, partners)
                            );
                            if (!partnerWaUrl) return null;
                            return (
                              <a
                                href={partnerWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp</span>
                              </a>
                            );
                          })()}
                        </>
                      )}

                      {!notif.read && (
                        <button
                          type="button"
                          onClick={() =>
                            void markNotificationRead(effectiveAdmin.uid, notif.id, true)
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Marquer lu
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Formulaire d'envoi d'e-mail transactionnel via Cloud Function v2 & Brevo SMTP */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Envoyer un e-mail transactionnel (Brevo via Google Apps Script)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Envoi direct via votre relais Google Apps Script connecté à Brevo SMTP (plan gratuit Spark).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRelayConfig((v) => !v)}
                className="min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {showRelayConfig ? 'Masquer config relais' : 'Configurer URL relais'}
              </button>
            </div>

            {showRelayConfig && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-2.5 text-xs">
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Dans Google Apps Script, vérifiez que le déploiement Web App est réglé sur{' '}
                  <strong>« Exécuter en tant que : Moi »</strong> et{' '}
                  <strong>« Qui a accès : Tout le monde » (Anyone)</strong>. Sinon, Google renvoie une erreur HTTP 401 bloquée par le navigateur.
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    URL Web App (/exec)
                  </label>
                  <input
                    type="url"
                    value={relayUrlInput}
                    onChange={(e) => setRelayUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className={inputBaseClass}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetRelayUrlOverride();
                      const defaults = getRelayConfig();
                      setRelayUrlInput(defaults.relayUrl);
                      setTxEmailError(null);
                      setTxEmailSuccess('URL du relais réinitialisée sur la valeur par défaut.');
                    }}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                  >
                    Réinitialiser
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxEmailError(null);
                      setTxEmailSuccess(null);
                      try {
                        const saved = saveRelayUrlOverride(relayUrlInput);
                        setTxEmailSuccess(`URL du relais enregistrée : ${saved}`);
                      } catch (err) {
                        setTxEmailError(
                          err instanceof Error ? err.message : 'URL de relais invalide.'
                        );
                      }
                    }}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold cursor-pointer"
                  >
                    Enregistrer l’URL
                  </button>
                </div>
              </div>
            )}

            {txEmailError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-800 dark:text-rose-200">
                {txEmailError}
              </div>
            )}

            {txEmailSuccess && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{txEmailSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSendTransactionalEmail} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Destinataire (e-mail) *
                </label>
                <input
                  type="email"
                  required
                  value={txEmailTo}
                  onChange={(e) => setTxEmailTo(e.target.value)}
                  placeholder="client.ou.partenaire@gmail.com"
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Objet *
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={txEmailSubject}
                  onChange={(e) => setTxEmailSubject(e.target.value)}
                  placeholder="Ex : Confirmation de votre dossier MS-Bukata"
                  className={inputBaseClass}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Message *
                </label>
                <textarea
                  required
                  rows={3}
                  value={txEmailMessage}
                  onChange={(e) => setTxEmailMessage(e.target.value)}
                  placeholder="Rédigez le message à transmettre par e-mail..."
                  className={textareaBaseClass}
                />
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={txEmailSending}
                  className="min-h-[40px] px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{txEmailSending ? 'Envoi en cours...' : 'Envoyer l’e-mail'}</span>
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* Onglet 1 : Dashboard */}
      {activeTab === 'dashboard' && (
        <div className="space-y-8">
          {overdue48hList.length > 0 && (
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-300 dark:border-amber-800 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Dépassement du délai de déclaration 48h ({overdue48hList.length})
                  </h2>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {overdue48hList.map((req) => {
                  const elapsed = getHoursElapsedSinceStart(req);
                  return (
                    <div
                      key={req.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-xs space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          #{req.id} · {req.partnerBusinessName}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400">
                          Client : {req.clientName} ·{' '}
                          <strong className="font-mono tabular-nums text-red-700 dark:text-red-400">
                            {elapsed}h écoulées
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {(() => {
                          const partnerPhone = resolveRequestPartnerPhone(req, partners);
                          if (!partnerPhone) return null;
                          return (
                            <a
                              href={getAdminToPartnerReminderWhatsAppUrl(
                                partnerPhone,
                                req.partnerBusinessName,
                                'overdue_48h',
                                `#${req.id}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => handleWarning48h(req)}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-lg cursor-pointer"
                        >
                          Avertissement (+1)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Demandes par verticale
              </h2>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={verticalStatsData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#334155' : '#e2e8f0'}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
                      stroke={isDark ? '#475569' : '#cbd5e1'}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
                      stroke={isDark ? '#475569' : '#cbd5e1'}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.05)' }}
                      contentStyle={{
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#334155' : '#e2e8f0',
                        borderRadius: '0.75rem',
                        color: isDark ? '#f8fafc' : '#0f172a',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="totalDemandes"
                      name="Total"
                      fill={isDark ? '#38bdf8' : '#0f172a'}
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="terminees"
                      name="Terminées"
                      fill={isDark ? '#10b981' : '#059669'}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Commissions (FCFA)
              </h2>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={verticalStatsData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDark ? '#334155' : '#e2e8f0'}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
                      stroke={isDark ? '#475569' : '#cbd5e1'}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: isDark ? '#94a3b8' : '#475569' }}
                      stroke={isDark ? '#475569' : '#cbd5e1'}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.05)' }}
                      contentStyle={{
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        borderColor: isDark ? '#334155' : '#e2e8f0',
                        borderRadius: '0.75rem',
                        color: isDark ? '#f8fafc' : '#0f172a',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="commissionsDues"
                      name="Dues"
                      fill={isDark ? '#f59e0b' : '#d97706'}
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="commissionsReglees"
                      name="Réglées"
                      fill={isDark ? '#10b981' : '#059669'}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="mt-8">
            <D3CategoryComparisonChart data={d3ComparisonData} />
          </div>
        </div>
      )}

      {/* Onglet 2 : Partenaires (Création, Recherche, Modification, Suspension) */}
      {activeTab === 'partners' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Gestion des comptes partenaires ({partners.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Créez, modifiez les fiches métiers, ajustez les commissions personnalisées ou suspendez les prestataires.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreatePartnerError(null);
                if (
                  services.length > 0 &&
                  !services.some((s) => s.id === newPartnerVerticalId)
                ) {
                  setNewPartnerVerticalId(services[0].id);
                }
                setShowCreatePartnerModal(true);
              }}
              className="min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl flex items-center gap-2 cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>Nouveau compte partenaire</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={partnerSearch}
                onChange={(e) => setPartnerSearch(e.target.value)}
                placeholder="Rechercher par entreprise, nom, téléphone ou zone..."
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  ['all', `Tous (${partners.length})`],
                  ['actif', `Actifs (${partners.filter((p) => p.status === 'actif').length})`],
                  [
                    'en_validation',
                    `En validation (${partners.filter((p) => p.status === 'en_validation').length})`,
                  ],
                  [
                    'suspendu',
                    `Suspendus (${partners.filter((p) => p.status === 'suspendu').length})`,
                  ],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPartnerStatusFilter(st)}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                    partnerStatusFilter === st
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredPartners.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucun compte partenaire ne correspond à ce filtre.
              </p>
            ) : (
              filteredPartners.map((p, idx) => {
                const docKey = String(p.uid || idx);
                const statusLabel = (p.status || 'en_validation').toUpperCase();
                const effectiveRate =
                  typeof p.customCommissionRate === 'number'
                    ? p.customCommissionRate
                    : getDefaultCommissionForVertical(p.verticalId);

                return (
                  <div
                    key={docKey}
                    className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 max-w-3xl">
                      <div className="flex items-center flex-wrap gap-2 text-xs">
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {p.businessName || '(Fiche sans nom commercial)'}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">{p.fullName || '—'}</span>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          +{p.phone || '—'}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`font-semibold ${
                            p.status === 'actif'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : p.status === 'suspendu'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {statusLabel}
                        </span>
                        {p.isExclusive && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-semibold">
                            Exclusif
                          </span>
                        )}
                        {p.warningCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-[10px] font-mono font-semibold">
                            {p.warningCount}/3 avert.
                          </span>
                        )}
                        {String(p.uid).startsWith('partner-') && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[10px] font-semibold">
                            Accès Auth non lié
                          </span>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {getServiceShortTitle(p.verticalId)}
                        </span>
                        <span>·</span>
                        <span className="font-mono">
                          Commission : {effectiveRate}%
                          {typeof p.customCommissionRate === 'number' ? ' (perso.)' : ' (grille)'}
                        </span>
                        <span>·</span>
                        <span>Tarif : {p.indicativePriceLabel || 'Sur devis'}</span>
                        <span>·</span>
                        <span>Zones : {(p.zones || []).join(', ') || 'Niamey'}</span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {p.bio || 'Aucune biographie renseignée.'}
                      </p>
                      {(() => {
                        const linkedPartnerUser = users.find((u) => u.uid === p.uid);
                        return (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            E-mail de récupération :{' '}
                            <span className="font-mono text-slate-700 dark:text-slate-300">
                              {linkedPartnerUser?.recoveryEmail || 'Non renseigné'}
                            </span>
                          </p>
                        );
                      })()}
                    </div>

                    <div className="flex items-center flex-wrap gap-2 shrink-0">
                      {String(p.uid).startsWith('partner-') && (
                        <button
                          type="button"
                          onClick={() => {
                            setRepairError(null);
                            setRepairPassword('');
                            setRepairPartnerTarget(p);
                          }}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/50 dark:hover:bg-amber-900/80 border border-amber-300 dark:border-amber-700 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Lier l’accès Auth</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditPartnerModal(p)}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Modifier</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const linkedPartnerUser = users.find((u) => u.uid === p.uid);
                          openSupportAccessModal({
                            uid: String(p.uid),
                            role: 'partner',
                            fullName: p.fullName || p.businessName,
                            businessName: p.businessName,
                            phone: p.phone,
                            syntheticEmail: linkedPartnerUser?.syntheticEmail,
                            recoveryEmail: linkedPartnerUser?.recoveryEmail,
                          });
                        }}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Aide accès</span>
                      </button>

                      {p.status !== 'actif' && (
                        <button
                          type="button"
                          onClick={() => handlePartnerStatusChange(String(p.uid), 'actif')}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Activer</span>
                        </button>
                      )}
                      {p.status !== 'suspendu' && (
                        <button
                          type="button"
                          onClick={() => handlePartnerStatusChange(String(p.uid), 'suspendu')}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Suspendre</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (
                            window.confirm(
                              `Supprimer ce document partenaire (${p.businessName || docKey}) ?`
                            )
                          ) {
                            await deletePartnerByAdmin(effectiveAdmin, String(p.uid));
                            loadAdminData();
                          }
                        }}
                        className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg flex items-center gap-1 cursor-pointer"
                        title="Supprimer ce partenaire"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Onglet Administrateurs */}
      {activeTab === 'admins' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Comptes administrateurs ({admins.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Synchronisés entre <span className="font-mono">/admins/&#123;uid&#125;</span> et{' '}
                  <span className="font-mono">/users/&#123;uid&#125;</span>. Le Super Admin principal est protégé contre toute révocation.
                </p>
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowPromoteAdminModal(true)}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <UserCog className="w-4 h-4" />
                <span>Promouvoir un compte existant</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateAdminModal(true)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Nouvel administrateur</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {admins.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucun document dans /admins pour le moment.
              </p>
            ) : (
              admins.map((adm) => {
                const linkedUser = users.find((u) => u.uid === adm.uid);
                const isSelf = adm.uid === effectiveAdmin.uid;
                const isSuperAdmin = adm.email.toLowerCase() === SUPER_ADMIN_EMAIL;
                const cannotRevoke = isSelf || isSuperAdmin;

                return (
                  <div
                    key={adm.uid}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {adm.fullName}
                        </span>
                        {isSuperAdmin && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Super Admin principal</span>
                          </span>
                        )}
                        {isSelf && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold">
                            Session actuelle
                          </span>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-2 text-slate-600 dark:text-slate-400">
                        <span className="font-mono">{adm.email}</span>
                        {linkedUser?.phone && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              +{linkedUser.phone}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>
                          Créé le{' '}
                          {adm.createdAt
                            ? new Date(adm.createdAt).toLocaleDateString('fr-FR')
                            : '—'}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                        UID : {adm.uid}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAdminModal(adm)}
                        className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Modifier</span>
                      </button>
                      <button
                        type="button"
                        disabled={cannotRevoke}
                        onClick={() => handleRevokeAdmin(adm)}
                        title={
                          isSuperAdmin
                            ? 'Le Super Admin principal ne peut pas être révoqué'
                            : isSelf
                            ? 'Vous ne pouvez pas révoquer votre propre accès'
                            : 'Révoquer les droits administrateur'
                        }
                        className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Révoquer</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Onglet 3 : Commissions */}
      {activeTab === 'commissions' && (
        <div className="space-y-8">
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Commissions par partenaire
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {partners.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Aucun partenaire enregistré pour le suivi des commissions.
                </p>
              ) : (
                partners.map((p) => (
                  <div
                    key={p.uid}
                    className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-slate-900 dark:text-slate-100">
                        {p.businessName}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        Total dû :{' '}
                        <strong className="text-amber-800 dark:text-amber-400">
                          {p.stats.unpaidCommissionTotal.toLocaleString('fr-FR')} FCFA
                        </strong>{' '}
                        · Réglé : {p.stats.paidCommissionTotal.toLocaleString('fr-FR')} FCFA
                      </p>
                    </div>

                    {p.stats.unpaidCommissionTotal > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMarkAllPartnerPaid(p.uid, p.businessName)}
                        className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Marquer tout réglé</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>

          {unpaidCommissionRequests.length > 0 && (
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Commissions individuelles en attente ({unpaidCommissionRequests.length})
              </h2>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {unpaidCommissionRequests.map((req) => (
                  <div
                    key={req.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-slate-900 dark:text-slate-100">
                        #{req.id} · {req.partnerBusinessName} ({getServiceShortTitle(req.verticalId)})
                      </p>
                      <p className="text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                        Montant déclaré : {(req.declaredAmount || 0).toLocaleString('fr-FR')} FCFA ·
                        Commission ({req.commissionRate || 0}%) :{' '}
                        <strong className="text-amber-800 dark:text-amber-400">
                          {(req.commissionAmount || 0).toLocaleString('fr-FR')} FCFA
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkSingleCommissionPaid(req.id)}
                      className="min-h-[36px] px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg cursor-pointer shrink-0"
                    >
                      Marquer réglée
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Grille de commission (settings/commissions)
            </h2>
            <form onSubmit={handleSaveCommissionGrid} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Services informatiques
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    value={itRateInput}
                    onChange={(e) => setItRateInput(e.target.value)}
                    className="w-20 min-h-[40px] px-3 font-mono font-bold text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs font-mono text-slate-700 dark:text-slate-300">%</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Encadrement scolaire
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    value={tutRateInput}
                    onChange={(e) => setTutRateInput(e.target.value)}
                    className="w-20 min-h-[40px] px-3 font-mono font-bold text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs font-mono text-slate-700 dark:text-slate-300">%</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Dépannage électrique
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    value={elecDefaultInput}
                    onChange={(e) => setElecDefaultInput(e.target.value)}
                    className="w-20 min-h-[40px] px-3 font-mono font-bold text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs font-mono text-slate-700 dark:text-slate-300">
                    % (10 à 12%)
                  </span>
                </div>
              </div>

              <div className="md:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Enregistrer la grille
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Onglet 4 : Litiges */}
      {activeTab === 'disputes' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-slate-800 dark:text-slate-200" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Litiges ({disputes.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {disputes.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucun litige signalé pour le moment.
              </p>
            ) : (
              disputes.map((d) => (
                <div
                  key={d.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-slate-100">
                      #{d.id} · Demande #{d.requestId} ({d.status})
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 mt-1">{d.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResolvingDispute(d);
                      setResolutionStatus('resolu_client');
                      setResolutionNote(d.adminResolutionNote || '');
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-lg cursor-pointer shrink-0"
                  >
                    Statuer
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Onglet Clients Connectés */}
      {activeTab === 'clients' && (() => {
        const allClientUsers = users.filter((u) => u.role === 'client');
        const q = clientSearch.trim().toLowerCase();
        const filteredClients = q
          ? allClientUsers.filter((c) => {
              const resolvedPhone = resolveClientPhoneNumber(c, requests);
              return (
                c.fullName.toLowerCase().includes(q) ||
                (resolvedPhone || '').toLowerCase().includes(q) ||
                c.syntheticEmail.toLowerCase().includes(q) ||
                (c.recoveryEmail || '').toLowerCase().includes(q) ||
                (c.niameyZone || '').toLowerCase().includes(q)
              );
            })
          : allClientUsers;

        return (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Clients inscrits et connectés ({allClientUsers.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Liste de tous les clients ayant créé un compte ou s&apos;étant connectés sur la plateforme.
                </p>
              </div>
              {allClientUsers.length > 0 && (
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Rechercher un client..."
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 p-3.5 text-[11px] text-sky-950 dark:text-sky-200 leading-relaxed space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                <span>Support WhatsApp — Procédure manuelle en cas de mot de passe oublié</span>
              </p>
              <p>
                Les comptes avec e-mail vérifié (ou Google) utilisent le lien autonome{' '}
                <em>« Mot de passe oublié ? &gt; Par e-mail »</em> sur{' '}
                <span className="font-mono">/connexion</span>. Pour les comptes uniquement téléphone,
                vérifiez l’identité de l’utilisateur sur WhatsApp puis guidez-le selon la procédure
                manuelle (aucun changement de mot de passe n’est effectué depuis l’interface admin).
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredClients.length === 0 ? (
                <p className="py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                  {allClientUsers.length === 0
                    ? 'Aucun client enregistré pour le moment.'
                    : 'Aucun client ne correspond à votre recherche.'}
                </p>
              ) : (
                filteredClients.map((client) => {
                  const clientReqs = requests.filter((r) => r.clientId === client.uid);
                  const resolvedPhone = resolveClientPhoneNumber(client, requests);
                  return (
                    <div
                      key={client.uid}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingClientPhone(false);
                              setClientPhoneError(null);
                              setInspectingClient(client);
                            }}
                            className="font-bold text-slate-900 dark:text-slate-100 text-sm hover:underline text-left cursor-pointer"
                          >
                            {client.fullName}
                          </button>
                          <span className="text-slate-400">·</span>
                          {resolvedPhone ? (
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 font-semibold">
                              {formatNigerPhoneDisplay(resolvedPhone)}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-medium">
                              Numéro non renseigné
                            </span>
                          )}
                          {client.niameyZone && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-700 dark:text-slate-300">
                                {client.niameyZone}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-slate-500 dark:text-slate-400">
                          Email : {client.syntheticEmail}{' '}
                          {client.recoveryEmail &&
                          client.recoveryEmail.toLowerCase() !==
                            client.syntheticEmail.toLowerCase()
                            ? `(${client.recoveryEmail})`
                            : ''}{' '}
                          · Inscription :{' '}
                          {client.createdAt
                            ? new Date(client.createdAt).toLocaleDateString('fr-FR')
                            : 'Session active'}
                        </p>
                      </div>
                      <div className="shrink-0 flex items-center flex-wrap gap-2">
                        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg text-right">
                          <p className="font-bold text-slate-900 dark:text-slate-100">
                            {clientReqs.length} demande(s)
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">effectuée(s)</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openSupportAccessModal({
                              uid: client.uid,
                              role: 'client',
                              fullName: client.fullName,
                              phone: resolvedPhone || client.phone,
                              syntheticEmail: client.syntheticEmail,
                              recoveryEmail: client.recoveryEmail,
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Aide accès</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingClientPhone(false);
                            setClientPhoneError(null);
                            setInspectingClient(client);
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Voir profil &amp; avis
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteClientModal(client)}
                          title="Supprimer ce compte client"
                          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Supprimer</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        );
      })()}

      {/* Onglet Services & Demandes */}
      {activeTab === 'services' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Catalogue des prestations ({services.length}) &amp; Demandes ({requests.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Classez vos prestations par catégorie, ajoutez de nouveaux métiers ou consultez les demandes soumises.
              </p>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              {services.length === 0 && serviceCategories.length === 0 && (
                <button
                  type="button"
                  onClick={handleInitializeCollections}
                  disabled={collectionsLoading}
                  className="min-h-[38px] px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Database className="w-4 h-4" />
                  <span>Initialiser catégories &amp; {DEFAULT_SERVICES.length} prestations</span>
                </button>
              )}
              <button
                type="button"
                onClick={openCreateCategoryModal}
                className="min-h-[38px] px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <FolderTree className="w-4 h-4" />
                <span>Nouvelle catégorie</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateFiliereModal(true)}
                className="min-h-[38px] px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un service</span>
              </button>
            </div>
          </div>

          {/* Gestion des catégories Firestore (/serviceCategories) */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Catégories de services (/serviceCategories · {orderedCategoriesForAdmin.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Définissez l’ordre d’affichage, le libellé et la disponibilité de chaque catégorie métier.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {orderedCategoriesForAdmin.map((cat) => {
                const count = services.filter((s) => (s.categoryId || 'autres') === cat.id).length;
                return (
                  <div
                    key={cat.id}
                    className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                      cat.isActive
                        ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 opacity-75'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          #{cat.order}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {cat.label}
                        </span>
                        {!cat.isActive && (
                          <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                            Masquée
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {cat.description}
                      </p>
                      <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                        {count} prestation{count > 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditCategoryModal(cat)}
                        className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                        title="Modifier cette catégorie"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {count === 0 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md cursor-pointer"
                          title="Supprimer cette catégorie vide"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Filtre par catégorie */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setServiceCategoryFilter('all')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 cursor-pointer ${
                serviceCategoryFilter === 'all'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                  : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
              }`}
            >
              Toutes ({services.length})
            </button>
            {categoriesList.map((cat) => {
              const count = services.filter((s) => (s.categoryId || 'autres') === cat.id).length;
              if (count === 0) return null;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setServiceCategoryFilter(cat.id)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 cursor-pointer ${
                    serviceCategoryFilter === cat.id
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  {cat.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAdminServices.map((srv) => {
              const srvReqs = requests.filter((r) => r.verticalId === srv.id);
              return (
                <div
                  key={srv.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 block">
                          {srv.categoryLabel || 'Autres prestations'}
                        </span>
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-0.5">
                          {srv.title}
                        </h3>
                      </div>
                      {services.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFiliere(srv.id, srv.title)}
                          className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer shrink-0"
                          title="Supprimer ce service"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {srv.description}
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        Catégorie :
                      </label>
                      <select
                        value={srv.categoryId || 'autres'}
                        onChange={(e) => handleReclassifyService(srv.id, e.target.value)}
                        aria-label={`Catégorie de ${srv.title}`}
                        className="min-h-[30px] max-w-[190px] px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                      >
                        {categoriesList.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {srv.billingModelLabel}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-bold">
                        {srvReqs.length} demande{srvReqs.length > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Toutes les demandes de prestations enregistrées
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {requests.length === 0 ? (
                <p className="py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Aucune demande de prestation enregistrée.
                </p>
              ) : (
                requests.map((req) => {
                  const isAlerted = alertedRequestIds.has(req.id);
                  return (
                    <div
                      key={req.id}
                      className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            #{req.id} · {getServiceShortTitle(req.verticalId)}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              req.status === 'terminee'
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                : req.status === 'en_cours'
                                ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                                : req.status === 'acceptee'
                                ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300'
                                : req.status === 'annulee' || req.status === 'refusee'
                                ? 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {req.status.toUpperCase()}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300">
                            {req.niameyZone}
                          </span>
                          {isAlerted && (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold">
                              Prestataire alerté
                            </span>
                          )}
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong>Client :</strong> {req.clientName} ({resolveRequestClientPhoneDisplay(req, users)}) →{' '}
                          <strong>Partenaire :</strong> {req.partnerBusinessName} ({resolveRequestPartnerPhoneDisplay(req, partners)})
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 italic">
                          &quot;{req.description}&quot;
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                        <div className="text-left sm:text-right space-y-1">
                          <p className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {req.declaredAmount
                              ? `${req.declaredAmount.toLocaleString('fr-FR')} FCFA`
                              : 'Non chiffré'}
                          </p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                            {new Date(req.createdAt).toLocaleDateString('fr-FR')}{' '}
                            {new Date(req.createdAt).toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        </div>

                        {(req.status === 'en_attente' ||
                          req.status === 'acceptee' ||
                          req.status === 'en_cours') && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyAlertReqId === req.id}
                              onClick={() => void handleQuickAlertPartner(req)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FF9800] hover:bg-[#F59E0B] text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>
                                {busyAlertReqId === req.id
                                  ? 'Envoi...'
                                  : 'Alerter prestataire'}
                              </span>
                            </button>
                            {(() => {
                              const partnerWaUrl = getAdminToPartnerNewRequestAlertWhatsAppUrl(
                                req,
                                getServiceShortTitle(req.verticalId),
                                undefined,
                                resolveRequestPartnerPhone(req, partners)
                              );
                              if (!partnerWaUrl) return null;
                              return (
                                <a
                                  href={partnerWaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WhatsApp</span>
                                </a>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* Onglet Collections Firebase */}
      {activeTab === 'collections' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    Collections Cloud Firestore (
                    {collectionsStatus.filter((c) => c.exists).length}/
                    {collectionsStatus.length || 13} actives)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Base connectée :{' '}
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {firebaseConfig.projectId}
                    </span>{' '}
                    /{' '}
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {firebaseConfig.firestoreDatabaseId}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={refreshCollectionsInspector}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${collectionsLoading ? 'animate-spin' : ''}`}
                  />
                  <span>Actualiser</span>
                </button>
                <button
                  type="button"
                  onClick={handleInitializeCollections}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Initialiser services &amp; settings</span>
                </button>
                <button
                  type="button"
                  onClick={handleInitializeAllStarterCollections}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Créer aussi partners, requests &amp; reviews</span>
                </button>
                <button
                  type="button"
                  onClick={handlePurgeLegacyTempPasswordFields}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-amber-900 dark:text-amber-100 bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/50 dark:hover:bg-amber-900/70 border border-amber-300 dark:border-amber-700 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Nettoyer les anciens champs de mot de passe</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncPartnerPublicProfiles}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#0C74C9] hover:bg-[#0072CE] rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${collectionsLoading ? 'animate-spin' : ''}`} />
                  <span>Synchroniser les profils publics</span>
                </button>
                <button
                  type="button"
                  onClick={handleMaskPendingRequestsPartnerPhone}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Masquer partnerPhone sur demandes non acceptées</span>
                </button>
              </div>
            </div>

            {syncPublicReport && (
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">
                    Rapport de synchronisation partners → partnerPublic
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-md font-semibold ${
                      syncPublicReport.countsMatch
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {syncPublicReport.countsMatch
                      ? `Comptes égaux : partners (${syncPublicReport.partnersCount}) = partnerPublic (${syncPublicReport.partnerPublicCount})`
                      : `Écart détecté : partners (${syncPublicReport.partnersCount}) ≠ partnerPublic (${syncPublicReport.partnerPublicCount})`}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono tabular-nums">
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">partners lus</span>
                    <strong className="text-sm text-slate-900 dark:text-slate-100">
                      {syncPublicReport.totalPartnersRead}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">partnerPublic créés</span>
                    <strong className="text-sm text-emerald-700 dark:text-emerald-400">
                      {syncPublicReport.createdCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">mis à jour</span>
                    <strong className="text-sm text-blue-700 dark:text-blue-400">
                      {syncPublicReport.updatedCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">ignorés</span>
                    <strong className="text-sm text-slate-700 dark:text-slate-300">
                      {syncPublicReport.ignoredCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">en erreur / invalides</span>
                    <strong
                      className={`text-sm ${
                        syncPublicReport.errorCount > 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {syncPublicReport.errorCount}
                    </strong>
                  </div>
                </div>
                {(syncPublicReport.invalidProfiles.length > 0 ||
                  syncPublicReport.errors.length > 0) && (
                  <div className="space-y-1.5 pt-1">
                    <p className="font-semibold text-red-700 dark:text-red-400">
                      Profils non conformes ou en erreur (non synchronisés) :
                    </p>
                    <ul className="space-y-1">
                      {[...syncPublicReport.invalidProfiles, ...syncPublicReport.errors].map(
                        (item, idx) => (
                          <li
                            key={`${item.uid}-${idx}`}
                            className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800/60 text-[11px]"
                          >
                            <span className="font-mono font-semibold">{item.uid}</span> ·{' '}
                            <strong>{item.businessName}</strong> — {item.reason}
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {maskRequestsReport && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">
                    Rapport de masquage partnerPhone (demandes en_attente / refusee / annulee)
                  </h3>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    Demandes acceptee, en_cours et terminee préservées intactes
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">analysées</span>
                    <strong className="text-sm text-slate-900 dark:text-slate-100">
                      {maskRequestsReport.scannedCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">modifiées</span>
                    <strong className="text-sm text-emerald-700 dark:text-emerald-400">
                      {maskRequestsReport.updatedCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">ignorées</span>
                    <strong className="text-sm text-slate-700 dark:text-slate-300">
                      {maskRequestsReport.ignoredCount}
                    </strong>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 block">en erreur</span>
                    <strong
                      className={`text-sm ${
                        maskRequestsReport.errorCount > 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {maskRequestsReport.errorCount}
                    </strong>
                  </div>
                </div>
                {maskRequestsReport.errors.length > 0 && (
                  <ul className="space-y-1">
                    {maskRequestsReport.errors.map((item, idx) => (
                      <li
                        key={`${item.id}-${idx}`}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800/60 text-[11px]"
                      >
                        <span className="font-mono font-semibold">{item.id}</span> — {item.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Dans Cloud Firestore, une collection n’apparaît dans la console Firebase qu’après l’enregistrement de son premier document. Les collections de configuration et système (
              <span className="font-mono text-slate-800 dark:text-slate-100">
                admins, users, settings, serviceCategories, services, zones, notifications, auditLogs
              </span>
              ) sont créées via le bouton ci-dessus ; les collections métier (
              <span className="font-mono text-slate-800 dark:text-slate-100">
                partners, partnerPublic, requests, reviews, disputes
              </span>
              ) apparaissent dès le premier enregistrement réel.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {collectionsStatus.map((col) => (
                <div
                  key={col.name}
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    col.exists
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                      /{col.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                        col.exists
                          ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {col.exists ? `${col.docCount} doc(s)` : 'En attente'}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">{col.label}</p>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    {col.description}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <span>Traçabilité des actions critiques (/logs · {traceabilityLogs.length})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Journal immuable traçant créations d’utilisateurs, changements de statuts et mises à jour de commission.
                </p>
              </div>
              <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                Firestore: collection('logs')
              </span>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {traceabilityLogs.length === 0 ? (
                <p className="py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Aucun log de traçabilité enregistré pour le moment.
                </p>
              ) : (
                traceabilityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {log.action}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            log.actorRole === 'admin'
                              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300'
                              : log.actorRole === 'partner'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                          }`}
                        >
                          {log.actorRole.toUpperCase()} · {log.actorName}
                        </span>
                        <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                          /{log.targetCollection}/{log.targetId}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{log.details}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono shrink-0">
                      {new Date(log.createdAt).toLocaleString('fr-FR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Journal d’audit administratif (/auditLogs · {auditLogs.length})
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Aucune entrée dans le journal d’audit pour le moment.
                </p>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {log.action} ·{' '}
                        <span className="text-emerald-700 dark:text-emerald-400">
                          /{log.targetCollection}/{log.targetId}
                        </span>
                      </p>
                      <p className="text-slate-600 dark:text-slate-400">{log.details}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono shrink-0">
                      {new Date(log.createdAt).toLocaleString('fr-FR')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Modal Création Partenaire */}
      {showCreatePartnerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Nouveau partenaire (Seconde instance Firebase App)
            </h3>

            <form onSubmit={handleCreatePartner} className="mt-4 space-y-3.5 text-xs">
              {createPartnerError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-medium">
                  {createPartnerError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Entreprise / Nom commercial *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Élec Service Niamey"
                    value={newBusinessName}
                    onChange={(e) => setNewBusinessName(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Responsable *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Ibrahim Moussa"
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Téléphone (+227) *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="97 88 99 00"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Mot de passe (min. 6 caractères) *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    placeholder="Partenaire2026!"
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Adresse e-mail de récupération (pour réinitialisation MDP)
                </label>
                <input
                  type="email"
                  placeholder="partenaire@gmail.com"
                  value={newPartnerRecoveryEmail}
                  onChange={(e) => setNewPartnerRecoveryEmail(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prestation / Filière *
                  </label>
                  <select
                    value={newPartnerVerticalId}
                    onChange={(e) => setNewPartnerVerticalId(e.target.value as VerticalId)}
                    required
                    className={inputBaseClass}
                  >
                    {partnerModalServiceGroups.length === 0 ? (
                      <option value="">Aucun service enregistré en base</option>
                    ) : (
                      partnerModalServiceGroups.map(({ category, services: groupSvcs }) => (
                        <optgroup key={category.id} label={category.label}>
                          {groupSvcs.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.shortTitle}
                            </option>
                          ))}
                        </optgroup>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Pourcentage (%) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    required
                    placeholder="12"
                    value={newCommissionRate}
                    onChange={(e) => setNewCommissionRate(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Statut *
                  </label>
                  <select
                    value={newInitialStatus}
                    onChange={(e) => setNewInitialStatus(e.target.value as PartnerStatus)}
                    className={inputBaseClass}
                  >
                    <option value="actif">Actif</option>
                    <option value="en_validation">En validation</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tarif indicatif *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 15 000 – 35 000 FCFA / intervention"
                    value={newPriceLabel}
                    onChange={(e) => setNewPriceLabel(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tarif de base (FCFA)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newBasePrice}
                    onChange={(e) => setNewBasePrice(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Disponibilité
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Disponible 7j/7 à Niamey"
                    value={newAvailability}
                    onChange={(e) => setNewAvailability(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <label className="flex items-center gap-2 pt-4 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newIsExclusive}
                    onChange={(e) => setNewIsExclusive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Partenaire exclusif MS-Bukata
                  </span>
                </label>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Zones d’intervention à Niamey *
                </label>
                <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60">
                  {availableZones.map((zone) => {
                    const checked = newSelectedZones.includes(zone);
                    return (
                      <label key={zone} className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleZoneSelection(zone)}
                          className="rounded border-slate-300 dark:border-slate-700 text-emerald-600"
                        />
                        <span className="truncate">{zone}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bio / Expérience *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Ex: 10 ans d'expérience en maintenance et dépannage à Niamey..."
                  value={newBio}
                  onChange={(e) => setNewBio(e.target.value)}
                  className={textareaBaseClass}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setCreatePartnerError(null);
                    setShowCreatePartnerModal(false);
                  }}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={creatingPartner}
                  className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{creatingPartner ? 'Création...' : 'Créer le partenaire'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Réparation Lien Auth Partenaire */}
      {repairPartnerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Lier l’accès Firebase Auth · {repairPartnerTarget.businessName}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Ce profil partenaire (<span className="font-mono">+{repairPartnerTarget.phone}</span>) avait un identifiant technique non lié à Firebase Auth. Définissez son mot de passe (min. 6 caractères) pour créer ou associer son véritable compte de connexion partenaire.
            </p>
            {repairError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 font-medium">
                {repairError}
              </div>
            )}
            <form onSubmit={handleRepairPartnerAuth} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mot de passe de connexion (min. 6 caractères) *
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={repairPassword}
                  onChange={(e) => setRepairPassword(e.target.value)}
                  placeholder="Partenaire2026!"
                  className={`${inputBaseClass} font-mono`}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRepairPartnerTarget(null)}
                  className="min-h-[38px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={repairingPartner}
                  className="min-h-[38px] px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {repairingPartner ? 'Liaison...' : 'Lier et activer le compte'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Modification Partenaire */}
      {editingPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Édition compte partenaire
                </p>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {editingPartner.businessName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingPartner(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePartnerEdit} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Entreprise / Nom commercial *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPartnerBusinessName}
                    onChange={(e) => setEditPartnerBusinessName(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Responsable *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPartnerFullName}
                    onChange={(e) => setEditPartnerFullName(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Téléphone (+227) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={editPartnerPhone}
                    onChange={(e) => setEditPartnerPhone(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prestation / Filière *
                  </label>
                  <select
                    value={editPartnerVerticalId}
                    onChange={(e) => setEditPartnerVerticalId(e.target.value as VerticalId)}
                    className={inputBaseClass}
                  >
                    {partnerModalServiceGroups.map(({ category, services: groupSvcs }) => (
                      <optgroup key={category.id} label={category.label}>
                        {groupSvcs.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.shortTitle}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Statut *
                  </label>
                  <select
                    value={editPartnerStatus}
                    onChange={(e) => setEditPartnerStatus(e.target.value as PartnerStatus)}
                    className={inputBaseClass}
                  >
                    <option value="actif">Actif</option>
                    <option value="en_validation">En validation</option>
                    <option value="suspendu">Suspendu</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Adresse e-mail de récupération (pour réinitialisation MDP)
                </label>
                <input
                  type="email"
                  placeholder="partenaire@gmail.com"
                  value={editPartnerRecoveryEmail}
                  onChange={(e) => setEditPartnerRecoveryEmail(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Commission perso (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    placeholder="Par défaut (grille)"
                    value={editPartnerCommissionRate}
                    onChange={(e) => setEditPartnerCommissionRate(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tarif indicatif *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPartnerPriceLabel}
                    onChange={(e) => setEditPartnerPriceLabel(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tarif base (FCFA)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editPartnerBasePrice}
                    onChange={(e) => setEditPartnerBasePrice(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Disponibilité
                  </label>
                  <input
                    type="text"
                    value={editPartnerAvailability}
                    onChange={(e) => setEditPartnerAvailability(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-4">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editPartnerIsExclusive}
                      onChange={(e) => setEditPartnerIsExclusive(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Exclusif
                    </span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Avert. : {editPartnerWarningCount}/3
                    </span>
                    {editPartnerWarningCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditPartnerWarningCount(0)}
                        className="px-2 py-1 text-[10px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 rounded cursor-pointer"
                      >
                        Remettre à 0
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Zones d’intervention à Niamey *
                </label>
                <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60">
                  {availableZones.map((zone) => {
                    const checked = editPartnerZones.includes(zone);
                    return (
                      <label key={zone} className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEditPartnerZone(zone)}
                          className="rounded border-slate-300 dark:border-slate-700 text-emerald-600"
                        />
                        <span className="truncate">{zone}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Bio / Expérience
                </label>
                <textarea
                  rows={2}
                  value={editPartnerBio}
                  onChange={(e) => setEditPartnerBio(e.target.value)}
                  className={textareaBaseClass}
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-slate-100">Catalogue des prestations du partenaire</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {adminPartnerCatalogItems.length} article{adminPartnerCatalogItems.length > 1 ? 's' : ''} enregistré{adminPartnerCatalogItems.length > 1 ? 's' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={adminOpenCreateCatalog}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter une prestation
                  </button>
                </div>

                {adminPartnerCatalogItems.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {adminPartnerCatalogItems.map((ci) => (
                      <div key={ci.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs">
                        <div className="space-y-0.5 truncate">
                          <p className="font-bold text-slate-900 dark:text-slate-100 truncate">{ci.title}</p>
                          <p className="text-[11px] font-semibold text-[#0C74C9] dark:text-sky-400 tabular-nums">
                            {ci.priceFcfa.toLocaleString('fr-FR')} FCFA · {ci.isActive ? 'Actif' : 'Inactif'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => adminOpenEditCatalog(ci)}
                            className="px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100 cursor-pointer"
                          >
                            Éditer
                          </button>
                          <button
                            type="button"
                            onClick={() => void adminDeleteCatalogItem(ci)}
                            className="p-1 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingPartner(null)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingPartnerEdit}
                  className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingPartnerEdit ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Admin Gestion Catalogue Partenaire */}
      {adminShowCatalogModal && editingPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {adminEditingCatalogItem ? 'Modifier la prestation' : `Ajouter un article pour ${editingPartner.businessName}`}
              </h3>
              <button
                type="button"
                onClick={() => setAdminShowCatalogModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={adminSaveCatalogItem} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Titre de la prestation *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Forfait maintenance annuelle"
                  value={adminCatTitle}
                  onChange={(e) => setAdminCatTitle(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Prix (FCFA) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    required
                    value={adminCatPrice}
                    onChange={(e) => setAdminCatPrice(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Libellé de tarif
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: À partir de"
                    value={adminCatPriceLabel}
                    onChange={(e) => setAdminCatPriceLabel(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={adminCatDescription}
                  onChange={(e) => setAdminCatDescription(e.target.value)}
                  className={textareaBaseClass}
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="adminCatIsActive"
                  checked={adminCatIsActive}
                  onChange={(e) => setAdminCatIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                <label htmlFor="adminCatIsActive" className="font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  Prestation active et visible
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAdminShowCatalogModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={adminCatBusy}
                  className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {adminCatBusy ? 'Enregistrement...' : adminEditingCatalogItem ? 'Mettre à jour' : 'Ajouter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Création Administrateur */}
      {showCreateAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Nouvel administrateur MS-Bukata
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Crée un compte Firebase Auth (via instance secondaire) + un document dans /admins et /users.
            </p>

            <form onSubmit={handleCreateAdmin} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nom complet *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Aminata Mahamane"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Téléphone (+227) *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="96 12 34 56"
                  value={newAdminPhone}
                  onChange={(e) => setNewAdminPhone(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Adresse e-mail de contact (optionnel)
                </label>
                <input
                  type="email"
                  placeholder="admin@ms-bukata.ne"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mot de passe temporaire (6+ caractères) *
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  placeholder="AdminBukata2026!"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateAdminModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingAdminAction}
                  className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{savingAdminAction ? 'Création...' : 'Créer l’administrateur'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Promotion Utilisateur Existant vers Administrateur */}
      {showPromoteAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[85vh] flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Promouvoir un compte existant
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Attribuez le rôle administrateur à un utilisateur déjà inscrit (téléphone ou Google).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPromoteAdminModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={promoteSearch}
                onChange={(e) => setPromoteSearch(e.target.value)}
                placeholder="Rechercher par nom, téléphone ou e-mail..."
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 overflow-y-auto flex-1 max-h-80">
              {promotableUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Aucun compte non-administrateur correspondant trouvé.
                </p>
              ) : (
                promotableUsers.map((u) => (
                  <div
                    key={u.uid}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {u.fullName}{' '}
                        <span className="font-normal text-[11px] text-slate-500 dark:text-slate-400">
                          ({u.role})
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        +{u.phone} · {u.recoveryEmail || u.syntheticEmail}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingAdminAction}
                      onClick={() => handlePromoteUserToAdmin(u)}
                      className="min-h-[34px] px-3 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Promouvoir
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Modification Administrateur */}
      {editingAdminRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Modifier l’administrateur
            </h3>

            <form onSubmit={handleSaveAdminEdit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nom complet *
                </label>
                <input
                  type="text"
                  required
                  value={editAdminName}
                  onChange={(e) => setEditAdminName(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Adresse e-mail *
                </label>
                <input
                  type="email"
                  required
                  value={editAdminEmail}
                  onChange={(e) => setEditAdminEmail(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Téléphone (+227)
                </label>
                <input
                  type="tel"
                  placeholder="96 12 34 56"
                  value={editAdminPhone}
                  onChange={(e) => setEditAdminPhone(e.target.value)}
                  className={`${inputBaseClass} font-mono`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingAdminRecord(null)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingAdminAction}
                  className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingAdminAction ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Résolution Litige */}
      {resolvingDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Arbitrage du litige #{resolvingDispute.id}
            </h3>
            <form onSubmit={handleResolveDispute} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Décision *
                </label>
                <select
                  value={resolutionStatus}
                  onChange={(e) => setResolutionStatus(e.target.value as DisputeStatus)}
                  className={inputBaseClass}
                >
                  <option value="resolu_client">Résolu pour le Client</option>
                  <option value="resolu_partenaire">Résolu pour le Partenaire</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Note d’arbitrage *
                </label>
                <textarea
                  rows={3}
                  required
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  className={textareaBaseClass}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolvingDispute(null)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Inspection Client & Avis */}
      {inspectingClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Dossier Client Complet
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {inspectingClient.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectingClient(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Informations personnelles */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Informations du compte
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">UID / Identifiant</p>
                  <p className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {inspectingClient.uid}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Téléphone portable</p>
                  {(() => {
                    const resolvedInspectPhone = resolveClientPhoneNumber(
                      inspectingClient,
                      requests
                    );
                    return !editingClientPhone ? (
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {resolvedInspectPhone
                            ? formatNigerPhoneDisplay(resolvedInspectPhone)
                            : 'Non renseigné'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setClientPhoneError(null);
                            setClientPhoneInput(resolvedInspectPhone || '');
                            setEditingClientPhone(true);
                          }}
                          className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          {resolvedInspectPhone ? 'Modifier' : 'Renseigner'}
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleSaveClientPhoneByAdmin} className="mt-1 space-y-1.5">
                        {clientPhoneError && (
                          <p className="text-[11px] text-rose-600 font-medium">
                            {clientPhoneError}
                          </p>
                        )}
                        <div className="flex items-center gap-1.5">
                          <input
                            type="tel"
                            required
                            value={clientPhoneInput}
                            onChange={(e) => setClientPhoneInput(e.target.value)}
                            placeholder="Ex: 96 11 22 33"
                            className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="submit"
                            disabled={savingClientPhone}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {savingClientPhone ? '...' : 'OK'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingClientPhone(false)}
                            className="min-h-[34px] px-2 py-1 rounded-lg text-[11px] text-slate-500 cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      </form>
                    );
                  })()}
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Email synthétique</p>
                  <p className="font-mono text-slate-900 dark:text-slate-200 mt-0.5">
                    {inspectingClient.syntheticEmail}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Email de récupération</p>
                  <p className="font-mono text-slate-900 dark:text-slate-200 mt-0.5">
                    {inspectingClient.recoveryEmail || 'Non renseigné'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Zone Niamey</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {inspectingClient.niameyZone || 'Non spécifiée'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Date d&apos;inscription</p>
                  <p className="font-medium text-slate-900 dark:text-slate-200 mt-0.5">
                    {inspectingClient.createdAt
                      ? new Date(inspectingClient.createdAt).toLocaleString('fr-FR')
                      : 'Session active'}
                  </p>
                </div>
                {inspectingClient.gpsLocation && (
                  <div className="sm:col-span-2">
                    <p className="text-slate-500 dark:text-slate-400">Position GPS capturée</p>
                    <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      Lat: {inspectingClient.gpsLocation.lat.toFixed(5)}, Lng:{' '}
                      {inspectingClient.gpsLocation.lng.toFixed(5)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Demandes de prestations du client */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Demandes de prestations (
                {requests.filter((r) => r.clientId === inspectingClient.uid).length})
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {requests.filter((r) => r.clientId === inspectingClient.uid).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
                    Aucune demande enregistrée pour ce client.
                  </p>
                ) : (
                  requests
                    .filter((r) => r.clientId === inspectingClient.uid)
                    .map((req) => (
                      <div
                        key={req.id}
                        className="pt-2 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-slate-900 dark:text-slate-100">
                            #{req.id} · {req.verticalId} ({req.status})
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            Partenaire : {req.partnerBusinessName} · {req.niameyZone}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {req.declaredAmount
                            ? `${req.declaredAmount.toLocaleString('fr-FR')} FCFA`
                            : 'En attente'}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Avis / Ratings laissés par le client */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Avis et notes laissés par le client
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {getReviewsForClient(inspectingClient.uid).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic py-2">
                    Ce client n&apos;a pas encore laissé d&apos;avis sur la plateforme.
                  </p>
                ) : (
                  getReviewsForClient(inspectingClient.uid).map((rev) => (
                    <div
                      key={rev.id}
                      className="pt-3 text-xs space-y-1 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-700 dark:text-amber-400">
                          {'★'.repeat(rev.rating)}
                          {'☆'.repeat(5 - rev.rating)} ({rev.rating}/5)
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                          {new Date(rev.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 italic">
                        &quot;{rev.comment}&quot;
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Service : {rev.verticalId} · ID Demande : #{rev.requestId}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openSupportAccessModal({
                      uid: inspectingClient.uid,
                      role: 'client',
                      fullName: inspectingClient.fullName,
                      phone:
                        resolveClientPhoneNumber(inspectingClient, requests) ||
                        inspectingClient.phone,
                      syntheticEmail: inspectingClient.syntheticEmail,
                      recoveryEmail: inspectingClient.recoveryEmail,
                    })
                  }
                  className="min-h-[40px] px-4 py-2 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Aide accès (WhatsApp)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openDeleteClientModal(inspectingClient)}
                  className="min-h-[40px] px-4 py-2 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer ce compte client</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setInspectingClient(null)}
                className="min-h-[40px] px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-semibold rounded-xl text-xs cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de création de prestation classée par catégorie */}
      {showCreateFiliereModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Ajouter un service / une prestation
            </h3>
            <form onSubmit={handleCreateFiliere} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Catégorie de classement *
                </label>
                <select
                  value={newFiliereCategoryId}
                  onChange={(e) => setNewFiliereCategoryId(e.target.value)}
                  className={inputBaseClass}
                >
                  {categoriesList.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                  <option value="__custom__">+ Créer une nouvelle catégorie...</option>
                </select>
              </div>

              {newFiliereCategoryId === '__custom__' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nom de la nouvelle catégorie *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Santé, Sécurité & Garde"
                    value={newCustomCategoryLabel}
                    onChange={(e) => setNewCustomCategoryLabel(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nom de la prestation *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Plomberie & Sanitaire"
                    value={newFiliereTitle}
                    onChange={(e) => setNewFiliereTitle(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nom court
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Plomberie"
                    value={newFiliereShortTitle}
                    onChange={(e) => setNewFiliereShortTitle(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Modèle de facturation *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Sur devis ou forfait"
                    value={newFiliereBilling}
                    onChange={(e) => setNewFiliereBilling(e.target.value)}
                    className={inputBaseClass}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cycle de règlement *
                  </label>
                  <select
                    value={newFiliereCycle}
                    onChange={(e) => setNewFiliereCycle(e.target.value as SettlementCycle)}
                    className={inputBaseClass}
                  >
                    <option value="hebdomadaire">Hebdomadaire</option>
                    <option value="mensuel">Mensuel</option>
                    <option value="apres_intervention">Après intervention</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Règle de commission *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: 10 % du montant déclaré"
                  value={newFiliereCommissionRule}
                  onChange={(e) => setNewFiliereCommissionRule(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description détaillée *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: Réparation de fuites, installation de chauffe-eau, débouchage..."
                  value={newFiliereDesc}
                  onChange={(e) => setNewFiliereDesc(e.target.value)}
                  className={textareaBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Exemples d&apos;interventions (séparés par des virgules)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Recherche de fuite, Pose de chauffe-eau, Débouchage canalisation"
                  value={newFiliereExamples}
                  onChange={(e) => setNewFiliereExamples(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateFiliereModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Créer le service</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale Création / Modification Catégorie (/serviceCategories) */}
      {showCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {editingCategory
                ? `Modifier "${editingCategory.label}"`
                : 'Nouvelle catégorie de services'}
            </h3>
            <form onSubmit={handleSaveCategory} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Libellé de la catégorie *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="Ex: Santé, Sécurité & Garde"
                  value={catLabelInput}
                  onChange={(e) => setCatLabelInput(e.target.value)}
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description courte *
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={300}
                  placeholder="Ex: Gardiennage, premiers secours et accompagnement à domicile."
                  value={catDescriptionInput}
                  onChange={(e) => setCatDescriptionInput(e.target.value)}
                  className={textareaBaseClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ordre d’affichage *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    required
                    value={catOrderInput}
                    onChange={(e) => setCatOrderInput(e.target.value)}
                    className={`${inputBaseClass} font-mono`}
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={catIsActiveInput}
                    onChange={(e) => setCatIsActiveInput(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-emerald-600"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Catégorie active
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold rounded-lg cursor-pointer"
                >
                  {editingCategory ? 'Enregistrer' : 'Créer la catégorie'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale d'alerte personnalisée au prestataire */}
      {alertTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Alerter {alertTarget.req.partnerBusinessName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Demande #{alertTarget.req.id} · {alertTarget.req.clientName} ({alertTarget.req.niameyZone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAlertTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitCustomAlert} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  {getServiceShortTitle(alertTarget.req.verticalId)} · Urgence {alertTarget.req.urgency.toUpperCase()}
                </p>
                <p className="text-slate-600 dark:text-slate-400 italic">
                  &quot;{alertTarget.req.description}&quot;
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Message complémentaire pour le prestataire (optionnel)
                </label>
                <textarea
                  rows={3}
                  maxLength={250}
                  placeholder="Ex: Merci de contacter le client dans les 15 prochaines minutes pour confirmer votre passage."
                  value={alertCustomNote}
                  onChange={(e) => setAlertCustomNote(e.target.value)}
                  className={textareaBaseClass}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {(() => {
                  const partnerWaUrl = getAdminToPartnerNewRequestAlertWhatsAppUrl(
                    alertTarget.req,
                    getServiceShortTitle(alertTarget.req.verticalId),
                    alertCustomNote,
                    resolveRequestPartnerPhone(alertTarget.req, partners)
                  );
                  if (!partnerWaUrl) return <span />;
                  return (
                    <a
                      href={partnerWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp direct</span>
                    </a>
                  );
                })()}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAlertTarget(null)}
                    className="min-h-[40px] px-3 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={sendingPartnerAlert}
                    className="min-h-[40px] px-4 py-2 bg-[#FF9800] hover:bg-[#F59E0B] text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {sendingPartnerAlert ? 'Envoi...' : 'Envoyer l’alerte'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale d'aide manuelle à l'accès Client / Partenaire (Option A — Plan Spark) */}
      {supportAccessTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                    Aide manuelle d’accès ({supportAccessTarget.role === 'partner' ? 'Partenaire' : 'Client'})
                  </p>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {supportAccessTarget.businessName || supportAccessTarget.fullName}
                  </h3>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {isRealNigerPhone(
                      supportAccessTarget.phone,
                      supportAccessTarget.role,
                      supportAccessTarget.syntheticEmail
                    )
                      ? formatNigerPhoneDisplay(supportAccessTarget.phone)
                      : 'Numéro non renseigné'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSupportAccessTarget(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1">
              <p className="text-slate-600 dark:text-slate-300">
                Identifiant Auth actuel :{' '}
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {supportAccessTarget.syntheticEmail ||
                    supportAccessTarget.recoveryEmail ||
                    'Non renseigné'}
                </span>
              </p>
              {supportAccessTarget.recoveryEmail &&
                !supportAccessTarget.recoveryEmail.endsWith('@bukata.app') && (
                  <p className="text-slate-600 dark:text-slate-300">
                    E-mail renseigné :{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {supportAccessTarget.recoveryEmail}
                    </span>
                  </p>
                )}
            </div>

            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 p-3.5 text-[11px] text-sky-950 dark:text-sky-200 leading-relaxed space-y-2">
              <p className="font-bold">Procédure manuelle (Plan Spark — sans changement de mot de passe in-app)</p>
              <ol className="list-decimal pl-4 space-y-1">
                <li>
                  <strong>Vérifier l’identité sur WhatsApp</strong> : confirmez avec la personne son
                  nom complet, son numéro <span className="font-mono">+227</span>, son quartier ou
                  une prestation récente.
                </li>
                <li>
                  <strong>Si le compte utilise un e-mail vérifié (ou Google)</strong> : invitez
                  l’utilisateur à utiliser <em>« Mot de passe oublié ? &gt; Par e-mail »</em> sur{' '}
                  <span className="font-mono">/connexion</span> ou la connexion Google.
                </li>
                <li>
                  <strong>Si le compte est uniquement par téléphone</strong> : aucun administrateur
                  ne peut modifier son mot de passe depuis l’application. Expliquez-lui comment
                  retrouver son accès ; en dernier recours, il devra créer un nouveau compte (les
                  demandes et avis liés à l’ancien identifiant restent sur l’ancien compte).
                </li>
              </ol>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setSupportAccessTarget(null)}
                className="min-h-[38px] px-3 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                Fermer
              </button>
              {isRealNigerPhone(
                supportAccessTarget.phone,
                supportAccessTarget.role,
                supportAccessTarget.syntheticEmail
              ) && (() => {
                const targetName =
                  supportAccessTarget.businessName || supportAccessTarget.fullName;
                const hasRealAuthEmail = Boolean(
                  supportAccessTarget.syntheticEmail &&
                    !supportAccessTarget.syntheticEmail.toLowerCase().endsWith('@bukata.app')
                );
                const msg = hasRealAuthEmail
                  ? `Bonjour ${targetName}, suite à votre demande sur MS-Bukata : votre compte est lié à l'adresse ${supportAccessTarget.syntheticEmail}. Vous pouvez utiliser l'option « Mot de passe oublié ? > Par e-mail » sur la page de connexion pour recevoir votre lien de réinitialisation.`
                  : `Bonjour ${targetName}, suite à votre demande d'aide d'accès sur MS-Bukata : pour vérifier votre identité, merci de confirmer votre nom complet et votre quartier à Niamey.`;
                const waUrl = `https://wa.me/${normalizeNigerPhone(supportAccessTarget.phone)}?text=${encodeURIComponent(msg)}`;
                return (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Contacter sur WhatsApp</span>
                  </a>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Modale de confirmation de suppression d'un compte client */}
      {deletingClientTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Supprimer ce compte client
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Action irréversible dans la base Firestore
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !deletingClientBusy && setDeletingClientTarget(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-1">
              <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {deletingClientTarget.fullName}
              </p>
              <p className="font-mono text-slate-600 dark:text-slate-300">
                {(() => {
                  const delPhone = resolveClientPhoneNumber(deletingClientTarget, requests);
                  return delPhone ? formatNigerPhoneDisplay(delPhone) : 'Numéro non renseigné';
                })()}{' '}
                · {deletingClientTarget.syntheticEmail}
              </p>
              {deletingClientTarget.recoveryEmail && (
                <p className="text-slate-500 dark:text-slate-400">
                  Récupération : {deletingClientTarget.recoveryEmail}
                </p>
              )}
            </div>

            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Le profil client, ses notifications personnelles et ses jetons d’alerte seront définitivement supprimés.
            </p>

            {(() => {
              const linkedCount = requests.filter(
                (r) => r.clientId === deletingClientTarget.uid
              ).length;
              return (
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deleteClientActivity}
                    onChange={(e) => setDeleteClientActivity(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <span className="space-y-0.5">
                    <span className="block font-semibold text-slate-900 dark:text-slate-100">
                      Supprimer aussi ses demandes, avis et litiges ({linkedCount} demande(s))
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Laissez décoché pour conserver l’historique des prestations et commissions côté partenaires.
                    </span>
                  </span>
                </label>
              );
            })()}

            {deleteClientError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-medium">
                {deleteClientError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={deletingClientBusy}
                onClick={() => setDeletingClientTarget(null)}
                className="min-h-[38px] px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deletingClientBusy}
                onClick={handleConfirmDeleteClient}
                className="min-h-[38px] px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingClientBusy ? 'Suppression...' : 'Confirmer la suppression'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de changement de mot de passe administrateur */}
      <ChangePasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
};
