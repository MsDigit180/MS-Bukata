import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FolderTree,
  KeyRound,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Wallet,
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
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import {
  createPartnerByAdmin,
  createServiceCategory,
  createServiceVertical,
  createStarterCollectionRecords,
  deletePartnerByAdmin,
  deleteServiceCategory,
  deleteServiceVertical,
  getAllPartnersForAdmin,
  getAllUsers,
  getAuditLogs,
  getCommissionSettings,
  getDisputesForUser,
  getLastInitError,
  getReviewsForClient,
  getHoursElapsedSinceStart,
  getRequestsForUser,
  getServiceCategories,
  getServices,
  initializeAllBaseCollections,
  inspectFirestoreCollectionsStatus,
  issue48hWarningToPartner,
  isRequestOverdue48h,
  markAllPartnerCommissionsPaidByAdmin,
  markCommissionPaidByAdmin,
  resolveDisputeByAdmin,
  subscribeAuditLogs,
  subscribeServiceCategories,
  subscribeServices,
  updateCommissionSettings,
  updatePartnerStatusByAdmin,
  updateServiceCategory,
  updateServiceCategoryDoc,
} from '../services/dataService';
import {
  AuditLog,
  CommissionSettings,
  Dispute,
  DisputeStatus,
  FirestoreCollectionStatus,
  NIAMEY_ZONES,
  PartnerAggregatedStats,
  PartnerProfile,
  PartnerStatus,
  ServiceCategory,
  ServiceRequest,
  ServiceVertical,
  SettlementCycle,
  UserProfile,
  VerticalId,
} from '../types/models';
import { formatNigerPhoneDisplay } from '../services/firebaseClient';
import { getAdminToPartnerReminderWhatsAppUrl } from '../utils/whatsapp';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DEFAULT_SERVICE_CATEGORIES,
  DEFAULT_SERVICES,
  FIRESTORE_COLLECTIONS_CATALOG,
} from '../data/seedData';
import {
  buildServiceCategoriesList,
  groupServicesByCategory,
} from '../utils/serviceCatalog';

type AdminTab = 'dashboard' | 'partners' | 'clients' | 'services' | 'commissions' | 'disputes' | 'collections';

export const AdminSpace: React.FC = () => {
  const { currentUser } = useAuth();
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const effectiveAdmin = currentUser as UserProfile;

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [partners, setPartners] = useState<
    Array<PartnerProfile & { stats: PartnerAggregatedStats }>
  >([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [inspectingClient, setInspectingClient] = useState<UserProfile | null>(null);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [commSettings, setCommSettings] = useState<CommissionSettings>(() =>
    getCommissionSettings()
  );
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [showCreatePartnerModal, setShowCreatePartnerModal] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newBusinessName, setNewBusinessName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newTempPassword, setNewTempPassword] = useState('');
  const [newCommissionRate, setNewCommissionRate] = useState('12');
  const [newPriceLabel, setNewPriceLabel] = useState('');
  const [newBasePrice, setNewBasePrice] = useState('');
  const [newBio, setNewBio] = useState('');
  const [newAvailability, setNewAvailability] = useState('');
  const [newSelectedZones, setNewSelectedZones] = useState<string[]>([
    NIAMEY_ZONES[0],
  ]);
  const [newPartnerVerticalId, setNewPartnerVerticalId] = useState<VerticalId>('it_services');
  const [newInitialStatus, setNewInitialStatus] = useState<PartnerStatus>('actif');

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
  const [collectionsLoading, setCollectionsLoading] = useState(false);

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

  const categoriesList = useMemo(
    () =>
      buildServiceCategoriesList(
        services.length > 0 ? services : DEFAULT_SERVICES,
        serviceCategories
      ),
    [services, serviceCategories]
  );

  const orderedCategoriesForAdmin = useMemo(() => {
    const base =
      serviceCategories.length > 0 ? serviceCategories : DEFAULT_SERVICE_CATEGORIES;
    return [...base].sort((a, b) => a.order - b.order);
  }, [serviceCategories]);

  const filteredAdminServices = useMemo(() => {
    const list =
      serviceCategoryFilter === 'all'
        ? services
        : services.filter((s) => (s.categoryId || 'autres') === serviceCategoryFilter);
    return [...list].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  }, [services, serviceCategoryFilter]);

  const partnerModalServiceGroups = useMemo(
    () =>
      groupServicesByCategory(
        services.length > 0 ? services : DEFAULT_SERVICES,
        serviceCategories
      ),
    [services, serviceCategories]
  );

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
    setRequests(getRequestsForUser(effectiveAdmin, { pageSize: 100 }));
    setUsers(getAllUsers());
    setDisputes(getDisputesForUser(effectiveAdmin));
    setAuditLogs(getAuditLogs());
    const currentGrid = getCommissionSettings();
    setCommSettings(currentGrid);
    setItRateInput(String(currentGrid.it_services.defaultRate));
    setTutRateInput(String(currentGrid.tutoring.defaultRate));
    setElecDefaultInput(String(currentGrid.electrical.defaultRate));
  };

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
      window.removeEventListener('bukata-db-updated', handler);
    };
  }, []);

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

  const totalDeclaredVolume = requests
    .filter((r) => r.status === 'terminee')
    .reduce((acc, r) => acc + (r.declaredAmount || 0), 0);

  const totalUnpaidCommissions = requests
    .filter((r) => r.status === 'terminee' && !r.commissionPaid)
    .reduce((acc, r) => acc + (r.commissionAmount || 0), 0);

  const totalPaidCommissions = requests
    .filter((r) => r.status === 'terminee' && r.commissionPaid)
    .reduce((acc, r) => acc + (r.commissionAmount || 0), 0);

  const overdue48hList = requests.filter((r) => isRequestOverdue48h(r));

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const created = await createPartnerByAdmin({
        adminUser: effectiveAdmin,
        fullName: newPartnerName,
        businessName: newBusinessName,
        phone: newPhone,
        tempPassword: newTempPassword,
        verticalId: newPartnerVerticalId,
        indicativePriceLabel: newPriceLabel,
        basePriceFcfa: parseInt(newBasePrice || '15000', 10),
        zones: newSelectedZones.length > 0 ? newSelectedZones : [NIAMEY_ZONES[0]],
        bio: newBio,
        availabilityNote: newAvailability,
        isExclusive: false,
        customCommissionRate: parseInt(newCommissionRate || '12', 10),
        initialStatus: newInitialStatus,
      });

      setShowCreatePartnerModal(false);
      setNewPartnerName('');
      setNewBusinessName('');
      setNewBio('');
      setBanner({
        type: 'success',
        text: `Partenaire "${created.businessName}" créé sur Firebase sans déconnecter l’admin.`,
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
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
      <div className="max-w-md mx-auto py-16 px-4 text-center space-y-3 bg-white rounded-2xl border border-slate-200 mt-8">
        <h2 className="text-base font-bold text-slate-900">Console d'administration réservée</h2>
        <p className="text-xs text-slate-500">
          Vous devez être connecté avec un compte administrateur validé dans Firestore pour accéder à cette interface.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* En-tête et onglets */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div>
              <p className="text-xs font-semibold text-emerald-700">
                Supervision Pilote Niamey · Base Cloud Firestore
              </p>
              <h1 className="text-2xl font-bold text-slate-900 mt-1">
                Administration MS-Bukata
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Connecté en tant que Super Administrateur ({effectiveAdmin.phone ? formatNigerPhoneDisplay(effectiveAdmin.phone) : (effectiveAdmin.fullName || 'Administrateur')})
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5 self-start cursor-pointer shadow-2xs"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-600" />
                <span>Changer mon mot de passe admin</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCreateFiliereModal(true)}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors flex items-center gap-1.5 self-start cursor-pointer shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un service</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(
              [
                ['dashboard', 'Vue d’ensemble'],
                ['partners', `Partenaires (${partners.length})`],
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
                onClick={() => setActiveTab(tabKey)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === tabKey
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Volume déclaré</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
              {totalDeclaredVolume.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Commissions à encaisser</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-800">
              {totalUnpaidCommissions.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Commissions encaissées</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
              {totalPaidCommissions.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Alertes &gt;48h</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700">
              {overdue48hList.length}
            </p>
          </div>
        </div>
      </section>

      {['partners', 'services', 'settings', 'requests', 'reviews'].some((name) =>
        collectionsStatus.find((c) => c.name === name && !c.exists)
      ) && (
        <div className="p-4 sm:p-5 rounded-2xl border border-emerald-300 bg-emerald-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-slate-900 text-sm">
                Collections Firestore à matérialiser dans {firebaseConfig.firestoreDatabaseId}
              </p>
              <p className="text-slate-700">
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
            <span>{collectionsLoading ? 'Création en cours...' : 'Créer les 5 collections Firestore'}</span>
          </button>
        </div>
      )}

      {banner && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-2.5 text-sm font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Onglet 1 : Dashboard */}
      {activeTab === 'dashboard' && (
        <div className="space-y-8">
          {overdue48hList.length > 0 && (
            <section className="bg-white rounded-2xl border border-amber-300 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-amber-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    Dépassement du délai de déclaration 48h ({overdue48hList.length})
                  </h2>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {overdue48hList.map((req) => {
                  const elapsed = getHoursElapsedSinceStart(req);
                  return (
                    <div
                      key={req.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="text-xs space-y-1">
                        <p className="font-semibold text-slate-900">
                          #{req.id} · {req.partnerBusinessName}
                        </p>
                        <p className="text-slate-600">
                          Client : {req.clientName} ·{' '}
                          <strong className="font-mono tabular-nums text-red-700">
                            {elapsed}h écoulées
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={getAdminToPartnerReminderWhatsAppUrl(
                            req.partnerPhone,
                            req.partnerBusinessName,
                            'overdue_48h',
                            `#${req.id}`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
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
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-slate-900">
                Demandes par verticale
              </h2>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={verticalStatsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="totalDemandes" name="Total" fill="#0f172a" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="terminees" name="Terminées" fill="#059669" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-slate-900">
                Commissions (FCFA)
              </h2>
              <div className="h-64 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={verticalStatsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="commissionsDues" name="Dues" fill="#d97706" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="commissionsReglees" name="Réglées" fill="#059669" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Onglet 2 : Partenaires */}
      {activeTab === 'partners' && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Partenaires professionnels ({partners.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowCreatePartnerModal(true)}
              className="min-h-[42px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Nouveau compte partenaire</span>
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {partners.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                Aucun compte partenaire enregistré dans la base Firestore.
              </p>
            ) : (
              partners.map((p, idx) => {
                const docKey = String(p.uid || idx);
                const statusLabel = (p.status || 'en_validation').toUpperCase();
                return (
                  <div
                    key={docKey}
                    className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 max-w-3xl">
                      <div className="flex items-center flex-wrap gap-2 text-xs">
                        <span className="font-bold text-sm text-slate-900">
                          {p.businessName || '(Fiche sans nom commercial)'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-500">{p.fullName || '—'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-500">+{p.phone || '—'}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${p.status === 'actif' ? 'text-emerald-700' : p.status === 'suspendu' ? 'text-red-700' : 'text-amber-700'}`}>
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{p.bio || 'Aucune biographie renseignée.'}</p>
                    </div>

                    <div className="flex items-center flex-wrap gap-2 shrink-0">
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
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-200 hover:bg-red-50 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Suspendre</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (window.confirm(`Supprimer ce document partenaire (${p.businessName || docKey}) ?`)) {
                            await deletePartnerByAdmin(effectiveAdmin, String(p.uid));
                            loadAdminData();
                          }
                        }}
                        className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 hover:bg-red-50 rounded-lg flex items-center gap-1 cursor-pointer"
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

      {/* Onglet 3 : Commissions */}
      {activeTab === 'commissions' && (
        <div className="space-y-8">
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              Commissions par partenaire
            </h2>
            <div className="divide-y divide-slate-200">
              {partners.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Aucun partenaire enregistré pour le suivi des commissions.
                </p>
              ) : (
                partners.map((p) => (
                  <div
                    key={p.uid}
                    className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <p className="font-bold text-sm text-slate-900">{p.businessName}</p>
                      <p className="text-xs font-mono tabular-nums text-slate-600">
                        Total dû : <strong className="text-amber-800">{p.stats.unpaidCommissionTotal.toLocaleString('fr-FR')} FCFA</strong> · Réglé : {p.stats.paidCommissionTotal.toLocaleString('fr-FR')} FCFA
                      </p>
                    </div>

                    {p.stats.unpaidCommissionTotal > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMarkAllPartnerPaid(p.uid, p.businessName)}
                        className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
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

          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-base font-bold text-slate-900">
              Grille de commission (settings/commissions)
            </h2>
            <form onSubmit={handleSaveCommissionGrid} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-semibold text-slate-800">
                  Services informatiques
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    value={itRateInput}
                    onChange={(e) => setItRateInput(e.target.value)}
                    className="w-20 min-h-[40px] px-3 font-mono font-bold text-sm border border-slate-300 rounded-lg bg-white"
                  />
                  <span className="text-xs font-mono">%</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-semibold text-slate-800">
                  Encadrement scolaire
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    value={tutRateInput}
                    onChange={(e) => setTutRateInput(e.target.value)}
                    className="w-20 min-h-[40px] px-3 font-mono font-bold text-sm border border-slate-300 rounded-lg bg-white"
                  />
                  <span className="text-xs font-mono">%</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block text-xs font-semibold text-slate-800">
                  Dépannage électrique
                </label>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    value={elecDefaultInput}
                    onChange={(e) => setElecDefaultInput(e.target.value)}
                    className="w-20 min-h-[40px] px-3 font-mono font-bold text-sm border border-slate-300 rounded-lg bg-white"
                  />
                  <span className="text-xs font-mono">% (10 à 12%)</span>
                </div>
              </div>

              <div className="md:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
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
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-slate-800" />
            <h2 className="text-lg font-bold text-slate-900">
              Litiges ({disputes.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-200">
            {disputes.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Aucun litige signalé pour le moment.
              </p>
            ) : (
              disputes.map((d) => (
                <div
                  key={d.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      #{d.id} · Demande #{d.requestId} ({d.status})
                    </p>
                    <p className="text-slate-600 mt-1">{d.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResolvingDispute(d);
                      setResolutionStatus('resolu_client');
                      setResolutionNote(d.adminResolutionNote || '');
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer shrink-0"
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
      {activeTab === 'clients' && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Clients inscrits et connectés ({users.filter((u) => u.role === 'client').length})
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Liste de tous les clients ayant créé un compte ou s'étant connectés sur la plateforme.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {users.filter((u) => u.role === 'client').length === 0 ? (
              <p className="py-6 text-xs text-slate-500 text-center">Aucun client enregistré pour le moment.</p>
            ) : (
              users
                .filter((u) => u.role === 'client')
                .map((client) => {
                  const clientReqs = requests.filter((r) => r.clientId === client.uid);
                  return (
                    <div
                      key={client.uid}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setInspectingClient(client)}
                            className="font-bold text-slate-900 text-sm hover:underline text-left cursor-pointer"
                          >
                            {client.fullName}
                          </button>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono tabular-nums text-slate-600">+{client.phone}</span>
                          {client.niameyZone && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="bg-slate-100 px-2 py-0.5 rounded-md text-slate-700">{client.niameyZone}</span>
                            </>
                          )}
                        </div>
                        <p className="text-slate-500">
                          Email : {client.syntheticEmail} {client.recoveryEmail ? `(${client.recoveryEmail})` : ''} · Inscription : {client.createdAt ? new Date(client.createdAt).toLocaleDateString('fr-FR') : 'Session active'}
                        </p>
                      </div>
                      <div className="shrink-0 flex items-center gap-3">
                        <div className="bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-right">
                          <p className="font-bold text-slate-900">{clientReqs.length} demande(s)</p>
                          <p className="text-[10px] text-slate-500">effectuée(s)</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInspectingClient(client)}
                          className="min-h-[38px] px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg cursor-pointer"
                        >
                          Voir profil & avis
                        </button>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </section>
      )}

      {/* Onglet Services & Demandes */}
      {activeTab === 'services' && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Catalogue des prestations ({services.length}) &amp; Demandes ({requests.length})
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Classez vos prestations par catégorie, ajoutez de nouveaux métiers ou consultez les demandes soumises.
              </p>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              {(services.length < DEFAULT_SERVICES.length ||
                serviceCategories.length < DEFAULT_SERVICE_CATEGORIES.length ||
                services.some((s) => !s.categoryId || !s.categoryLabel)) && (
                <button
                  type="button"
                  onClick={handleInitializeCollections}
                  disabled={collectionsLoading}
                  className="min-h-[38px] px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Database className="w-4 h-4" />
                  <span>Synchroniser catégories &amp; {DEFAULT_SERVICES.length} prestations</span>
                </button>
              )}
              <button
                type="button"
                onClick={openCreateCategoryModal}
                className="min-h-[38px] px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <FolderTree className="w-4 h-4" />
                <span>Nouvelle catégorie</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateFiliereModal(true)}
                className="min-h-[38px] px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter un service</span>
              </button>
            </div>
          </div>

          {/* Gestion des catégories Firestore (/serviceCategories) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Catégories de services (/serviceCategories · {orderedCategoriesForAdmin.length})
                </h3>
                <p className="text-[11px] text-slate-500">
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
                      cat.isActive ? 'bg-white border-slate-200' : 'bg-slate-100 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[10px] font-bold text-slate-500">
                          #{cat.order}
                        </span>
                        <span className="font-bold text-slate-900 truncate">{cat.label}</span>
                        {!cat.isActive && (
                          <span className="text-[10px] font-semibold text-amber-700">Masquée</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-1">{cat.description}</p>
                      <p className="text-[10px] font-mono text-emerald-700 font-semibold">
                        {count} prestation{count > 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditCategoryModal(cat)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                        title="Modifier cette catégorie"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {count === 0 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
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
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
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
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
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
                <div key={srv.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-emerald-700 block">
                          {srv.categoryLabel || 'Autres prestations'}
                        </span>
                        <h3 className="font-bold text-slate-900 text-sm mt-0.5">{srv.title}</h3>
                      </div>
                      {services.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteFiliere(srv.id, srv.title)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                          title="Supprimer ce service"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">{srv.description}</p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] text-slate-500 shrink-0">Catégorie :</label>
                      <select
                        value={srv.categoryId || 'autres'}
                        onChange={(e) => handleReclassifyService(srv.id, e.target.value)}
                        aria-label={`Catégorie de ${srv.title}`}
                        className="min-h-[30px] max-w-[190px] px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 rounded-lg text-slate-700"
                      >
                        {categoriesList.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700">{srv.billingModelLabel}</span>
                      <span className="font-mono tabular-nums text-slate-900 font-bold">
                        {srvReqs.length} demande{srvReqs.length > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Toutes les demandes de prestations enregistrées</h3>
            <div className="divide-y divide-slate-200">
              {requests.length === 0 ? (
                <p className="py-6 text-xs text-slate-500 text-center">Aucune demande de prestation enregistrée.</p>
              ) : (
                requests.map((req) => (
                  <div key={req.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900">#{req.id} · {req.verticalId}</span>
                        <span className="text-slate-400">·</span>
                        <span className={`px-2 py-0.5 rounded-full font-semibold ${
                          req.status === 'terminee' ? 'bg-emerald-100 text-emerald-800' :
                          req.status === 'en_cours' ? 'bg-blue-100 text-blue-800' :
                          req.status === 'acceptee' ? 'bg-indigo-100 text-indigo-800' :
                          req.status === 'annulee' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {req.status.toUpperCase()}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">{req.niameyZone}</span>
                      </div>
                      <p className="text-slate-700">
                        <strong>Client :</strong> {req.clientName} (+{req.clientPhone}) → <strong>Partenaire :</strong> {req.partnerBusinessName}
                      </p>
                      <p className="text-slate-500 italic">"{req.description}"</p>
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <p className="font-mono font-bold text-slate-900">
                        {req.declaredAmount ? `${req.declaredAmount.toLocaleString('fr-FR')} FCFA` : 'Non chiffré'}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {new Date(req.createdAt).toLocaleDateString('fr-FR')} {new Date(req.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* Onglet Collections Firebase */}
      {activeTab === 'collections' && (
        <div className="space-y-6">
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Collections Cloud Firestore ({collectionsStatus.filter((c) => c.exists).length}/{collectionsStatus.length || 12} actives)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Base connectée : <span className="font-mono font-semibold text-slate-700">{firebaseConfig.projectId}</span> / <span className="font-mono font-semibold text-emerald-700">{firebaseConfig.firestoreDatabaseId}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={refreshCollectionsInspector}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${collectionsLoading ? 'animate-spin' : ''}`} />
                  <span>Actualiser</span>
                </button>
                <button
                  type="button"
                  onClick={handleInitializeCollections}
                  disabled={collectionsLoading}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              Dans Cloud Firestore, une collection n’apparaît dans la console Firebase qu’après l’enregistrement de son premier document. Les collections de configuration et système (<span className="font-mono text-slate-800">admins, users, settings, serviceCategories, services, zones, notifications, auditLogs</span>) sont créées via le bouton ci-dessus ; les collections métier (<span className="font-mono text-slate-800">partners, requests, reviews, disputes</span>) apparaissent dès le premier enregistrement réel.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {collectionsStatus.map((col) => (
                <div
                  key={col.name}
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    col.exists
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 text-sm">/{col.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                        col.exists
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {col.exists ? `${col.docCount} doc(s)` : 'En attente'}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-800">{col.label}</p>
                  <p className="text-slate-500 leading-relaxed">{col.description}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Journal d’audit administratif (/auditLogs · {auditLogs.length})
            </h3>
            <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="py-6 text-xs text-slate-500 text-center">
                  Aucune entrée dans le journal d’audit pour le moment.
                </p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-mono font-bold text-slate-900">
                        {log.action} · <span className="text-emerald-700">/{log.targetCollection}/{log.targetId}</span>
                      </p>
                      <p className="text-slate-600">{log.details}</p>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono shrink-0">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 border border-slate-200 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">
              Nouveau partenaire (Seconde instance Firebase App)
            </h3>

            <form onSubmit={handleCreatePartner} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Entreprise / Nom commercial *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Élec Service Niamey"
                    value={newBusinessName}
                    onChange={(e) => setNewBusinessName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Responsable *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Ibrahim Moussa"
                    value={newPartnerName}
                    onChange={(e) => setNewPartnerName(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Téléphone (+227) *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="97 88 99 00"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Mot de passe *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Partenaire2026!"
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Prestation / Filière *
                  </label>
                  <select
                    value={newPartnerVerticalId}
                    onChange={(e) => setNewPartnerVerticalId(e.target.value as VerticalId)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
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
                  <label className="block font-semibold text-slate-700 mb-1">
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
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Statut *
                  </label>
                  <select
                    value={newInitialStatus}
                    onChange={(e) => setNewInitialStatus(e.target.value as PartnerStatus)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="actif">Actif</option>
                    <option value="en_validation">En validation</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tarif indicatif *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: 15 000 – 35 000 FCFA / intervention"
                  value={newPriceLabel}
                  onChange={(e) => setNewPriceLabel(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bio / Expérience *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="Ex: 10 ans d'expérience en maintenance et dépannage à Niamey..."
                  value={newBio}
                  onChange={(e) => setNewBio(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreatePartnerModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Créer le partenaire</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Résolution Litige */}
      {resolvingDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-200 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Arbitrage du litige #{resolvingDispute.id}
            </h3>
            <form onSubmit={handleResolveDispute} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Décision *
                </label>
                <select
                  value={resolutionStatus}
                  onChange={(e) => setResolutionStatus(e.target.value as DisputeStatus)}
                  className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="resolu_client">Résolu pour le Client</option>
                  <option value="resolu_partenaire">Résolu pour le Partenaire</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Note d’arbitrage *
                </label>
                <textarea
                  rows={3}
                  required
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  className="w-full p-3 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolvingDispute(null)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 border border-slate-200 shadow-xl max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-semibold text-emerald-700">Dossier Client Complet</p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{inspectingClient.fullName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectingClient(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Informations personnelles */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900">Informations du compte</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <p className="text-slate-500">UID / Identifiant</p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5">{inspectingClient.uid}</p>
                </div>
                <div>
                  <p className="text-slate-500">Téléphone portable</p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5">+{inspectingClient.phone}</p>
                </div>
                <div>
                  <p className="text-slate-500">Email synthétique</p>
                  <p className="font-mono text-slate-900 mt-0.5">{inspectingClient.syntheticEmail}</p>
                </div>
                <div>
                  <p className="text-slate-500">Email de récupération</p>
                  <p className="font-mono text-slate-900 mt-0.5">{inspectingClient.recoveryEmail || 'Non renseigné'}</p>
                </div>
                <div>
                  <p className="text-slate-500">Zone Niamey</p>
                  <p className="font-bold text-slate-900 mt-0.5">{inspectingClient.niameyZone || 'Non spécifiée'}</p>
                </div>
                <div>
                  <p className="text-slate-500">Date d'inscription</p>
                  <p className="font-medium text-slate-900 mt-0.5">{inspectingClient.createdAt ? new Date(inspectingClient.createdAt).toLocaleString('fr-FR') : 'Session active'}</p>
                </div>
                {inspectingClient.gpsLocation && (
                  <div className="sm:col-span-2">
                    <p className="text-slate-500">Position GPS capturée</p>
                    <p className="font-mono font-semibold text-emerald-700 mt-0.5">
                      Lat: {inspectingClient.gpsLocation.lat.toFixed(5)}, Lng: {inspectingClient.gpsLocation.lng.toFixed(5)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Demandes de prestations du client */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900">Demandes de prestations ({requests.filter(r => r.clientId === inspectingClient.uid).length})</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto divide-y divide-slate-100">
                {requests.filter(r => r.clientId === inspectingClient.uid).length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">Aucune demande enregistrée pour ce client.</p>
                ) : (
                  requests.filter(r => r.clientId === inspectingClient.uid).map(req => (
                    <div key={req.id} className="pt-2 text-xs flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">#{req.id} · {req.verticalId} ({req.status})</p>
                        <p className="text-slate-500">Partenaire : {req.partnerBusinessName} · {req.niameyZone}</p>
                      </div>
                      <span className="font-mono font-bold text-slate-900">{req.declaredAmount ? `${req.declaredAmount.toLocaleString('fr-FR')} FCFA` : 'En attente'}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Avis / Ratings laissés par le client */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-900">Avis et notes laissés par le client</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto divide-y divide-slate-100">
                {getReviewsForClient(inspectingClient.uid).length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">Ce client n'a pas encore laissé d'avis sur la plateforme.</p>
                ) : (
                  getReviewsForClient(inspectingClient.uid).map(rev => (
                    <div key={rev.id} className="pt-3 text-xs space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-700">{'★'.repeat(rev.rating)}{'☆'.repeat(5 - rev.rating)} ({rev.rating}/5)</span>
                        <span className="text-[10px] text-slate-400">{new Date(rev.createdAt).toLocaleDateString('fr-FR')}</span>
                      </div>
                      <p className="text-slate-700 italic">"{rev.comment}"</p>
                      <p className="text-[11px] text-slate-500">Service : {rev.verticalId} · ID Demande : #{rev.requestId}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setInspectingClient(null)}
                className="min-h-[40px] px-5 py-2 bg-slate-900 text-white font-semibold rounded-xl text-xs cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale de création de prestation classée par catégorie */}
      {showCreateFiliereModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 border border-slate-200 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-slate-900">
              Ajouter un service / une prestation
            </h3>
            <form onSubmit={handleCreateFiliere} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catégorie de classement *
                </label>
                <select
                  value={newFiliereCategoryId}
                  onChange={(e) => setNewFiliereCategoryId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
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
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nom de la nouvelle catégorie *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Santé, Sécurité & Garde"
                    value={newCustomCategoryLabel}
                    onChange={(e) => setNewCustomCategoryLabel(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nom de la prestation *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Plomberie & Sanitaire"
                    value={newFiliereTitle}
                    onChange={(e) => setNewFiliereTitle(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nom court
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Plomberie"
                    value={newFiliereShortTitle}
                    onChange={(e) => setNewFiliereShortTitle(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Modèle de facturation *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Sur devis ou forfait"
                    value={newFiliereBilling}
                    onChange={(e) => setNewFiliereBilling(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Cycle de règlement *
                  </label>
                  <select
                    value={newFiliereCycle}
                    onChange={(e) => setNewFiliereCycle(e.target.value as SettlementCycle)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="hebdomadaire">Hebdomadaire</option>
                    <option value="mensuel">Mensuel</option>
                    <option value="apres_intervention">Après intervention</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Règle de commission *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: 10 % du montant déclaré"
                  value={newFiliereCommissionRule}
                  onChange={(e) => setNewFiliereCommissionRule(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description détaillée *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: Réparation de fuites, installation de chauffe-eau, débouchage..."
                  value={newFiliereDesc}
                  onChange={(e) => setNewFiliereDesc(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Exemples d'interventions (séparés par des virgules)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Recherche de fuite, Pose de chauffe-eau, Débouchage canalisation"
                  value={newFiliereExamples}
                  onChange={(e) => setNewFiliereExamples(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateFiliereModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-200 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              {editingCategory ? `Modifier "${editingCategory.label}"` : 'Nouvelle catégorie de services'}
            </h3>
            <form onSubmit={handleSaveCategory} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Libellé de la catégorie *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="Ex: Santé, Sécurité & Garde"
                  value={catLabelInput}
                  onChange={(e) => setCatLabelInput(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description courte *
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={300}
                  placeholder="Ex: Gardiennage, premiers secours et accompagnement à domicile."
                  value={catDescriptionInput}
                  onChange={(e) => setCatDescriptionInput(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ordre d’affichage *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    required
                    value={catOrderInput}
                    onChange={(e) => setCatOrderInput(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={catIsActiveInput}
                    onChange={(e) => setCatIsActiveInput(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-slate-900"
                  />
                  <span className="font-semibold text-slate-700">Catégorie active</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="min-h-[40px] px-4 py-2 text-slate-600 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
                >
                  {editingCategory ? 'Enregistrer' : 'Créer la catégorie'}
                </button>
              </div>
            </form>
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
