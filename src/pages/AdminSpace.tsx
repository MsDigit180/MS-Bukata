import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  MessageCircle,
  Plus,
  Scale,
  Settings,
  ShieldAlert,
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
  getAllPartnersForAdmin,
  getCommissionSettings,
  getDisputesForUser,
  getHoursElapsedSinceStart,
  getRequestsForUser,
  getServices,
  issue48hWarningToPartner,
  isRequestOverdue48h,
  markAllPartnerCommissionsPaidByAdmin,
  markCommissionPaidByAdmin,
  resolveDisputeByAdmin,
  updateCommissionSettings,
  updatePartnerStatusByAdmin,
} from '../services/dataService';
import {
  CommissionSettings,
  Dispute,
  DisputeStatus,
  NIAMEY_ZONES,
  PartnerAggregatedStats,
  PartnerProfile,
  PartnerStatus,
  ServiceRequest,
  VerticalId,
} from '../types/models';
import { getAdminToPartnerReminderWhatsAppUrl } from '../utils/whatsapp';

type AdminTab = 'dashboard' | 'partners' | 'commissions' | 'disputes';

export const AdminSpace: React.FC = () => {
  const { currentUser } = useAuth();
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const effectiveAdmin =
    currentUser?.role === 'admin'
      ? currentUser
      : {
          uid: 'admin-ms-001',
          phone: '22790000000',
          syntheticEmail: '22790000000@bukata.app',
          fullName: 'MS (Administrateur Bukata)',
          role: 'admin' as const,
          createdAt: '',
        };

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [partners, setPartners] = useState<
    Array<PartnerProfile & { stats: PartnerAggregatedStats }>
  >([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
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
  const [newPhone, setNewPhone] = useState('97 88 99 00');
  const [newTempPassword, setNewTempPassword] = useState('Partenaire2026!');
  const [newVertical, setNewVertical] = useState<VerticalId>('it_services');
  const [newPriceLabel, setNewPriceLabel] = useState('15 000 – 35 000 FCFA / intervention');
  const [newBasePrice, setNewBasePrice] = useState('15000');
  const [newBio, setNewBio] = useState('');
  const [newAvailability, setNewAvailability] = useState('Lun–Sam · 08h00 à 19h00');
  const [newSelectedZones, setNewSelectedZones] = useState<string[]>([
    NIAMEY_ZONES[0],
    NIAMEY_ZONES[1],
  ]);
  const [newCustomElecRate, setNewCustomElecRate] = useState('11');
  const [newInitialStatus, setNewInitialStatus] = useState<PartnerStatus>('actif');

  const [resolvingDispute, setResolvingDispute] = useState<Dispute | null>(null);
  const [resolutionStatus, setResolutionStatus] =
    useState<DisputeStatus>('resolu_client');
  const [resolutionNote, setResolutionNote] = useState('');

  const [itRateInput, setItRateInput] = useState('12');
  const [tutRateInput, setTutRateInput] = useState('10');
  const [elecDefaultInput, setElecDefaultInput] = useState('11');

  const services = getServices();

  const loadAdminData = () => {
    setPartners(getAllPartnersForAdmin());
    setRequests(getRequestsForUser(effectiveAdmin, { pageSize: 100 }));
    setDisputes(getDisputesForUser(effectiveAdmin));
    const currentGrid = getCommissionSettings();
    setCommSettings(currentGrid);
    setItRateInput(String(currentGrid.it_services.defaultRate));
    setTutRateInput(String(currentGrid.tutoring.defaultRate));
    setElecDefaultInput(String(currentGrid.electrical.defaultRate));
  };

  useEffect(() => {
    loadAdminData();
    const handler = () => loadAdminData();
    window.addEventListener('bukata-db-updated', handler);
    return () => window.removeEventListener('bukata-db-updated', handler);
  }, []);

  const verticalStatsData = services.map((srv) => {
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
        verticalId: newVertical,
        indicativePriceLabel: newPriceLabel,
        basePriceFcfa: parseInt(newBasePrice || '15000', 10),
        zones: newSelectedZones.length > 0 ? newSelectedZones : [NIAMEY_ZONES[0]],
        bio: newBio,
        availabilityNote: newAvailability,
        isExclusive: newVertical === 'electrical',
        customCommissionRate:
          newVertical === 'electrical'
            ? parseInt(newCustomElecRate || '11', 10)
            : undefined,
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

  const handleSaveCommissionGrid = (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const itVal = parseInt(itRateInput, 10) || 12;
      const tutVal = parseInt(tutRateInput, 10) || 10;
      const elecVal = Math.min(12, Math.max(10, parseInt(elecDefaultInput, 10) || 11));

      updateCommissionSettings(effectiveAdmin, {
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
        text: 'Grille settings/commissions mise à jour.',
      });
      loadAdminData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleResolveDispute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingDispute) return;
    try {
      resolveDisputeByAdmin({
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
            </div>

            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5 self-start cursor-pointer shadow-2xs"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-600" />
              <span>Changer mon mot de passe admin</span>
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(
              [
                ['dashboard', 'Vue d’ensemble'],
                ['partners', `Partenaires (${partners.length})`],
                ['commissions', 'Commissions'],
                ['disputes', `Litiges (${disputes.filter((d) => d.status === 'ouvert').length})`],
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
            {partners.map((p) => (
              <div
                key={p.uid}
                className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-3xl">
                  <div className="flex items-center flex-wrap gap-2 text-xs">
                    <span className="font-bold text-sm text-slate-900">
                      {p.businessName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">{p.fullName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-500">+{p.phone}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${p.status === 'actif' ? 'text-emerald-700' : p.status === 'suspendu' ? 'text-red-700' : 'text-amber-700'}`}>
                      {p.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{p.bio}</p>
                </div>

                <div className="flex items-center flex-wrap gap-2 shrink-0">
                  {p.status !== 'actif' && (
                    <button
                      type="button"
                      onClick={() => handlePartnerStatusChange(p.uid, 'actif')}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Activer</span>
                    </button>
                  )}
                  {p.status !== 'suspendu' && (
                    <button
                      type="button"
                      onClick={() => handlePartnerStatusChange(p.uid, 'suspendu')}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-200 hover:bg-red-50 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Suspendre</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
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
              {partners.map((p) => (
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
              ))}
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
            {disputes.map((d) => (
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
            ))}
          </div>
        </section>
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
                    value={newTempPassword}
                    onChange={(e) => setNewTempPassword(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Verticale *
                  </label>
                  <select
                    value={newVertical}
                    onChange={(e) => setNewVertical(e.target.value as VerticalId)}
                    className="w-full min-h-[40px] px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="it_services">Services informatiques (12%)</option>
                    <option value="tutoring">Encadrement scolaire (10%)</option>
                    <option value="electrical">Dépannage électrique (10-12%)</option>
                  </select>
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

      {/* Modale de changement de mot de passe administrateur */}
      <ChangePasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
};
