import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  BellRing,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  ExternalLink,
  FileCheck2,
  KeyRound,
  Layers,
  MapPin,
  MessageCircle,
  Phone,
  PieChart as PieChartIcon,
  Play,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  calculateCommissionFcfa,
  completeRequestWithDeclaredAmount,
  confirmAllPartnerCommissionsPaidByPartner,
  confirmCommissionPaidByPartner,
  createDispute,
  createPartnerCatalogItem,
  deletePartnerCatalogItem,
  fetchPartnerWorkspaceFromFirestore,
  getCommissionSettings,
  getDisputesForUser,
  getHoursElapsedSinceStart,
  getNotificationsForUser,
  getPartnerById,
  getPartnerCatalogItems,
  getRequestsForUser,
  getReviewsForPartner,
  getServiceCategories,
  getServices,
  getZones,
  isRequestOverdue48h,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeCommissionSettings,
  subscribeDisputesForUser,
  subscribeNotificationsForUser,
  subscribePartnerCatalogItems,
  subscribePartners,
  subscribeRequestsForUser,
  subscribeReviewsForPartner,
  subscribeServiceCategories,
  subscribeServices,
  subscribeZones,
  updatePartnerCatalogItem,
  updatePartnerSelfProfile,
  updateRequestStatusByPartner,
} from '../services/dataService';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import {
  PushStatusSummary,
  disablePartnerPushNotifications,
  enablePartnerPushNotifications,
  getPushStatusSummary,
  playPartnerAlertChime,
  showPartnerNativeNotification,
  subscribeForegroundFcmMessages,
  syncExistingFcmTokenIfPermitted,
} from '../services/fcmService';
import {
  AppNotification,
  CommissionSettings,
  Dispute,
  DisputeStatus,
  NIAMEY_ZONES,
  NiameyZoneDoc,
  PartnerAggregatedStats,
  PartnerCatalogItem,
  PartnerProfile,
  RequestStatus,
  Review,
  ServiceCategory,
  ServiceRequest,
  ServiceVertical,
  UrgencyLevel,
} from '../types/models';
import { formatCfa } from '../data/mobileCatalog';
import {
  getPartnerToAdminSettlementWhatsAppUrl,
  getPartnerToClientWhatsAppUrl,
} from '../utils/whatsapp';
import { formatNigerPhoneDisplay } from '../services/firebaseClient';

type DashboardTab = 'service' | 'catalog' | 'requests' | 'ledger' | 'disputes' | 'profile';
type RequestFilterKey = 'all' | 'en_attente' | 'acceptee' | 'en_cours' | 'terminee' | 'closed_other';

const DISPUTE_STATUS_META: Record<
  DisputeStatus,
  { label: string; badgeClass: string }
> = {
  ouvert: {
    label: 'Ouvert',
    badgeClass: 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300',
  },
  en_examen: {
    label: 'En examen admin',
    badgeClass: 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300',
  },
  resolu_client: {
    label: 'Résolu (Client)',
    badgeClass: 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  },
  resolu_partenaire: {
    label: 'Résolu (Partenaire)',
    badgeClass: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300',
  },
};

const STATUS_META: Record<
  RequestStatus,
  { label: string; dotClass: string; textClass: string; borderClass: string }
> = {
  en_attente: {
    label: 'À traiter',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-800 dark:text-amber-300',
    borderClass: 'border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/50',
  },
  acceptee: {
    label: 'Acceptée',
    dotClass: 'bg-sky-600 dark:bg-sky-400',
    textClass: 'text-sky-800 dark:text-sky-300',
    borderClass: 'border-sky-200 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/50',
  },
  en_cours: {
    label: 'En cours',
    dotClass: 'bg-indigo-600 dark:bg-indigo-400',
    textClass: 'text-indigo-800 dark:text-indigo-300',
    borderClass: 'border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/50',
  },
  terminee: {
    label: 'Terminée & Déclarée',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    textClass: 'text-emerald-800 dark:text-emerald-300',
    borderClass: 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/50',
  },
  refusee: {
    label: 'Refusée',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700 dark:text-rose-300',
    borderClass: 'border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/50',
  },
  annulee: {
    label: 'Annulée client',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-300',
    borderClass: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60',
  },
};

const URGENCY_LABELS: Record<UrgencyLevel, { label: string; className: string }> = {
  normale: { label: 'Normale', className: 'text-slate-600 dark:text-slate-400' },
  urgente: { label: 'Urgente', className: 'text-amber-700 dark:text-amber-400 font-semibold' },
  critique: { label: 'Critique', className: 'text-rose-700 dark:text-rose-400 font-semibold' },
};

const PARTNER_STATUS_LABELS: Record<PartnerProfile['status'], { label: string; className: string }> = {
  actif: { label: 'Compte vérifié et actif', className: 'text-emerald-700 dark:text-emerald-400' },
  en_validation: { label: 'En attente de validation', className: 'text-amber-700 dark:text-amber-400' },
  suspendu: { label: 'Compte suspendu', className: 'text-rose-700 dark:text-rose-400' },
};

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

interface MonthlyRevenuePoint {
  monthKey: string;
  monthLabel: string;
  fullMonthLabel: string;
  totalFacture: number;
  netPartner: number;
  commission: number;
  commissionPaid: number;
  commissionUnpaid: number;
  interventions: number;
}

interface SummarySlicePoint {
  key: 'net' | 'paid' | 'unpaid';
  name: string;
  value: number;
  color: string;
  percent: number;
}

function formatCompactFcfaAxis(value: number): string {
  if (value === 0) return '0';
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }
  return String(value);
}

const MonthlyRevenueTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload?: MonthlyRevenuePoint }>;
}> = ({ active, payload }) => {
  const item = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!item) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-md px-3.5 py-2.5 text-xs space-y-1.5 min-w-[220px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <span className="font-bold text-slate-900 dark:text-slate-100 capitalize">{item.fullMonthLabel}</span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          {item.interventions} intervention{item.interventions > 1 ? 's' : ''}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-300">
        <span>Total facturé</span>
        <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          {item.totalFacture.toLocaleString('fr-FR')} FCFA
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-[#0C74C9] dark:text-sky-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-[#0C74C9] dark:bg-sky-400" />
          Revenu net
        </span>
        <span className="font-semibold tabular-nums">
          {item.netPartner.toLocaleString('fr-FR')} FCFA
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-emerald-700 dark:text-emerald-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-emerald-500" />
          Commissions payées
        </span>
        <span className="font-semibold tabular-nums">
          {item.commissionPaid.toLocaleString('fr-FR')} FCFA
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-[#FF9800] dark:text-amber-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-xs bg-[#FF9800]" />
          Commissions à régler
        </span>
        <span className="font-semibold tabular-nums">
          {item.commissionUnpaid.toLocaleString('fr-FR')} FCFA
        </span>
      </div>
    </div>
  );
};

const SummaryPieTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload?: SummarySlicePoint }>;
}> = ({ active, payload }) => {
  const item = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!item) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-md px-3 py-2 text-xs space-y-1">
      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
        <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
        <span>{item.name}</span>
      </div>
      <div className="flex items-center justify-between gap-3 text-slate-600 dark:text-slate-300 tabular-nums">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {item.value.toLocaleString('fr-FR')} FCFA
        </span>
        <span>{item.percent}%</span>
      </div>
    </div>
  );
};

export const PartnerSpace: React.FC = () => {
  const { currentUser } = useAuth();
  const { isDark } = useTheme();
  const effectivePartnerUid = currentUser?.role === 'partner' ? currentUser.uid : '';

  const [activeTab, setActiveTab] = useState<DashboardTab>('service');
  const [statusFilter, setStatusFilter] = useState<RequestFilterKey>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | UrgencyLevel>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [partnerData, setPartnerData] = useState<
    (PartnerProfile & { stats: PartnerAggregatedStats }) | null
  >(() => (effectivePartnerUid ? getPartnerById(effectivePartnerUid) : null));
  const [allRequests, setAllRequests] = useState<ServiceRequest[]>(() =>
    currentUser?.role === 'partner' ? getRequestsForUser(currentUser, { pageSize: 200 }) : []
  );
  const [reviews, setReviews] = useState<Review[]>(() =>
    effectivePartnerUid ? getReviewsForPartner(effectivePartnerUid, 100) : []
  );
  const [disputes, setDisputes] = useState<Dispute[]>(() =>
    currentUser?.role === 'partner' ? getDisputesForUser(currentUser) : []
  );
  const [services, setServices] = useState<ServiceVertical[]>(() => getServices());
  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>(() =>
    getServiceCategories()
  );
  const [zonesCatalog, setZonesCatalog] = useState<NiameyZoneDoc[]>(() => getZones());
  const [commissionSettings, setCommissionSettings] = useState<CommissionSettings>(() =>
    getCommissionSettings()
  );

  const [initialLoading, setInitialLoading] = useState<boolean>(Boolean(effectivePartnerUid));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modales d'action
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [confirmRefuseReq, setConfirmRefuseReq] = useState<ServiceRequest | null>(null);
  const [closingReq, setClosingReq] = useState<ServiceRequest | null>(null);
  const [declaredAmountInput, setDeclaredAmountInput] = useState<string>('25000');
  const [isSubmittingClosure, setIsSubmittingClosure] = useState(false);
  const [disputeModalReq, setDisputeModalReq] = useState<ServiceRequest | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);
  const [settlingTarget, setSettlingTarget] = useState<
    | { mode: 'single'; req: ServiceRequest }
    | { mode: 'all'; count: number; totalFcfa: number }
    | null
  >(null);
  const [isConfirmingSettlement, setIsConfirmingSettlement] = useState(false);

  // Catalogue partenaire
  const [partnerCatalogItems, setPartnerCatalogItems] = useState<PartnerCatalogItem[]>(() =>
    effectivePartnerUid ? getPartnerCatalogItems(effectivePartnerUid) : []
  );
  const [showCreateCatalogModal, setShowCreateCatalogModal] = useState(false);
  const [editingCatalogItem, setEditingCatalogItem] = useState<PartnerCatalogItem | null>(null);
  const [catalogTitle, setCatalogTitle] = useState('');
  const [catalogPrice, setCatalogPrice] = useState('10000');
  const [catalogCategory, setCatalogCategory] = useState('');
  const [catalogDescription, setCatalogDescription] = useState('');
  const [catalogPriceLabel, setCatalogPriceLabel] = useState('À partir de');
  const [catalogImageUrl, setCatalogImageUrl] = useState('');
  const [catalogIsActive, setCatalogIsActive] = useState(true);
  const [catalogBusy, setCatalogBusy] = useState(false);

  // Formulaire de mise à jour du profil partenaire (5 champs autorisés par firestore.rules)
  const [bioInput, setBioInput] = useState('');
  const [availabilityInput, setAvailabilityInput] = useState('');
  const [priceLabelInput, setPriceLabelInput] = useState('');
  const [basePriceInput, setBasePriceInput] = useState('0');
  const [selectedZones, setSelectedZones] = useState<string[]>([]);
  const [profileSyncedUid, setProfileSyncedUid] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Notifications push FCM & alertes temps réel
  const [pushStatus, setPushStatus] = useState<PushStatusSummary | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [incomingAlertReq, setIncomingAlertReq] = useState<ServiceRequest | null>(null);
  const [partnerNotifications, setPartnerNotifications] = useState<AppNotification[]>(() =>
    effectivePartnerUid ? getNotificationsForUser(effectivePartnerUid) : []
  );
  const knownRequestIdsRef = useRef<Set<string>>(new Set());
  const requestsStreamInitializedRef = useRef(false);
  const knownPartnerNotifIdsRef = useRef<Set<string>>(new Set());
  const partnerNotifInitRef = useRef(false);

  const syncFromMemoryCache = useCallback(() => {
    if (!effectivePartnerUid || !currentUser || currentUser.role !== 'partner') {
      setPartnerData(null);
      setAllRequests([]);
      setReviews([]);
      setDisputes([]);
      return;
    }
    const p = getPartnerById(effectivePartnerUid);
    setPartnerData(p);
    setAllRequests(getRequestsForUser(currentUser, { pageSize: 200 }));
    setReviews(getReviewsForPartner(effectivePartnerUid, 100));
    setDisputes(getDisputesForUser(currentUser));
    setServices(getServices());
    setServiceCategories(getServiceCategories());
    setZonesCatalog(getZones());
    setCommissionSettings(getCommissionSettings());
  }, [effectivePartnerUid, currentUser]);

  const refreshFromServer = useCallback(
    async (silent = false) => {
      if (!effectivePartnerUid) {
        setInitialLoading(false);
        return;
      }
      if (!silent) {
        setIsRefreshing(true);
      }
      setLoadError(null);
      try {
        const res = await fetchPartnerWorkspaceFromFirestore(effectivePartnerUid);
        setPartnerData(res.partner);
        setAllRequests(res.requests);
        setReviews(res.reviews);
        setDisputes(res.disputes);
        setServices(res.services.length > 0 ? res.services : getServices());
        setServiceCategories(
          res.serviceCategories.length > 0 ? res.serviceCategories : getServiceCategories()
        );
        setZonesCatalog(res.zones.length > 0 ? res.zones : getZones());
        setCommissionSettings(res.commissionSettings);
      } catch (err) {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Impossible de synchroniser les données avec Firestore.'
        );
      } finally {
        setInitialLoading(false);
        setIsRefreshing(false);
      }
    },
    [effectivePartnerUid]
  );

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'partner' || !effectivePartnerUid) {
      setInitialLoading(false);
      return;
    }

    syncFromMemoryCache();
    void refreshFromServer(true);

    const unsubPartners = subscribePartners((list) => {
      const match = list.find((p) => p.uid === effectivePartnerUid) || null;
      if (match) {
        setPartnerData(match);
        setInitialLoading(false);
      }
    });

    const unsubRequests = subscribeRequestsForUser(currentUser, (reqs) => {
      if (!requestsStreamInitializedRef.current) {
        knownRequestIdsRef.current = new Set(reqs.map((r) => r.id));
        requestsStreamInitializedRef.current = true;
      } else {
        const newlyAssigned = reqs.filter(
          (r) => !knownRequestIdsRef.current.has(r.id) && r.status === 'en_attente'
        );
        for (const r of reqs) {
          knownRequestIdsRef.current.add(r.id);
        }
        if (newlyAssigned.length > 0) {
          const newest = newlyAssigned[0];
          setIncomingAlertReq(newest);
          playPartnerAlertChime();
          void showPartnerNativeNotification({
            title: `Nouvelle demande · ${newest.niameyZone}`,
            body: `${newest.clientName} (${newest.urgency}) : ${newest.description.slice(0, 110)}`,
            requestId: newest.id,
            url: '/partenaire',
          });
        }
      }
      setAllRequests(reqs);
    });

    const unsubReviews = subscribeReviewsForPartner(effectivePartnerUid, (revs) => {
      setReviews(revs);
    });

    const unsubDisputes = subscribeDisputesForUser(currentUser, (disps) => {
      setDisputes(disps);
    });

    const unsubServices = subscribeServices((srvList) => {
      setServices(srvList);
    });

    const unsubCategories = subscribeServiceCategories((catList) => {
      setServiceCategories(catList);
    });

    const unsubZones = subscribeZones((zList) => {
      setZonesCatalog(zList);
    });

    const unsubCommission = subscribeCommissionSettings((settings) => {
      setCommissionSettings(settings);
    });

    const unsubNotifs = subscribeNotificationsForUser(effectivePartnerUid, (notifs) => {
      if (!partnerNotifInitRef.current) {
        knownPartnerNotifIdsRef.current = new Set(notifs.map((n) => n.id));
        partnerNotifInitRef.current = true;
      } else {
        const newlyUnreadAdminAlerts = notifs.filter(
          (n) =>
            !knownPartnerNotifIdsRef.current.has(n.id) &&
            !n.read &&
            n.title.startsWith('Alerte Admin')
        );
        for (const n of notifs) {
          knownPartnerNotifIdsRef.current.add(n.id);
        }
        if (newlyUnreadAdminAlerts.length > 0) {
          const newest = newlyUnreadAdminAlerts[0];
          playPartnerAlertChime();
          void showPartnerNativeNotification({
            title: newest.title,
            body: newest.message,
            requestId: newest.requestId,
            url: '/partenaire',
          });
        }
      }
      setPartnerNotifications(notifs);
    });

    const unsubCatalog = subscribePartnerCatalogItems(effectivePartnerUid, (items) => {
      setPartnerCatalogItems(items);
    });

    // Synchronisation FCM & écoute des messages foreground
    void (async () => {
      await syncExistingFcmTokenIfPermitted(currentUser);
      const summary = await getPushStatusSummary(effectivePartnerUid);
      setPushStatus(summary);
    })();

    const unsubForegroundFcm = subscribeForegroundFcmMessages((payload) => {
      playPartnerAlertChime();
      void showPartnerNativeNotification({
        title: payload.title,
        body: payload.body,
        requestId: payload.requestId,
        url: payload.url,
      });
      setFeedback({
        type: 'success',
        text: `${payload.title} — ${payload.body}`,
      });
      void refreshFromServer(true);
    });

    const handleCacheUpdate = () => syncFromMemoryCache();
    window.addEventListener('bukata-db-updated', handleCacheUpdate);

    return () => {
      unsubPartners();
      unsubRequests();
      unsubReviews();
      unsubDisputes();
      unsubServices();
      unsubCategories();
      unsubZones();
      unsubCommission();
      unsubNotifs();
      unsubCatalog();
      unsubForegroundFcm();
      window.removeEventListener('bukata-db-updated', handleCacheUpdate);
    };
  }, [currentUser, effectivePartnerUid, syncFromMemoryCache, refreshFromServer]);

  const handleOpenCreateCatalog = () => {
    setEditingCatalogItem(null);
    setCatalogTitle('');
    setCatalogPrice('10000');
    setCatalogCategory(currentService?.title || '');
    setCatalogDescription('');
    setCatalogPriceLabel('À partir de');
    setCatalogImageUrl('');
    setCatalogIsActive(true);
    setShowCreateCatalogModal(true);
  };

  const handleOpenEditCatalog = (item: PartnerCatalogItem) => {
    setEditingCatalogItem(item);
    setCatalogTitle(item.title);
    setCatalogPrice(String(item.priceFcfa));
    setCatalogCategory(item.category || '');
    setCatalogDescription(item.description || '');
    setCatalogPriceLabel(item.priceLabel || '');
    setCatalogImageUrl(item.imageUrl || '');
    setCatalogIsActive(item.isActive);
    setShowCreateCatalogModal(true);
  };

  const handleSaveCatalogItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || catalogBusy) return;
    const price = Number(catalogPrice);
    if (!catalogTitle.trim() || !Number.isFinite(price) || price < 0) {
      setFeedback({ type: 'error', text: 'Veuillez renseigner un titre valide et un prix correct en FCFA.' });
      return;
    }
    setCatalogBusy(true);
    setFeedback(null);
    try {
      if (editingCatalogItem) {
        await updatePartnerCatalogItem({
          actor: currentUser,
          catalogId: editingCatalogItem.id,
          updates: {
            title: catalogTitle.trim(),
            description: catalogDescription.trim() || undefined,
            priceFcfa: price,
            priceLabel: catalogPriceLabel.trim() || undefined,
            category: catalogCategory.trim() || undefined,
            isActive: catalogIsActive,
            imageUrl: catalogImageUrl.trim() || undefined,
          },
        });
        setFeedback({ type: 'success', text: 'Prestation du catalogue mise à jour avec succès.' });
      } else {
        await createPartnerCatalogItem({
          actor: currentUser,
          partnerId: effectivePartnerUid,
          verticalId: partnerData?.verticalId || 'it_services',
          title: catalogTitle.trim(),
          description: catalogDescription.trim() || undefined,
          priceFcfa: price,
          priceLabel: catalogPriceLabel.trim() || undefined,
          category: catalogCategory.trim() || undefined,
          isActive: catalogIsActive,
          imageUrl: catalogImageUrl.trim() || undefined,
        });
        setFeedback({ type: 'success', text: 'Nouvelle prestation ajoutée à votre catalogue.' });
      }
      setShowCreateCatalogModal(false);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de l’enregistrement du catalogue.',
      });
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleDeleteCatalogItem = async (item: PartnerCatalogItem) => {
    if (!currentUser || !window.confirm(`Supprimer la prestation "${item.title}" de votre catalogue ?`)) return;
    setFeedback(null);
    try {
      await deletePartnerCatalogItem(currentUser, item.id);
      setFeedback({ type: 'success', text: `Prestation "${item.title}" supprimée.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossible de supprimer cette prestation.',
      });
    }
  };

  const handleEnablePush = async () => {
    if (!currentUser || pushBusy) return;
    setPushBusy(true);
    setFeedback(null);
    try {
      const res = await enablePartnerPushNotifications(currentUser);
      const summary = await getPushStatusSummary(currentUser.uid);
      setPushStatus(summary);
      setFeedback({
        type: 'success',
        text: res.detail,
      });
    } catch (err) {
      const summary = await getPushStatusSummary(currentUser.uid);
      setPushStatus(summary);
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’activer les notifications push sur cet appareil.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    if (!currentUser || pushBusy) return;
    setPushBusy(true);
    setFeedback(null);
    try {
      await disablePartnerPushNotifications(currentUser);
      const summary = await getPushStatusSummary(currentUser.uid);
      setPushStatus(summary);
      setFeedback({
        type: 'success',
        text: 'Notifications push désactivées sur cet appareil.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  // Synchroniser les valeurs initiales du formulaire Profil dès réception de la fiche partenaire
  useEffect(() => {
    if (partnerData && profileSyncedUid !== partnerData.uid) {
      setBioInput(partnerData.bio || '');
      setAvailabilityInput(partnerData.availabilityNote || '');
      setPriceLabelInput(partnerData.indicativePriceLabel || '');
      setBasePriceInput(String(partnerData.basePriceFcfa ?? 0));
      setSelectedZones(Array.isArray(partnerData.zones) ? [...partnerData.zones] : []);
      setProfileSyncedUid(partnerData.uid);
    }
  }, [partnerData, profileSyncedUid]);

  const currentService = useMemo(() => {
    if (!partnerData) return undefined;
    return services.find((s) => s.id === partnerData.verticalId);
  }, [partnerData, services]);

  const currentCategory = useMemo(() => {
    if (!currentService) return undefined;
    return serviceCategories.find((c) => c.id === currentService.categoryId);
  }, [currentService, serviceCategories]);

  const serviceCatalogOffers = useMemo(
    () => partnerCatalogItems.filter((item) => item.isActive),
    [partnerCatalogItems]
  );

  const getApplicableRateForVertical = useCallback(
    (verticalId: string): number => {
      if (verticalId === 'it_services') {
        return partnerData?.customCommissionRate ?? commissionSettings.it_services.defaultRate;
      }
      if (verticalId === 'tutoring') {
        return partnerData?.customCommissionRate ?? commissionSettings.tutoring.defaultRate;
      }
      if (verticalId === 'electrical') {
        return partnerData?.customCommissionRate ?? commissionSettings.electrical.defaultRate;
      }
      return partnerData?.customCommissionRate ?? 10;
    },
    [commissionSettings, partnerData]
  );

  const defaultRate = partnerData ? getApplicableRateForVertical(partnerData.verticalId) : 10;

  const settlementCycleLabel =
    currentService?.settlementCycleLabel ||
    (partnerData?.verticalId === 'it_services'
      ? 'Règlement hebdomadaire'
      : partnerData?.verticalId === 'tutoring'
      ? 'Règlement mensuel'
      : 'Règlement après chaque intervention');

  // Compteurs & indicateurs temps réel calculés sur l'ensemble des demandes reçues
  const counts = useMemo(() => {
    let enAttente = 0;
    let acceptee = 0;
    let enCours = 0;
    let terminee = 0;
    let closedOther = 0;
    let totalDeclaredFcfa = 0;
    let unpaidCommissionFcfa = 0;
    let paidCommissionFcfa = 0;

    for (const r of allRequests) {
      if (r.status === 'en_attente') enAttente += 1;
      else if (r.status === 'acceptee') acceptee += 1;
      else if (r.status === 'en_cours') enCours += 1;
      else if (r.status === 'terminee') {
        terminee += 1;
        totalDeclaredFcfa += r.declaredAmount || 0;
        if (r.commissionPaid) {
          paidCommissionFcfa += r.commissionAmount || 0;
        } else {
          unpaidCommissionFcfa += r.commissionAmount || 0;
        }
      } else if (r.status === 'refusee' || r.status === 'annulee') {
        closedOther += 1;
      }
    }

    return {
      all: allRequests.length,
      en_attente: enAttente,
      acceptee,
      en_cours: enCours,
      terminee,
      closed_other: closedOther,
      totalDeclaredFcfa,
      unpaidCommissionFcfa,
      paidCommissionFcfa,
    };
  }, [allRequests]);

  const overdueRequests = useMemo(
    () => allRequests.filter((r) => isRequestOverdue48h(r)),
    [allRequests]
  );

  const requestZoneFilterOptions = useMemo(() => {
    const countsByZone = new Map<string, number>();
    for (const r of allRequests) {
      if (r.niameyZone) {
        countsByZone.set(r.niameyZone, (countsByZone.get(r.niameyZone) || 0) + 1);
      }
    }
    const activeCatalogNames = zonesCatalog.filter((z) => z.isActive).map((z) => z.name);
    const baseNames = activeCatalogNames.length > 0 ? activeCatalogNames : [...NIAMEY_ZONES];
    const seen = new Set<string>(baseNames);
    const extraNames = Array.from(countsByZone.keys())
      .filter((z) => !seen.has(z))
      .sort((a, b) => a.localeCompare(b, 'fr'));
    return [...baseNames, ...extraNames].map((name) => ({
      name,
      count: countsByZone.get(name) || 0,
    }));
  }, [allRequests, zonesCatalog]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRequests.filter((r) => {
      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'closed_other'
          ? r.status === 'refusee' || r.status === 'annulee'
          : r.status === statusFilter;

      if (!matchesStatus) return false;
      if (zoneFilter !== 'all' && r.niameyZone !== zoneFilter) return false;
      if (urgencyFilter !== 'all' && r.urgency !== urgencyFilter) return false;
      if (!q) return true;

      return (
        r.id.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.niameyZone.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.clientPhone.toLowerCase().includes(q)
      );
    });
  }, [allRequests, statusFilter, zoneFilter, urgencyFilter, searchQuery]);

  const completedRequests = useMemo(
    () => allRequests.filter((r) => r.status === 'terminee'),
    [allRequests]
  );

  const monthlyRevenueData = useMemo<MonthlyRevenuePoint[]>(() => {
    const now = new Date();
    const buckets: MonthlyRevenuePoint[] = [];
    const byKey = new Map<string, MonthlyRevenuePoint>();

    for (let offset = 5; offset >= 0; offset -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const rawShort = d.toLocaleDateString('fr-FR', { month: 'short' }).replace(/\.$/, '');
      const monthLabel = rawShort.charAt(0).toUpperCase() + rawShort.slice(1);
      const fullMonthLabel = d.toLocaleDateString('fr-FR', {
        month: 'long',
        year: 'numeric',
      });
      const point: MonthlyRevenuePoint = {
        monthKey,
        monthLabel,
        fullMonthLabel,
        totalFacture: 0,
        netPartner: 0,
        commission: 0,
        commissionPaid: 0,
        commissionUnpaid: 0,
        interventions: 0,
      };
      buckets.push(point);
      byKey.set(monthKey, point);
    }

    for (const req of completedRequests) {
      const refIso = req.completedAt || req.updatedAt || req.createdAt;
      const dt = new Date(refIso);
      if (Number.isNaN(dt.getTime())) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const target = byKey.get(key);
      if (!target) continue;

      const declared = req.declaredAmount || 0;
      const comm = req.commissionAmount || 0;
      const net = Math.max(0, declared - comm);

      target.totalFacture += declared;
      target.netPartner += net;
      target.commission += comm;
      if (req.commissionPaid) {
        target.commissionPaid += comm;
      } else {
        target.commissionUnpaid += comm;
      }
      target.interventions += 1;
    }

    return buckets;
  }, [completedRequests]);

  const sixMonthTotalDeclared = useMemo(
    () => monthlyRevenueData.reduce((sum, m) => sum + m.totalFacture, 0),
    [monthlyRevenueData]
  );
  const sixMonthTotalNet = useMemo(
    () => monthlyRevenueData.reduce((sum, m) => sum + m.netPartner, 0),
    [monthlyRevenueData]
  );
  const sixMonthTotalCommissionPaid = useMemo(
    () => monthlyRevenueData.reduce((sum, m) => sum + m.commissionPaid, 0),
    [monthlyRevenueData]
  );

  const netPartnerTotalFcfa = useMemo(
    () =>
      Math.max(
        0,
        counts.totalDeclaredFcfa - counts.paidCommissionFcfa - counts.unpaidCommissionFcfa
      ),
    [counts]
  );

  const summaryPieData = useMemo<SummarySlicePoint[]>(() => {
    const total = counts.totalDeclaredFcfa;
    if (total <= 0) return [];
    const slices: SummarySlicePoint[] = [
      {
        key: 'net',
        name: 'Revenus nets conservés',
        value: netPartnerTotalFcfa,
        color: isDark ? '#38bdf8' : '#0C74C9',
        percent: Math.round((netPartnerTotalFcfa / total) * 100),
      },
      {
        key: 'paid',
        name: 'Commissions payées',
        value: counts.paidCommissionFcfa,
        color: '#10b981',
        percent: Math.round((counts.paidCommissionFcfa / total) * 100),
      },
      {
        key: 'unpaid',
        name: 'Commissions à régler',
        value: counts.unpaidCommissionFcfa,
        color: '#FF9800',
        percent: Math.round((counts.unpaidCommissionFcfa / total) * 100),
      },
    ];
    return slices.filter((s) => s.value > 0);
  }, [counts, netPartnerTotalFcfa, isDark]);

  const totalCommissionGenerated = counts.paidCommissionFcfa + counts.unpaidCommissionFcfa;
  const commissionPaidRatePercent =
    totalCommissionGenerated > 0
      ? Math.round((counts.paidCommissionFcfa / totalCommissionGenerated) * 100)
      : 0;

  const availableZoneNames = useMemo(() => {
    const activeCatalog = zonesCatalog.filter((z) => z.isActive).map((z) => z.name);
    const base = activeCatalog.length > 0 ? activeCatalog : [...NIAMEY_ZONES];
    const extras = selectedZones.filter((z) => !base.includes(z));
    return [...base, ...extras];
  }, [zonesCatalog, selectedZones]);

  // Analyse de la demande par quartier & urgence pour le service du partenaire
  const zoneDemandInsights = useMemo(() => {
    const coveredSet = new Set(partnerData?.zones || []);
    const countsByZone = new Map<string, number>();
    for (const r of allRequests) {
      countsByZone.set(r.niameyZone, (countsByZone.get(r.niameyZone) || 0) + 1);
    }
    const allZonesSet = new Set<string>([
      ...(partnerData?.zones || []),
      ...Array.from(countsByZone.keys()),
    ]);
    return Array.from(allZonesSet)
      .map((zoneName) => ({
        zoneName,
        requestCount: countsByZone.get(zoneName) || 0,
        isCovered: coveredSet.has(zoneName),
      }))
      .sort((a, b) => b.requestCount - a.requestCount || a.zoneName.localeCompare(b.zoneName));
  }, [allRequests, partnerData]);

  const urgencyBreakdown = useMemo(() => {
    let normale = 0;
    let urgente = 0;
    let critique = 0;
    for (const r of allRequests) {
      if (r.urgency === 'critique') critique += 1;
      else if (r.urgency === 'urgente') urgente += 1;
      else normale += 1;
    }
    return { normale, urgente, critique };
  }, [allRequests]);

  const ratingDistribution = useMemo(() => {
    const dist = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: 0,
      percent: 0,
    }));
    if (reviews.length === 0) return dist;
    for (const rev of reviews) {
      const clamped = Math.min(5, Math.max(1, Math.round(rev.rating)));
      const target = dist.find((d) => d.star === clamped);
      if (target) target.count += 1;
    }
    for (const item of dist) {
      item.percent = Math.round((item.count / reviews.length) * 100);
    }
    return dist;
  }, [reviews]);

  const disputesByRequestId = useMemo(() => {
    const map = new Map<string, Dispute>();
    for (const d of disputes) {
      if (!map.has(d.requestId)) {
        map.set(d.requestId, d);
      }
    }
    return map;
  }, [disputes]);

  const openDisputesCount = useMemo(
    () => disputes.filter((d) => d.status === 'ouvert' || d.status === 'en_examen').length,
    [disputes]
  );

  const unreadNotificationsCount = useMemo(
    () => partnerNotifications.filter((n) => !n.read).length,
    [partnerNotifications]
  );

  const eligibleDisputeRequests = useMemo(
    () =>
      allRequests.filter(
        (r) =>
          (r.status === 'acceptee' || r.status === 'en_cours' || r.status === 'terminee') &&
          !disputesByRequestId.has(r.id)
      ),
    [allRequests, disputesByRequestId]
  );

  // Calcul en direct pour la modale de déclaration de montant
  const closingRate = closingReq ? getApplicableRateForVertical(closingReq.verticalId) : defaultRate;
  const parsedAmount = Number(declaredAmountInput.trim());
  const isAmountValid =
    Number.isInteger(parsedAmount) && parsedAmount >= 500;
  const safePreviewAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? Math.round(parsedAmount) : 0;
  const computedCommission = calculateCommissionFcfa(safePreviewAmount, closingRate);
  const netForPartner = Math.max(0, safePreviewAmount - computedCommission);

  const handleStatusTransition = async (
    req: ServiceRequest,
    nextStatus: 'acceptee' | 'refusee' | 'en_cours'
  ) => {
    if (!currentUser || busyRequestId) return;
    setFeedback(null);
    setBusyRequestId(req.id);
    try {
      await updateRequestStatusByPartner(currentUser, req.id, nextStatus);
      setFeedback({
        type: 'success',
        text:
          nextStatus === 'acceptee'
            ? `Demande #${req.id} acceptée. Contactez ${req.clientName} pour planifier l’intervention.`
            : nextStatus === 'en_cours'
            ? `Intervention #${req.id} démarrée. Le suivi de délai de 48h est activé.`
            : `Demande #${req.id} refusée. Le client pourra choisir un autre prestataire.`,
      });
      setConfirmRefuseReq(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de la mise à jour du statut.',
      });
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleOpenClosureModal = (req: ServiceRequest) => {
    setFeedback(null);
    setClosingReq(req);
    const defaultVal =
      partnerData && partnerData.basePriceFcfa >= 500 ? partnerData.basePriceFcfa : 25000;
    setDeclaredAmountInput(String(defaultVal));
  };

  const handleConfirmClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingReq || !currentUser || isSubmittingClosure) return;
    setFeedback(null);

    if (!isAmountValid) {
      setFeedback({
        type: 'error',
        text: 'Veuillez saisir un montant entier d’au moins 500 FCFA.',
      });
      return;
    }

    setIsSubmittingClosure(true);
    setBusyRequestId(closingReq.id);
    try {
      const closed = await completeRequestWithDeclaredAmount({
        partnerUser: currentUser,
        requestId: closingReq.id,
        declaredAmountFcfa: parsedAmount,
      });
      setFeedback({
        type: 'success',
        text: `Intervention #${closed.id} clôturée à ${closed.declaredAmount?.toLocaleString('fr-FR')} FCFA (commission MS-Bukata : ${closed.commissionAmount?.toLocaleString('fr-FR')} FCFA). Le client a été notifié pour évaluer le service.`,
      });
      setClosingReq(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Échec lors de la déclaration du montant.',
      });
    } finally {
      setIsSubmittingClosure(false);
      setBusyRequestId(null);
    }
  };

  const handleConfirmSettlementSubmit = async () => {
    if (!settlingTarget || !currentUser || isConfirmingSettlement) return;
    setFeedback(null);
    setIsConfirmingSettlement(true);

    try {
      if (settlingTarget.mode === 'single') {
        setBusyRequestId(settlingTarget.req.id);
        const updated = await confirmCommissionPaidByPartner(currentUser, settlingTarget.req.id);
        setAllRequests((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        );
        setFeedback({
          type: 'success',
          text: `Règlement confirmé pour l’intervention #${updated.id} (${(updated.commissionAmount || 0).toLocaleString('fr-FR')} FCFA).`,
        });
      } else {
        const res = await confirmAllPartnerCommissionsPaidByPartner(currentUser);
        if (res.count > 0) {
          const nowIso = new Date().toISOString();
          setAllRequests((prev) =>
            prev.map((r) =>
              r.status === 'terminee' && !r.commissionPaid
                ? { ...r, commissionPaid: true, commissionPaidAt: nowIso, updatedAt: nowIso }
                : r
            )
          );
          setFeedback({
            type: 'success',
            text: `${res.count} règlement(s) confirmé(s) pour un total de ${res.totalFcfa.toLocaleString('fr-FR')} FCFA.`,
          });
        }
      }
      setSettlingTarget(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de confirmer le règlement pour le moment.',
      });
    } finally {
      setIsConfirmingSettlement(false);
      setBusyRequestId(null);
    }
  };

  const handleToggleZone = (zoneName: string) => {
    setSelectedZones((prev) =>
      prev.includes(zoneName) ? prev.filter((z) => z !== zoneName) : [...prev, zoneName]
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !partnerData || isSavingProfile) return;
    setFeedback(null);

    if (selectedZones.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Sélectionnez au moins un quartier d’intervention à Niamey.',
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const updated = await updatePartnerSelfProfile(currentUser, {
        bio: bioInput,
        availabilityNote: availabilityInput,
        indicativePriceLabel: priceLabelInput,
        basePriceFcfa: Number(basePriceInput) || 0,
        zones: selectedZones,
      });
      setPartnerData((prev) => (prev ? { ...prev, ...updated } : null));
      setFeedback({
        type: 'success',
        text: 'Votre fiche publique partenaire a été mise à jour dans Firestore.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du profil.',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleOpenDisputeModal = (req: ServiceRequest) => {
    setFeedback(null);
    setDisputeModalReq(req);
    setDisputeReason('');
  };

  const handleConfirmDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeModalReq || !currentUser || isSubmittingDispute) return;
    setFeedback(null);
    setIsSubmittingDispute(true);
    try {
      const created = await createDispute({
        actor: currentUser,
        requestId: disputeModalReq.id,
        reason: disputeReason,
      });
      setDisputes((prev) => [created, ...prev.filter((d) => d.id !== created.id)]);
      setFeedback({
        type: 'success',
        text: `Litige #${created.id} enregistré sur la demande #${disputeModalReq.id}. L’administration MS-Bukata va l’examiner.`,
      });
      setDisputeModalReq(null);
      setDisputeReason('');
      setActiveTab('disputes');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossible d’ouvrir le litige.',
      });
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  // État de chargement initial
  if (initialLoading && !partnerData) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 space-y-3">
          <div className="h-5 w-48 bg-[#F2F6FA] dark:bg-slate-800 rounded" />
          <div className="h-4 w-80 bg-[#F2F6FA] dark:bg-slate-800/60 rounded" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="h-3 w-24 bg-[#F2F6FA] dark:bg-slate-800/60 rounded" />
              <div className="h-7 w-28 bg-[#F2F6FA] dark:bg-slate-800 rounded" />
            </div>
          ))}
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-20 bg-[#F2F6FA] dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  // Aucun profil partenaire enregistré dans Firestore pour cet utilisateur
  if (!partnerData) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EBF4FF] dark:bg-slate-800 text-[#0C74C9] dark:text-sky-400 flex items-center justify-center mx-auto">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-bold text-[#1E293B] dark:text-slate-100">Tableau de bord Partenaire</h1>
            <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed">
              Aucun profil prestataire actif n’est encore associé à votre compte (
              <span className="font-mono text-xs text-[#1E293B] dark:text-slate-200">{effectivePartnerUid || 'non connecté'}</span>
              ). Les fiches partenaires sont activées par l’administrateur MS-Bukata.
            </p>
          </div>
          {loadError && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-3 py-2 text-xs text-rose-800 dark:text-rose-300">
              {loadError}
            </div>
          )}
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void refreshFromServer(false)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0C74C9] text-white text-xs font-bold hover:bg-[#0072CE] disabled:opacity-50 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Vérifier à nouveau
            </button>
          </div>
        </div>
      </div>
    );
  }

  const accountStatusMeta = PARTNER_STATUS_LABELS[partnerData.status];

  return (
    <div className="space-y-6">
      {/* En-tête unique du tableau de bord */}
      <header className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#64748B] dark:text-slate-400">
              <span className="font-bold text-[#0C74C9] dark:text-sky-400">Espace Partenaire MS-Bukata</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${accountStatusMeta.className}`}>{accountStatusMeta.label}</span>
              {partnerData.isExclusive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#FF9800] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Partenaire Exclusif
                  </span>
                </>
              )}
            </div>

            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#1E293B] dark:text-slate-100 tracking-tight">
              {partnerData.businessName}
            </h1>

            <p className="text-xs sm:text-sm text-[#64748B] dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold text-[#1E293B] dark:text-slate-200">{partnerData.fullName}</span>
              <span aria-hidden="true">·</span>
              <span>{currentService?.title || partnerData.verticalId}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-[#0C74C9] dark:text-sky-400">
                Commission {defaultRate}% ({settlementCycleLabel})
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pushStatus && pushStatus.supportedNotifications && (
              <button
                type="button"
                disabled={pushBusy || pushStatus.mode === 'denied'}
                onClick={() => {
                  if (pushStatus.mode === 'fcm' || pushStatus.mode === 'browser_realtime') {
                    void handleDisablePush();
                  } else {
                    void handleEnablePush();
                  }
                }}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  pushStatus.mode === 'fcm' || pushStatus.mode === 'browser_realtime'
                    ? 'border-[#0C74C9]/30 dark:border-sky-800 bg-[#EBF4FF] dark:bg-sky-950/50 text-[#0C74C9] dark:text-sky-300 hover:bg-[#E0EEFF]'
                    : 'border-slate-200/80 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-800 hover:bg-[#EBF4FF] dark:hover:bg-slate-700 text-[#1E293B] dark:text-slate-200'
                }`}
              >
                {pushStatus.mode === 'fcm' || pushStatus.mode === 'browser_realtime' ? (
                  <>
                    <BellRing className="w-3.5 h-3.5 text-[#0C74C9] dark:text-sky-400" />
                    <span>{pushStatus.mode === 'fcm' ? 'Push FCM actif' : 'Alertes actives'}</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5 text-[#0C74C9] dark:text-sky-400" />
                    <span>{pushBusy ? 'Activation...' : 'Activer alertes push'}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void refreshFromServer(false)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-800 hover:bg-[#EBF4FF] dark:hover:bg-slate-700 text-xs font-bold text-[#1E293B] dark:text-slate-200 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0C74C9] dark:text-sky-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              Actualiser
            </button>

            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-800 hover:bg-[#EBF4FF] dark:hover:bg-slate-700 text-xs font-bold text-[#1E293B] dark:text-slate-200 cursor-pointer transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#0C74C9] dark:text-sky-400" />
              Mot de passe
            </button>

            {counts.unpaidCommissionFcfa > 0 && (() => {
              const settlementWaUrl = getPartnerToAdminSettlementWhatsAppUrl(
                partnerData.businessName,
                counts.unpaidCommissionFcfa
              );
              if (!settlementWaUrl) return null;
              return (
                <a
                  href={settlementWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-xs font-bold text-white shadow-xs transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span className="tabular-nums">
                    Régler {counts.unpaidCommissionFcfa.toLocaleString('fr-FR')} FCFA
                  </span>
                </a>
              );
            })()}
          </div>
        </div>
      </header>

      {/* Alertes prioritaires envoyées par l'Administration MS-Bukata */}
      {partnerNotifications.some((n) => !n.read && n.title.startsWith('Alerte')) && (
        <div
          role="status"
          className="rounded-2xl border-2 border-[#FF9800] bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2.5 shadow-sm"
        >
          {partnerNotifications
            .filter((n) => !n.read && n.title.startsWith('Alerte'))
            .slice(0, 3)
            .map((notif) => (
              <div
                key={notif.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FF9800] text-white flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-display font-bold text-sm text-[#1E293B] dark:text-amber-100">
                      {notif.title}
                    </p>
                    <p className="text-[#1E293B] dark:text-amber-200 leading-relaxed">
                      {notif.message}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('requests');
                      setStatusFilter('all');
                      if (notif.requestId) {
                        setSearchQuery(notif.requestId);
                      }
                      void markNotificationRead(effectivePartnerUid, notif.id);
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-white font-bold cursor-pointer whitespace-nowrap"
                  >
                    Voir la demande
                  </button>
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(effectivePartnerUid, notif.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[#1E293B] dark:text-amber-200 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Marquer lu
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Alerte Push Temps Réel lors de l'arrivée d'une nouvelle demande assignée */}
      {incomingAlertReq && (
        <div
          role="status"
          className="rounded-2xl border-2 border-[#0C74C9] bg-[#EBF4FF] dark:bg-sky-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0C74C9] text-white flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="text-xs space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display font-bold text-sm text-[#1E293B] dark:text-sky-100">
                  Nouvelle demande assignée #{incomingAlertReq.id}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-[#0C74C9]/20 font-bold text-[#0C74C9] dark:text-sky-300">
                  {incomingAlertReq.niameyZone}
                </span>
                <span className="font-bold text-[#FF9800] uppercase">
                  {incomingAlertReq.urgency}
                </span>
              </div>
              <p className="text-[#1E293B] dark:text-sky-200">
                <strong>{incomingAlertReq.clientName}</strong> : {incomingAlertReq.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyRequestId === incomingAlertReq.id}
              onClick={() => {
                const target = incomingAlertReq;
                setIncomingAlertReq(null);
                setActiveTab('requests');
                setStatusFilter('acceptee');
                void handleStatusTransition(target, 'acceptee');
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Accepter
            </button>
            <button
              type="button"
              onClick={() => {
                setIncomingAlertReq(null);
                setActiveTab('requests');
                setStatusFilter('en_attente');
              }}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#0C74C9]/30 text-[#0C74C9] dark:text-sky-200 text-xs font-bold cursor-pointer"
            >
              Voir
            </button>
            <button
              type="button"
              onClick={() => setIncomingAlertReq(null)}
              aria-label="Fermer l’alerte"
              className="p-2 text-[#0C74C9] dark:text-sky-300 hover:bg-white/60 dark:hover:bg-sky-900/50 rounded-xl cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Alertes statut compte & délai 48h */}
      {partnerData.status !== 'actif' && (
        <div
          role="alert"
          className={`rounded-xl border p-4 flex items-start gap-3 ${
            partnerData.status === 'suspendu'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
              : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          }`}
        >
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm space-y-0.5">
            <p className="font-semibold">
              {partnerData.status === 'suspendu'
                ? 'Votre compte partenaire est actuellement suspendu'
                : 'Votre dossier partenaire est en cours de validation'}
            </p>
            <p className="opacity-90">
              {partnerData.status === 'suspendu'
                ? 'Votre fiche n’est plus visible aux clients et la clôture de nouvelles interventions est bloquée. Contactez l’administration MS-Bukata.'
                : 'Une fois validé par l’administrateur, votre profil apparaîtra dans le catalogue et vous pourrez recevoir et clôturer des demandes.'}
            </p>
          </div>
        </div>
      )}

      {overdueRequests.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold">
                Délai de 48h dépassé sur {overdueRequests.length} intervention
                {overdueRequests.length > 1 ? 's' : ''}
              </p>
              <p className="text-rose-800 dark:text-rose-300 mt-0.5">
                Déclarez le montant réel dès la fin de la prestation pour éviter un avertissement
                administratif ({partnerData.warningCount}/3 enregistré{partnerData.warningCount > 1 ? 's' : ''}).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('requests');
              setStatusFilter('en_cours');
              setZoneFilter('all');
              setUrgencyFilter('all');
            }}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 shrink-0"
          >
            Voir les interventions
          </button>
        </div>
      )}

      {counts.en_attente > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <span>
              <strong className="tabular-nums">{counts.en_attente}</strong>{' '}
              {counts.en_attente > 1
                ? 'nouvelles demandes attendent votre réponse.'
                : 'nouvelle demande attend votre réponse.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('requests');
              setStatusFilter('en_attente');
              setZoneFilter('all');
              setUrgencyFilter('all');
            }}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold hover:bg-amber-800 shrink-0"
          >
            Traiter maintenant
          </button>
        </div>
      )}

      {(loadError || feedback) && (
        <div
          role={feedback?.type === 'error' || loadError ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium ${
            feedback?.type === 'error' || loadError
              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <span>{loadError || feedback?.text}</span>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setLoadError(null);
            }}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 p-1"
            aria-label="Fermer le message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4 indicateurs KPI alignés */}
      <section aria-label="Indicateurs d’activité" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-xs">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">Demandes à traiter</p>
          <p className="font-display text-2xl font-bold text-[#0C74C9] dark:text-sky-400 tabular-nums">
            {counts.en_attente + counts.acceptee + counts.en_cours}
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
            {counts.en_attente} en attente · {counts.acceptee + counts.en_cours} actives
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-xs">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">Volume déclaré</p>
          <p className="font-display text-2xl font-bold text-[#1E293B] dark:text-slate-100 tabular-nums">
            {counts.totalDeclaredFcfa.toLocaleString('fr-FR')}{' '}
            <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">FCFA</span>
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
            {counts.terminee} intervention{counts.terminee > 1 ? 's' : ''} clôturée
            {counts.terminee > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-xs">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">Commissions à régler</p>
          <p
            className={`font-display text-2xl font-bold tabular-nums ${
              counts.unpaidCommissionFcfa > 0 ? 'text-[#FF9800] dark:text-amber-400' : 'text-[#1E293B] dark:text-slate-100'
            }`}
          >
            {counts.unpaidCommissionFcfa.toLocaleString('fr-FR')}{' '}
            <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">FCFA</span>
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400">{settlementCycleLabel}</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-xs">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">Commissions réglées & note</p>
          <p className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {counts.paidCommissionFcfa.toLocaleString('fr-FR')}{' '}
            <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">FCFA</span>
          </p>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
            {partnerData.stats.averageRating !== null
              ? `Note moyenne ${partnerData.stats.averageRating}/5 (${partnerData.stats.reviewCount} avis)`
              : 'Aucun avis client enregistré'}
          </p>
        </div>
      </section>

      {/* Graphiques : Évolution mensuelle + Récapitulatif des revenus et commissions payées */}
      <section
        aria-label="Graphiques récapitulatifs des revenus et commissions"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4"
      >
        {/* Graphique 1 : Évolution mensuelle (6 derniers mois) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs p-4 sm:p-5 space-y-3 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#EBF4FF] dark:bg-sky-950 border border-[#0C74C9]/20 dark:border-sky-800 text-[#0C74C9] dark:text-sky-400 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                  Revenus & commissions mensuels (6 mois)
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 tabular-nums">
                  Facturé :{' '}
                  <strong className="text-[#1E293B] dark:text-slate-200">
                    {sixMonthTotalDeclared.toLocaleString('fr-FR')} FCFA
                  </strong>{' '}
                  · Net :{' '}
                  <strong className="text-[#0C74C9] dark:text-sky-400">
                    {sixMonthTotalNet.toLocaleString('fr-FR')} FCFA
                  </strong>{' '}
                  · Payées :{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {sixMonthTotalCommissionPaid.toLocaleString('fr-FR')} FCFA
                  </strong>
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0C74C9] dark:bg-sky-400" />
              Revenu net
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
              Commissions payées
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#FF9800]" />
              Commissions à régler
            </span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyRevenueData}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                barCategoryGap="24%"
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={isDark ? '#1e293b' : '#e2e8f0'}
                />
                <XAxis
                  dataKey="monthLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                  tickFormatter={formatCompactFcfaAxis}
                  allowDecimals={false}
                  width={46}
                />
                <Tooltip
                  cursor={{ fill: isDark ? '#1e293b' : '#f2f6fa' }}
                  content={<MonthlyRevenueTooltip />}
                />
                <Bar
                  dataKey="netPartner"
                  stackId="revenue"
                  fill={isDark ? '#38bdf8' : '#0C74C9'}
                  radius={[0, 0, 4, 4]}
                  maxBarSize={42}
                />
                <Bar
                  dataKey="commissionPaid"
                  stackId="revenue"
                  fill="#10b981"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="commissionUnpaid"
                  stackId="revenue"
                  fill="#FF9800"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {sixMonthTotalDeclared === 0 && (
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 text-center pt-1">
              Aucune intervention clôturée sur les 6 derniers mois. Vos barres mensuelles
              apparaîtront dès votre première déclaration de montant.
            </p>
          )}
        </div>

        {/* Graphique 2 : Récapitulatif global des revenus et commissions payées */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs p-4 sm:p-5 space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <PieChartIcon className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                  Récapitulatif revenus & commissions payées
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Répartition cumulée sur {counts.terminee} intervention
                  {counts.terminee > 1 ? 's' : ''} clôturée{counts.terminee > 1 ? 's' : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
            {/* Donut Chart */}
            <div className="sm:col-span-5 relative h-40 w-full flex items-center justify-center">
              {summaryPieData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summaryPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={66}
                      paddingAngle={summaryPieData.length > 1 ? 3 : 0}
                      strokeWidth={0}
                    >
                      {summaryPieData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<SummaryPieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="w-32 h-32 rounded-full border-[14px] border-slate-100 dark:border-slate-800 flex items-center justify-center" />
              )}

              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                  Facturé
                </span>
                <span className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100 tabular-nums">
                  {formatCompactFcfaAxis(counts.totalDeclaredFcfa)}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400">FCFA</span>
              </div>
            </div>

            {/* Détail chiffré du récapitulatif */}
            <div className="sm:col-span-7 space-y-2.5 text-xs">
              <div className="rounded-xl bg-[#F2F6FA] dark:bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#1E293B] dark:text-slate-200 font-medium">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0C74C9] dark:bg-sky-400 shrink-0" />
                  Revenus nets
                </span>
                <span className="font-bold text-[#0C74C9] dark:text-sky-400 tabular-nums whitespace-nowrap">
                  {netPartnerTotalFcfa.toLocaleString('fr-FR')} FCFA
                </span>
              </div>

              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#1E293B] dark:text-slate-200 font-medium">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 shrink-0" />
                  Commissions payées
                </span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                  {counts.paidCommissionFcfa.toLocaleString('fr-FR')} FCFA
                </span>
              </div>

              <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#1E293B] dark:text-slate-200 font-medium">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#FF9800] shrink-0" />
                  Commissions à régler
                </span>
                <span className="font-bold text-[#FF9800] dark:text-amber-400 tabular-nums whitespace-nowrap">
                  {counts.unpaidCommissionFcfa.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
            </div>
          </div>

          {/* Barre de progression du règlement des commissions */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#64748B] dark:text-slate-400 font-medium">
                Taux de commissions payées
              </span>
              <span className="font-bold text-[#1E293B] dark:text-slate-100 tabular-nums">
                {totalCommissionGenerated > 0 ? `${commissionPaidRatePercent}%` : '—'}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${totalCommissionGenerated > 0 ? commissionPaidRatePercent : 0}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Navigation par onglets principaux */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <nav
          aria-label="Sections du tableau de bord partenaire"
          className="flex border-b border-slate-200 dark:border-slate-800 bg-[#F2F6FA] dark:bg-slate-950/60 overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            onClick={() => setActiveTab('service')}
            className={`inline-flex items-center gap-2 px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'service'
                ? 'border-[#0C74C9] dark:border-sky-400 text-[#0C74C9] dark:text-sky-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-slate-200'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            Mon Service
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`inline-flex items-center gap-2 px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'catalog'
                ? 'border-[#0C74C9] dark:border-sky-400 text-[#0C74C9] dark:text-sky-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            Mon Catalogue
            <span className="text-[11px] font-bold opacity-75 tabular-nums">
              ({partnerCatalogItems.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`inline-flex items-center gap-2 px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'requests'
                ? 'border-[#0C74C9] dark:border-sky-400 text-[#0C74C9] dark:text-sky-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-slate-200'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Demandes reçues
            <span className="text-[11px] font-bold opacity-75 tabular-nums">
              ({counts.all})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`inline-flex items-center gap-2 px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'ledger'
                ? 'border-[#0C74C9] dark:border-sky-400 text-[#0C74C9] dark:text-sky-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-slate-200'
            }`}
          >
            <Coins className="w-4 h-4" />
            Déclarations & Commissions
            <span className="text-[11px] font-bold opacity-75 tabular-nums">
              ({counts.terminee})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('disputes')}
            className={`inline-flex items-center gap-2 px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'disputes'
                ? 'border-[#0C74C9] dark:border-sky-400 text-[#0C74C9] dark:text-sky-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-slate-200'
            }`}
          >
            <Scale className="w-4 h-4" />
            Litiges & Alertes
            <span className="text-[11px] font-bold opacity-75 tabular-nums">
              ({openDisputesCount + unreadNotificationsCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 px-5 py-3.5 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'profile'
                ? 'border-[#0C74C9] dark:border-sky-400 text-[#0C74C9] dark:text-sky-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#1E293B] dark:hover:text-slate-200'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Profil & Avis clients
            <span className="text-[11px] font-bold opacity-75 tabular-nums">
              ({reviews.length})
            </span>
          </button>
        </nav>

        {/* ONGLET 0 : MON SERVICE (VUE COMPLÈTE DU PÔLE DU PARTENAIRE) */}
        {activeTab === 'service' && (
          <div className="p-4 sm:p-6 space-y-6">
            {/* Fiche officielle du service + Statut partenaire sur ce service */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Spécification du pôle de service */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F2F6FA]/70 dark:bg-slate-950/60 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#0C74C9] dark:text-sky-400">
                      <span className="inline-flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5" />
                        {currentCategory?.label || currentService?.categoryLabel || 'Pôle MS-Bukata'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#64748B] dark:text-slate-400">
                        {partnerData.verticalId}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#1E293B] dark:text-slate-100">
                      {currentService?.title || partnerData.verticalId}
                    </h2>
                  </div>

                  <Link
                    to="/services"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#EBF4FF] dark:hover:bg-slate-800 text-xs font-semibold text-[#0C74C9] dark:text-sky-300 transition-colors shrink-0"
                  >
                    <span>Voir le catalogue public</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {currentCategory?.description && (
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Catégorie : {currentCategory.description}
                  </p>
                )}

                <p className="text-xs sm:text-sm text-[#1E293B] dark:text-slate-200 leading-relaxed">
                  {currentService?.description ||
                    'Service vérifié MS-Bukata opéré sur l’ensemble des communes de Niamey.'}
                </p>

                {/* Règles de facturation, commission et délai */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 space-y-0.5">
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      Modèle de facturation
                    </p>
                    <p className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                      {currentService?.billingModelLabel || 'Intervention ou devis'}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 space-y-0.5">
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      Votre taux de commission
                    </p>
                    <p className="text-xs font-bold text-[#0C74C9] dark:text-sky-400 tabular-nums">
                      {defaultRate}%{' '}
                      <span className="font-medium text-[#64748B] dark:text-slate-400">
                        {partnerData.customCommissionRate !== undefined
                          ? '(tarif personnalisé)'
                          : `(${currentService?.commissionRuleLabel || 'barème standard'})`}
                      </span>
                    </p>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 space-y-0.5">
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      Cycle de règlement
                    </p>
                    <p className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                      {settlementCycleLabel}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 space-y-0.5">
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      Engagement qualité & capacité
                    </p>
                    <p className="text-xs font-bold text-[#1E293B] dark:text-slate-100">
                      Délai de clôture 48h · {currentService?.targetPartnerCapacity || 'Partenaire agréé'}
                    </p>
                  </div>
                </div>

                {currentService && currentService.examples.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold text-[#1E293B] dark:text-slate-200">
                      Prestations de référence couvertes par ce service :
                    </p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {currentService.examples.map((ex) => (
                        <li
                          key={ex}
                          className="flex items-start gap-2 text-xs text-[#64748B] dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-lg px-2.5 py-2"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0C74C9] dark:text-sky-400 shrink-0 mt-0.5" />
                          <span>{ex}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Carte Synthèse Partenaire & Conformité sur ce service */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                        Votre vitrine client sur ce service
                      </h3>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                        Ce que voient les clients lorsqu’ils commandent cette prestation
                      </p>
                    </div>
                    <BadgeCheck className="w-5 h-5 text-[#0C74C9] dark:text-sky-400 shrink-0" />
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">Tarif affiché</span>
                      <span className="font-bold text-[#1E293B] dark:text-slate-100 text-right">
                        {partnerData.indicativePriceLabel || 'Non défini'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">Tarif de base</span>
                      <span className="font-bold text-[#0C74C9] dark:text-sky-400 tabular-nums">
                        {partnerData.basePriceFcfa > 0
                          ? formatCfa(partnerData.basePriceFcfa)
                          : 'Sur devis'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">Disponibilité</span>
                      <span className="font-semibold text-[#1E293B] dark:text-slate-200 text-right">
                        {partnerData.availabilityNote || 'À renseigner'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">Zones actives</span>
                      <span className="font-bold text-[#1E293B] dark:text-slate-100 tabular-nums">
                        {partnerData.zones.length} quartier{partnerData.zones.length > 1 ? 's' : ''}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">Exclusivité pôle</span>
                      <span className="font-semibold text-[#1E293B] dark:text-slate-200">
                        {partnerData.isExclusive ? 'Partenaire exclusif' : 'Catalogue multi-prestataires'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">Charte anti-contournement</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {partnerData.antiBypassAcceptedAt
                          ? `Acceptée (${formatShortDate(partnerData.antiBypassAcceptedAt)})`
                          : 'Validée'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#64748B] dark:text-slate-400">Avertissements admin</span>
                      <span
                        className={`font-bold tabular-nums ${
                          partnerData.warningCount > 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {partnerData.warningCount} / 3
                      </span>
                    </div>
                  </div>

                  {partnerData.bio && (
                    <div className="rounded-xl bg-[#F2F6FA] dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3 text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">
                      « {partnerData.bio} »
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Modifier tarifs & zones</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('requests');
                      setStatusFilter('all');
                      setZoneFilter('all');
                      setUrgencyFilter('all');
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-800 hover:bg-[#EBF4FF] dark:hover:bg-slate-700 text-xs font-bold text-[#1E293B] dark:text-slate-200 cursor-pointer transition-colors"
                  >
                    Voir demandes ({counts.all})
                  </button>
                </div>
              </div>
            </div>

            {/* Offres du catalogue partenaire enregistrées dans Firestore */}
            {serviceCatalogOffers.length > 0 && (
              <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-bold text-[#1E293B] dark:text-slate-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#FF9800]" />
                      <span>Prestations de votre catalogue actif ({serviceCatalogOffers.length})</span>
                    </h3>
                    <p className="text-xs text-[#64748B] dark:text-slate-400">
                      Offres et tarifs publiés dans votre catalogue partenaire Firestore
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {serviceCatalogOffers.map((offer) => (
                    <div
                      key={offer.id}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          {offer.category && (
                            <p className="text-[11px] font-semibold text-[#0C74C9] dark:text-sky-400">
                              {offer.category}
                            </p>
                          )}
                          <h4 className="text-sm font-bold text-[#1E293B] dark:text-slate-100">
                            {offer.title}
                          </h4>
                        </div>
                        <span className="text-xs font-bold text-[#0C74C9] dark:text-sky-300 bg-[#EBF4FF] dark:bg-sky-950/60 px-2.5 py-1 rounded-lg whitespace-nowrap tabular-nums">
                          {formatCfa(offer.priceFcfa)}
                        </span>
                      </div>

                      {offer.description && (
                        <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                          {offer.description}
                        </p>
                      )}

                      {offer.priceLabel && (
                        <div className="text-[11px] text-[#64748B] dark:text-slate-400 pt-1">
                          <span>Tarif : {offer.priceLabel}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Analyse de la demande par quartier à Niamey & niveau d'urgence */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                      Couverture & demande par quartier à Niamey
                    </h3>
                    <p className="text-xs text-[#64748B] dark:text-slate-400">
                      Volume de demandes reçues dans chaque zone et état de votre couverture
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className="text-xs font-bold text-[#0C74C9] dark:text-sky-400 hover:underline cursor-pointer shrink-0"
                  >
                    Gérer mes zones
                  </button>
                </div>

                {zoneDemandInsights.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-slate-400 py-4">
                    Aucune zone configurée pour l’instant.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                    {zoneDemandInsights.map((z) => (
                      <div
                        key={z.zoneName}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                          z.isCovered
                            ? 'border-slate-200 dark:border-slate-800 bg-[#F2F6FA]/80 dark:bg-slate-950/60'
                            : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/30'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <MapPin
                            className={`w-3.5 h-3.5 shrink-0 ${
                              z.isCovered ? 'text-[#0C74C9] dark:text-sky-400' : 'text-amber-600'
                            }`}
                          />
                          <span className="truncate font-medium text-[#1E293B] dark:text-slate-200">
                            {z.zoneName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="text-[11px] font-bold text-[#1E293B] dark:text-slate-100">
                            {z.requestCount} dem.
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              z.isCovered
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {z.isCovered ? 'Couverte' : 'Hors zone'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                    Répartition de l’activité du service
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Statuts et niveaux d’urgence sur vos {counts.all} demandes
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[#F2F6FA] dark:bg-slate-950/60 p-2.5">
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">Normale</p>
                    <p className="text-base font-bold text-[#1E293B] dark:text-slate-100 tabular-nums">
                      {urgencyBreakdown.normale}
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-2.5">
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">Urgente</p>
                    <p className="text-base font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                      {urgencyBreakdown.urgente}
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 p-2.5">
                    <p className="text-[11px] text-rose-700 dark:text-rose-300">Critique</p>
                    <p className="text-base font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                      {urgencyBreakdown.critique}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-slate-400">En attente de réponse</span>
                    <span className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                      {counts.en_attente}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-slate-400">Acceptées / En cours</span>
                    <span className="font-bold text-[#0C74C9] dark:text-sky-400 tabular-nums">
                      {counts.acceptee + counts.en_cours}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-slate-400">Clôturées & facturées</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {counts.terminee}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-slate-400">Litiges enregistrés</span>
                    <span className="font-bold text-[#1E293B] dark:text-slate-200 tabular-nums">
                      {disputes.length} ({openDisputesCount} actif{openDisputesCount > 1 ? 's' : ''})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Aperçu des dernières demandes reçues */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                  Dernières demandes concernant votre service
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="text-xs font-bold text-[#0C74C9] dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Tout gérer</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {allRequests.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-slate-400 py-3">
                  Aucune demande enregistrée sur votre service pour le moment.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allRequests.slice(0, 4).map((req) => {
                    const meta = STATUS_META[req.status];
                    return (
                      <div
                        key={req.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-500">#{req.id}</span>
                            <span className="font-bold text-[#1E293B] dark:text-slate-100">
                              {req.clientName}
                            </span>
                            <span className="text-[#64748B] dark:text-slate-400">
                              · {req.niameyZone}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${meta.borderClass} ${meta.textClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-[#64748B] dark:text-slate-400 truncate">
                            {req.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('requests');
                            setStatusFilter('all');
                            setZoneFilter('all');
                            setUrgencyFilter('all');
                            setSearchQuery(req.id);
                          }}
                          className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#F2F6FA] dark:bg-slate-800 hover:bg-[#EBF4FF] text-[#0C74C9] dark:text-sky-300 font-bold shrink-0 cursor-pointer"
                        >
                          Ouvrir
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ONGLET CATALOGUE */}
        {activeTab === 'catalog' && (
          <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  Mon Catalogue & Prestations
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Gérez les offres, tarifs et prestations spécifiques affichés dans votre espace et visibles par les clients.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenCreateCatalog}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0C74C9] text-white text-xs font-bold hover:bg-[#0072CE] cursor-pointer transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
                Ajouter une prestation
              </button>
            </div>

            {partnerCatalogItems.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
                <Layers className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Aucun article dans votre catalogue personnel
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Ajoutez vos services, forfaits ou produits phares pour enrichir votre vitrine et faciliter les commandes de vos clients.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateCatalog}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0C74C9] text-white text-xs font-bold hover:bg-[#0072CE] cursor-pointer mt-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Créer mon premier article
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {partnerCatalogItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-xs"
                  >
                    <div className="space-y-2">
                      {item.imageUrl && (
                        <div className="w-full h-32 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">{item.title}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.isActive
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {item.isActive ? 'Actif' : 'Inactif'}
                        </span>
                      </div>
                      {item.category && (
                        <p className="text-[11px] font-semibold text-[#0C74C9] dark:text-sky-400">{item.category}</p>
                      )}
                      {item.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{item.description}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 block">{item.priceLabel || 'Tarif'}</span>
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                          {item.priceFcfa.toLocaleString('fr-FR')} FCFA
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditCatalog(item)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCatalogItem(item)}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      {/* Modale Création / Édition Catalogue */}
      {showCreateCatalogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-6 border border-slate-200 dark:border-slate-800 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingCatalogItem ? 'Modifier la prestation' : 'Ajouter une prestation au catalogue'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateCatalogModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCatalogItem} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Titre de la prestation *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Forfait Vidange & Diagnostic complet"
                  value={catalogTitle}
                  onChange={(e) => setCatalogTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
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
                    value={catalogPrice}
                    onChange={(e) => setCatalogPrice(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Libellé de tarif
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: À partir de / Forfait fixe"
                    value={catalogPriceLabel}
                    onChange={(e) => setCatalogPriceLabel(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Catégorie / Spécialité
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Mécanique auto / Électricité"
                    value={catalogCategory}
                    onChange={(e) => setCatalogCategory(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    URL de l'image (optionnel)
                  </label>
                  <input
                    type="url"
                    placeholder="https://images.unsplash.com/..."
                    value={catalogImageUrl}
                    onChange={(e) => setCatalogImageUrl(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description détaillée
                </label>
                <textarea
                  rows={3}
                  placeholder="Décrivez les prestations incluses, la durée ou les conditions..."
                  value={catalogDescription}
                  onChange={(e) => setCatalogDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="catalogIsActiveCheck"
                  checked={catalogIsActive}
                  onChange={(e) => setCatalogIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600"
                />
                <label htmlFor="catalogIsActiveCheck" className="font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  Prestation active et visible dans mon catalogue
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateCatalogModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 dark:text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={catalogBusy}
                  className="min-h-[40px] px-4 py-2 bg-[#0C74C9] hover:bg-[#0072CE] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {catalogBusy ? 'Enregistrement...' : editingCatalogItem ? 'Mettre à jour' : 'Ajouter au catalogue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ONGLET 1 : DEMANDES REÇUES */}
        {activeTab === 'requests' && (
          <div className="p-4 sm:p-6 space-y-5">
            {/* Recherche + filtres par statut */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'all', label: 'Toutes', count: counts.all },
                    { key: 'en_attente', label: 'À traiter', count: counts.en_attente },
                    { key: 'acceptee', label: 'Acceptées', count: counts.acceptee },
                    { key: 'en_cours', label: 'En cours', count: counts.en_cours },
                    { key: 'terminee', label: 'Terminées', count: counts.terminee },
                    { key: 'closed_other', label: 'Refusées / Annulées', count: counts.closed_other },
                  ] as Array<{ key: RequestFilterKey; label: string; count: number }>
                ).map((tab) => {
                  const active = statusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0C74C9] border-[#0C74C9] text-white shadow-xs'
                          : 'bg-[#F2F6FA] dark:bg-slate-800 border-transparent dark:border-slate-700 text-[#1E293B] dark:text-slate-300 hover:bg-[#EBF4FF] dark:hover:bg-slate-700'
                      }`}
                    >
                      {tab.label}{' '}
                      <span
                        className={`tabular-nums ml-0.5 ${
                          active ? 'text-white/80' : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher client, quartier, #réf..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9] focus:border-[#0C74C9]"
                />
              </div>
            </div>

            {/* Filtres secondaires : Zone de Niamey & Niveau d'urgence */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-[#F2F6FA]/70 dark:bg-slate-950/50 px-3.5 py-2.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
                {/* Filtre par zone de Niamey */}
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="partner-zone-filter"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-slate-400 shrink-0"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#0C74C9] dark:text-sky-400" />
                    <span>Zone :</span>
                  </label>
                  <select
                    id="partner-zone-filter"
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    className="w-full sm:w-56 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0C74C9] focus:border-[#0C74C9] cursor-pointer"
                  >
                    <option value="all">Toutes les zones ({allRequests.length})</option>
                    {requestZoneFilterOptions.map((zone) => (
                      <option key={zone.name} value={zone.name}>
                        {zone.name}
                        {zone.count > 0 ? ` (${zone.count})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Filtre par niveau d'urgence */}
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par niveau d’urgence">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-slate-400 mr-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Urgence :</span>
                  </span>
                  {(
                    [
                      {
                        key: 'all',
                        label: 'Toutes',
                        count: allRequests.length,
                        activeClass: 'bg-[#0C74C9] border-[#0C74C9] text-white',
                      },
                      {
                        key: 'normale',
                        label: 'Normale',
                        count: urgencyBreakdown.normale,
                        activeClass: 'bg-slate-800 dark:bg-slate-200 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900',
                      },
                      {
                        key: 'urgente',
                        label: 'Urgente',
                        count: urgencyBreakdown.urgente,
                        activeClass: 'bg-amber-600 border-amber-600 text-white',
                      },
                      {
                        key: 'critique',
                        label: 'Critique',
                        count: urgencyBreakdown.critique,
                        activeClass: 'bg-rose-600 border-rose-600 text-white',
                      },
                    ] as Array<{
                      key: 'all' | UrgencyLevel;
                      label: string;
                      count: number;
                      activeClass: string;
                    }>
                  ).map((opt) => {
                    const active = urgencyFilter === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setUrgencyFilter(opt.key)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? opt.activeClass
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-[#1E293B] dark:text-slate-300 hover:bg-[#EBF4FF] dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}{' '}
                        <span
                          className={`tabular-nums ml-0.5 ${
                            active ? 'opacity-85' : 'text-[#64748B] dark:text-slate-400'
                          }`}
                        >
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between xl:justify-end gap-3 text-xs">
                <span className="text-[#64748B] dark:text-slate-400 tabular-nums">
                  <strong className="text-[#1E293B] dark:text-slate-200">{filteredRequests.length}</strong>{' '}
                  demande{filteredRequests.length > 1 ? 's' : ''} affichée{filteredRequests.length > 1 ? 's' : ''}
                </span>
                {(statusFilter !== 'all' ||
                  zoneFilter !== 'all' ||
                  urgencyFilter !== 'all' ||
                  searchQuery.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setZoneFilter('all');
                      setUrgencyFilter('all');
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-[#1E293B] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    Réinitialiser
                  </button>
                )}
              </div>
            </div>

            {/* Liste des demandes */}
            {filteredRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-12 px-4 text-center space-y-2">
                <ClipboardList className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {allRequests.length === 0
                    ? 'Aucune demande reçue pour le moment'
                    : 'Aucune demande ne correspond à ce filtre'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {allRequests.length === 0
                    ? 'Dès qu’un client à Niamey sélectionne votre profil, la demande s’affiche ici en temps réel.'
                    : 'Modifiez la zone, le niveau d’urgence ou revenez sur Toutes pour consulter l’ensemble des demandes.'}
                </p>
                {(statusFilter !== 'all' ||
                  zoneFilter !== 'all' ||
                  urgencyFilter !== 'all' ||
                  searchQuery.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setZoneFilter('all');
                      setUrgencyFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-2 inline-flex items-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRequests.map((req) => {
                  const statusMeta = STATUS_META[req.status];
                  const urgencyMeta = URGENCY_LABELS[req.urgency];
                  const hoursElapsed = getHoursElapsedSinceStart(req);
                  const overdue = isRequestOverdue48h(req);
                  const isBusy = busyRequestId === req.id;

                  return (
                    <article
                      key={req.id}
                      className={`rounded-xl border p-4 sm:p-5 transition-colors ${
                        overdue
                          ? 'border-rose-300 dark:border-rose-800 bg-rose-50/30 dark:bg-rose-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                        {/* Bloc info demande */}
                        <div className="space-y-2.5 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                              #{req.id}
                            </span>

                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${statusMeta.borderClass} ${statusMeta.textClass}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                              {statusMeta.label}
                            </span>

                            <span className={`text-xs ${urgencyMeta.className}`}>
                              Urgence : {urgencyMeta.label}
                            </span>

                            {(req.status === 'acceptee' || req.status === 'en_cours') && (
                              <span
                                className={`inline-flex items-center gap-1 text-xs tabular-nums ${
                                  overdue ? 'text-rose-700 dark:text-rose-400 font-semibold' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                <CalendarClock className="w-3.5 h-3.5" />
                                {overdue
                                  ? `Délai 48h dépassé (${hoursElapsed}h écoulées)`
                                  : `Suivi ${hoursElapsed}h / 48h`}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                              {req.clientName}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              {req.niameyZone}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {formatNigerPhoneDisplay(req.clientPhone)}
                            </span>
                            <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                              Reçue le {formatDateTime(req.createdAt)}
                            </span>
                          </div>

                          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800 rounded-lg px-3.5 py-2.5">
                            {req.description}
                          </p>

                          {req.status === 'terminee' && req.declaredAmount !== null && (
                            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-xs">
                              <span className="text-slate-700 dark:text-slate-300">
                                Montant déclaré :{' '}
                                <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
                                  {req.declaredAmount.toLocaleString('fr-FR')} FCFA
                                </strong>
                              </span>
                              <span className="text-slate-700 dark:text-slate-300">
                                Commission ({req.commissionRate}%) :{' '}
                                <strong className="text-amber-700 dark:text-amber-400 tabular-nums">
                                  {(req.commissionAmount || 0).toLocaleString('fr-FR')} FCFA
                                </strong>
                              </span>
                              <span className="text-slate-700 dark:text-slate-300">
                                Net partenaire :{' '}
                                <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                                  {(
                                    req.declaredAmount - (req.commissionAmount || 0)
                                  ).toLocaleString('fr-FR')}{' '}
                                  FCFA
                                </strong>
                              </span>
                              <span
                                className={`font-semibold ${
                                  req.commissionPaid
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {req.commissionPaid ? 'Commission réglée' : 'Commission à régler'}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Actions contextuelles */}
                        <div className="flex flex-wrap lg:flex-col items-stretch lg:items-end gap-2 shrink-0 lg:w-52">
                          {req.status === 'en_attente' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleStatusTransition(req, 'acceptee')}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                {isBusy ? 'Mise à jour...' : 'Accepter'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmRefuseReq(req)}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                                Refuser
                              </button>
                            </>
                          )}

                          {req.status === 'acceptee' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleStatusTransition(req, 'en_cours')}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                              >
                                <Play className="w-3.5 h-3.5" />
                                {isBusy ? 'Mise à jour...' : 'Démarrer l’intervention'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy || partnerData.status !== 'actif'}
                                onClick={() => handleOpenClosureModal(req)}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0C74C9]/30 dark:border-sky-800 bg-[#EBF4FF] dark:bg-sky-950/50 hover:bg-[#E0EEFF] dark:hover:bg-sky-900/60 text-[#0C74C9] dark:text-sky-300 text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                Déclarer le montant
                              </button>
                            </>
                          )}

                          {req.status === 'en_cours' && (
                            <button
                              type="button"
                              disabled={isBusy || partnerData.status !== 'actif'}
                              onClick={() => handleOpenClosureModal(req)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              Déclarer le montant
                            </button>
                          )}

                          {req.status === 'terminee' && !req.commissionPaid && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setSettlingTarget({ mode: 'single', req })}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Confirmer le règlement
                            </button>
                          )}

                          {req.status !== 'refusee' && req.status !== 'annulee' && (
                            <a
                              href={getPartnerToClientWhatsAppUrl(req)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-800 hover:bg-[#EBF4FF] dark:hover:bg-slate-700 text-[#1E293B] dark:text-slate-200 text-xs font-semibold transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              Contacter client
                            </a>
                          )}

                          {(req.status === 'acceptee' || req.status === 'en_cours' || req.status === 'terminee') && (
                            disputesByRequestId.has(req.id) ? (
                              <button
                                type="button"
                                onClick={() => setActiveTab('disputes')}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer transition-colors"
                              >
                                <Scale className="w-3.5 h-3.5" />
                                Litige en suivi
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenDisputeModal(req)}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[#64748B] dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-semibold cursor-pointer transition-colors"
                              >
                                <Scale className="w-3.5 h-3.5" />
                                Signaler un litige
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 2 : DÉCLARATIONS & COMMISSIONS */}
        {activeTab === 'ledger' && (
          <div className="p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-[#F2F6FA] dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4">
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#1E293B] dark:text-slate-100">
                  Suivi financier · {settlementCycleLabel}
                </p>
                <p className="text-[#64748B] dark:text-slate-400 tabular-nums">
                  Taux de commission appliqué : {defaultRate}% · Solde dû à MS-Bukata :{' '}
                  <strong className="text-[#0C74C9] dark:text-sky-400">
                    {counts.unpaidCommissionFcfa.toLocaleString('fr-FR')} FCFA
                  </strong>
                </p>
              </div>
              {counts.unpaidCommissionFcfa > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setSettlingTarget({
                        mode: 'all',
                        count: completedRequests.filter((r) => !r.commissionPaid).length,
                        totalFcfa: counts.unpaidCommissionFcfa,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Confirmer tout le règlement
                  </button>
                  {(() => {
                    const settlementWaUrl = getPartnerToAdminSettlementWhatsAppUrl(
                      partnerData.businessName,
                      counts.unpaidCommissionFcfa
                    );
                    if (!settlementWaUrl) return null;
                    return (
                      <a
                        href={settlementWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-white text-xs font-bold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Via WhatsApp
                      </a>
                    );
                  })()}
                </div>
              )}
            </div>

            {completedRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-12 px-4 text-center space-y-2">
                <Coins className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Aucune intervention clôturée pour le moment
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Dès que vous déclarez le montant d’une prestation acceptée ou en cours, la ligne
                  comptable et le calcul de commission apparaissent ici.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 text-slate-600 dark:text-slate-400 font-semibold">
                      <th className="py-3 px-4">Référence</th>
                      <th className="py-3 px-4">Date clôture</th>
                      <th className="py-3 px-4">Client & Quartier</th>
                      <th className="py-3 px-4 text-right">Montant déclaré</th>
                      <th className="py-3 px-4 text-right">Taux</th>
                      <th className="py-3 px-4 text-right">Commission</th>
                      <th className="py-3 px-4 text-right">Net partenaire</th>
                      <th className="py-3 px-4">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {completedRequests.map((req) => {
                      const declared = req.declaredAmount || 0;
                      const comm = req.commissionAmount || 0;
                      const net = Math.max(0, declared - comm);
                      return (
                        <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                          <td className="py-3 px-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                            #{req.id}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatShortDate(req.completedAt || req.updatedAt)}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{req.clientName}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{req.niameyZone}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                            {declared.toLocaleString('fr-FR')} FCFA
                          </td>
                          <td className="py-3 px-4 text-right text-slate-600 dark:text-slate-400 tabular-nums">
                            {req.commissionRate ?? defaultRate}%
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                            {comm.toLocaleString('fr-FR')} FCFA
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            {net.toLocaleString('fr-FR')} FCFA
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {req.commissionPaid ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Réglée
                                </span>
                                {req.commissionPaidAt && (
                                  <p className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                                    Le {formatShortDate(req.commissionPaidAt)}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                                  <Clock className="w-3.5 h-3.5" />À régler
                                </span>
                                <button
                                  type="button"
                                  disabled={busyRequestId === req.id}
                                  onClick={() => setSettlingTarget({ mode: 'single', req })}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer transition-colors"
                                >
                                  Confirmer règlement
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 font-bold text-slate-900 dark:text-slate-100">
                      <td colSpan={3} className="py-3 px-4">
                        Totaux ({completedRequests.length} intervention
                        {completedRequests.length > 1 ? 's' : ''})
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        {counts.totalDeclaredFcfa.toLocaleString('fr-FR')} FCFA
                      </td>
                      <td className="py-3 px-4 text-right text-slate-400">—</td>
                      <td className="py-3 px-4 text-right text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                        {(counts.unpaidCommissionFcfa + counts.paidCommissionFcfa).toLocaleString(
                          'fr-FR'
                        )}{' '}
                        FCFA
                      </td>
                      <td className="py-3 px-4 text-right text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {Math.max(
                          0,
                          counts.totalDeclaredFcfa -
                            counts.unpaidCommissionFcfa -
                            counts.paidCommissionFcfa
                        ).toLocaleString('fr-FR')}{' '}
                        FCFA
                      </td>
                      <td className="py-3 px-4 text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                        Dû : {counts.unpaidCommissionFcfa.toLocaleString('fr-FR')} FCFA
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ONGLET 3 : LITIGES & NOTIFICATIONS */}
        {activeTab === 'disputes' && (
          <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Suivi des litiges */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                    Litiges liés à votre service ({disputes.length})
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                    Suivez les signalements ouverts et l’arbitrage de l’équipe MS-Bukata
                  </p>
                </div>
                {eligibleDisputeRequests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleOpenDisputeModal(eligibleDisputeRequests[0])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer shrink-0 transition-colors"
                  >
                    <Scale className="w-3.5 h-3.5" />
                    Ouvrir un litige
                  </button>
                )}
              </div>

              {disputes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-10 px-4 text-center space-y-2">
                  <Scale className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Aucun litige enregistré
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    En cas de désaccord sur une prestation acceptée, en cours ou clôturée, vous
                    pouvez ouvrir un litige directement depuis l’onglet Demandes reçues.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {disputes.map((d) => {
                    const meta = DISPUTE_STATUS_META[d.status];
                    return (
                      <div
                        key={d.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-500">#{d.id}</span>
                            <span className="text-[#64748B] dark:text-slate-400">
                              · Demande <strong className="font-mono">#{d.requestId}</strong>
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#64748B] dark:text-slate-400">
                          <span>
                            Client : <strong className="text-[#1E293B] dark:text-slate-200">{d.clientName}</strong>
                          </span>
                          <span>
                            Ouvert par :{' '}
                            <strong className="text-[#1E293B] dark:text-slate-200">
                              {d.openedByRole === 'partner' ? 'Vous (Partenaire)' : 'Client'}
                            </strong>
                          </span>
                          <span className="tabular-nums">Le {formatDateTime(d.createdAt)}</span>
                        </div>

                        <p className="text-slate-800 dark:text-slate-200 bg-[#F2F6FA] dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 rounded-lg p-3 leading-relaxed">
                          {d.reason}
                        </p>

                        {d.adminResolutionNote && (
                          <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 space-y-1">
                            <p className="font-bold text-emerald-800 dark:text-emerald-300">
                              Décision de l’administration :
                            </p>
                            <p className="text-emerald-900 dark:text-emerald-200">
                              {d.adminResolutionNote}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Historique complet des notifications */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                    Notifications reçues ({partnerNotifications.length})
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                    {unreadNotificationsCount} non lue{unreadNotificationsCount > 1 ? 's' : ''}
                  </p>
                </div>
                {unreadNotificationsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllNotificationsRead(effectivePartnerUid, false)}
                    className="text-xs font-bold text-[#0C74C9] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Tout marquer lu
                  </button>
                )}
              </div>

              {partnerNotifications.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-10 px-4 text-center space-y-1.5">
                  <Bell className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Aucune notification pour le moment
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[32rem] overflow-y-auto pr-1">
                  {partnerNotifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                        notif.read
                          ? 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900'
                          : 'border-[#0C74C9]/40 dark:border-sky-800 bg-[#EBF4FF]/60 dark:bg-sky-950/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-[#1E293B] dark:text-slate-100">
                          {notif.title}
                        </p>
                        {!notif.read && (
                          <button
                            type="button"
                            onClick={() => void markNotificationRead(effectivePartnerUid, notif.id)}
                            className="text-[11px] font-semibold text-[#0C74C9] dark:text-sky-400 hover:underline shrink-0 cursor-pointer"
                          >
                            Marquer lu
                          </button>
                        )}
                      </div>
                      <p className="text-[#64748B] dark:text-slate-300 leading-relaxed">
                        {notif.message}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                        <span className="tabular-nums">{formatDateTime(notif.createdAt)}</span>
                        {notif.requestId && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('requests');
                              setStatusFilter('all');
                              setSearchQuery(notif.requestId || '');
                              if (!notif.read) {
                                void markNotificationRead(effectivePartnerUid, notif.id);
                              }
                            }}
                            className="font-semibold text-[#0C74C9] dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            Voir #{notif.requestId}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ONGLET 4 : PROFIL PUBLIC & AVIS CLIENTS */}
        {activeTab === 'profile' && (
          <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Formulaire d'édition des champs autorisés par firestore.rules */}
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-4 bg-white dark:bg-slate-900"
            >
              <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
                  Informations visibles par les clients
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                  Mettez à jour votre présentation, vos tarifs indicatifs et vos quartiers
                  d’intervention à Niamey.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#1E293B] dark:text-slate-300 mb-1">
                    Tarif indicatif affiché
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={priceLabelInput}
                    onChange={(e) => setPriceLabelInput(e.target.value)}
                    placeholder="Ex : 15 000 – 35 000 FCFA / intervention"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1E293B] dark:text-slate-300 mb-1">
                    Tarif de base (FCFA)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    required
                    value={basePriceInput}
                    onChange={(e) => setBasePriceInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 tabular-nums focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E293B] dark:text-slate-300 mb-1">
                  Disponibilité & délais
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={availabilityInput}
                  onChange={(e) => setAvailabilityInput(e.target.value)}
                  placeholder="Ex : Lun–Sam 08h–19h · Intervention rapide"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1E293B] dark:text-slate-300 mb-1">
                  Présentation & spécialités ({bioInput.length}/600)
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder="Décrivez votre expérience, vos équipements et les prestations couvertes."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
                />
              </div>

              <div>
                <p className="text-xs font-bold text-[#1E293B] dark:text-slate-300 mb-2">
                  Quartiers d’intervention à Niamey ({selectedZones.length} sélectionné
                  {selectedZones.length > 1 ? 's' : ''})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 bg-[#F2F6FA]/70 dark:bg-slate-950/50">
                  {availableZoneNames.map((zoneName) => {
                    const checked = selectedZones.includes(zoneName);
                    return (
                      <button
                        key={zoneName}
                        type="button"
                        onClick={() => handleToggleZone(zoneName)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                          checked
                            ? 'border-[#0C74C9] dark:border-sky-700 bg-[#EBF4FF] dark:bg-sky-950/60 text-[#0C74C9] dark:text-sky-200 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#64748B] dark:text-slate-300 hover:bg-[#EBF4FF]/40 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#0C74C9] border-[#0C74C9] text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="truncate">{zoneName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1 text-[11px] text-[#64748B] dark:text-slate-400">
                  <p>
                    Téléphone enregistré :{' '}
                    <span className="font-mono font-semibold text-[#1E293B] dark:text-slate-200">
                      {formatNigerPhoneDisplay(partnerData.phone)}
                    </span>
                  </p>
                  <p>
                    E-mail de récupération :{' '}
                    <span className="font-mono font-semibold text-[#1E293B] dark:text-slate-200">
                      {currentUser?.recoveryEmail || 'Non renseigné'}
                    </span>{' '}
                    <button
                      type="button"
                      onClick={() => setShowPasswordModal(true)}
                      className="ml-1 text-[#0C74C9] dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                    >
                      {currentUser?.recoveryEmail ? 'Modifier' : 'Ajouter'}
                    </button>
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-4 py-2.5 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {isSavingProfile ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>

            {/* Avis clients vérifiés */}
            <div className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 bg-white dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Avis clients vérifiés</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Publiés uniquement après clôture d’une demande
                  </p>
                </div>
                {partnerData.stats.averageRating !== null && (
                  <div className="text-right tabular-nums">
                    <p className="text-lg font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                      {partnerData.stats.averageRating}/5
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {partnerData.stats.reviewCount} avis
                    </p>
                  </div>
                )}
              </div>

              {reviews.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <Star className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Aucun avis client pour le moment
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Les clients peuvent évaluer votre prestation dès que le montant final est
                    déclaré.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Répartition des notes par étoiles */}
                  <div className="rounded-xl bg-[#F2F6FA] dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3 space-y-1.5">
                    {ratingDistribution.map((row) => (
                      <div key={row.star} className="flex items-center gap-2 text-[11px]">
                        <span className="w-7 font-semibold text-[#1E293B] dark:text-slate-200 tabular-nums">
                          {row.star} ★
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{ width: `${row.percent}%` }}
                          />
                        </div>
                        <span className="w-8 text-right text-[#64748B] dark:text-slate-400 tabular-nums">
                          {row.count}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3 max-h-[26rem] overflow-y-auto pr-1">
                    {reviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {rev.clientName}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            {rev.rating}/5
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{rev.comment}</p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                          Demande #{rev.requestId} · {formatShortDate(rev.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modale de confirmation de refus */}
      {confirmRefuseReq && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="refuse-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="refuse-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Refuser la demande #{confirmRefuseReq.id}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Client : <strong>{confirmRefuseReq.clientName}</strong> ({confirmRefuseReq.niameyZone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRefuseReq(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              Cette action est définitive : la demande sera marquée comme refusée et vous ne
              pourrez plus l’accepter ni déclarer un montant dessus.
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyRequestId === confirmRefuseReq.id}
                onClick={() => setConfirmRefuseReq(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busyRequestId === confirmRefuseReq.id}
                onClick={() => void handleStatusTransition(confirmRefuseReq, 'refusee')}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                {busyRequestId === confirmRefuseReq.id
                  ? 'Refus en cours...'
                  : 'Confirmer le refus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de clôture et déclaration du montant réel après intervention */}
      {closingReq && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="closure-modal-title"
        >
          <form
            onSubmit={handleConfirmClosure}
            className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="closure-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Déclarer le montant de l’intervention
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Demande <span className="font-mono">#{closingReq.id}</span> ·{' '}
                  {closingReq.clientName} ({closingReq.niameyZone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClosingReq(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="declared-amount-fcfa"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Montant réel facturé au client (en FCFA, minimum 500)
              </label>
              <input
                id="declared-amount-fcfa"
                type="number"
                min={500}
                step={500}
                required
                value={declaredAmountInput}
                onChange={(e) => setDeclaredAmountInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-base font-bold text-[#1E293B] dark:text-slate-100 tabular-nums focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9] focus:border-[#0C74C9]"
              />
              {!isAmountValid && declaredAmountInput.trim().length > 0 && (
                <p className="text-[11px] text-rose-700 dark:text-rose-400 mt-1">
                  Saisissez un montant entier supérieur ou égal à 500 FCFA.
                </p>
              )}
            </div>

            <div className="rounded-xl bg-[#F2F6FA] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2 text-xs">
              <div className="flex justify-between text-[#64748B] dark:text-slate-400">
                <span>Montant client déclaré</span>
                <span className="font-semibold text-[#1E293B] dark:text-slate-100 tabular-nums">
                  {safePreviewAmount.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              <div className="flex justify-between text-[#64748B] dark:text-slate-400">
                <span>Taux de commission MS-Bukata</span>
                <span className="font-semibold text-[#1E293B] dark:text-slate-100 tabular-nums">{closingRate}%</span>
              </div>
              <div className="flex justify-between text-[#FF9800] dark:text-amber-400 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold">Commission due à MS-Bukata</span>
                <span className="font-bold tabular-nums">
                  {computedCommission.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              <div className="flex justify-between text-[#0C74C9] dark:text-sky-400">
                <span className="font-semibold">Part nette conservée</span>
                <span className="font-bold tabular-nums">
                  {netForPartner.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 pt-1">{settlementCycleLabel}</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isSubmittingClosure}
                onClick={() => setClosingReq(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#64748B] dark:text-slate-300 hover:bg-[#F2F6FA] dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmittingClosure || !isAmountValid}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
              >
                <FileCheck2 className="w-3.5 h-3.5" />
                {isSubmittingClosure ? 'Validation...' : 'Valider et clôturer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modale de confirmation de règlement de commission */}
      {settlingTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settlement-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Coins className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="settlement-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Confirmer le règlement
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {settlingTarget.mode === 'single'
                      ? `Intervention #${settlingTarget.req.id} · ${settlingTarget.req.clientName}`
                      : `${settlingTarget.count} commission(s) en attente`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isConfirmingSettlement}
                onClick={() => setSettlingTarget(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F2F6FA] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-4 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#64748B] dark:text-slate-400">
                <span>Montant de commission réglé</span>
                <strong className="text-emerald-700 dark:text-emerald-400 text-sm tabular-nums">
                  {(settlingTarget.mode === 'single'
                    ? settlingTarget.req.commissionAmount || 0
                    : settlingTarget.totalFcfa
                  ).toLocaleString('fr-FR')}{' '}
                  FCFA
                </strong>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 pt-1">
                En confirmant, le statut passera immédiatement à « Réglée » et l’administrateur MS-Bukata recevra une notification.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isConfirmingSettlement}
                onClick={() => setSettlingTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#64748B] dark:text-slate-300 hover:bg-[#F2F6FA] dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isConfirmingSettlement}
                onClick={() => void handleConfirmSettlementSubmit()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isConfirmingSettlement ? 'Confirmation...' : 'Confirmer le règlement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale d'ouverture de litige par le partenaire */}
      {disputeModalReq && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dispute-modal-title"
        >
          <form
            onSubmit={handleConfirmDispute}
            className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="dispute-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Signaler un litige
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Demande <span className="font-mono">#{disputeModalReq.id}</span> ·{' '}
                  {disputeModalReq.clientName} ({disputeModalReq.niameyZone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDisputeModalReq(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {eligibleDisputeRequests.length > 1 && (
              <div>
                <label
                  htmlFor="dispute-request-select"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Demande concernée
                </label>
                <select
                  id="dispute-request-select"
                  value={disputeModalReq.id}
                  onChange={(e) => {
                    const next = eligibleDisputeRequests.find((r) => r.id === e.target.value);
                    if (next) setDisputeModalReq(next);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100"
                >
                  {eligibleDisputeRequests.map((r) => (
                    <option key={r.id} value={r.id}>
                      #{r.id} · {r.clientName} ({r.niameyZone})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="dispute-reason-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Motif du litige (client injoignable, annulation sur place, désaccord tarifaire...)
              </label>
              <textarea
                id="dispute-reason-input"
                rows={4}
                required
                minLength={3}
                maxLength={1000}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Décrivez précisément la situation pour l’équipe d’arbitrage MS-Bukata..."
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F2F6FA] dark:bg-slate-950 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0C74C9]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isSubmittingDispute}
                onClick={() => setDisputeModalReq(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#64748B] dark:text-slate-300 hover:bg-[#F2F6FA] dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmittingDispute || disputeReason.trim().length < 3}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
              >
                <Scale className="w-3.5 h-3.5" />
                {isSubmittingDispute ? 'Envoi...' : 'Enregistrer le litige'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ChangePasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
};
