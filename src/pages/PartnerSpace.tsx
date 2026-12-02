import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  FileCheck2,
  KeyRound,
  MessageCircle,
  Play,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  calculateCommissionFcfa,
  completeRequestWithDeclaredAmount,
  getCommissionSettings,
  getHoursElapsedSinceStart,
  getPartnerById,
  getRequestsForUser,
  getServices,
  isRequestOverdue48h,
  subscribeRequestsForUser,
  updateRequestStatusByPartner,
} from '../services/dataService';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import {
  PartnerAggregatedStats,
  PartnerProfile,
  RequestStatus,
  ServiceRequest,
} from '../types/models';
import {
  getPartnerToAdminSettlementWhatsAppUrl,
  getPartnerToClientWhatsAppUrl,
} from '../utils/whatsapp';

const STATUS_LABELS: Record<RequestStatus, string> = {
  en_attente: 'Nouvelle demande (En attente)',
  acceptee: 'Acceptée (À démarrer)',
  refusee: 'Refusée',
  en_cours: 'En cours (À clôturer sous 48h)',
  terminee: 'Terminée & Déclarée',
  annulee: 'Annulée par le client',
};

export const PartnerSpace: React.FC = () => {
  const { currentUser } = useAuth();
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const effectivePartnerUid =
    currentUser?.role === 'partner' ? currentUser.uid : '';

  const [partnerData, setPartnerData] = useState<
    (PartnerProfile & { stats: PartnerAggregatedStats }) | null
  >(null);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<RequestStatus | 'all'>('all');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [closingReq, setClosingReq] = useState<ServiceRequest | null>(null);
  const [declaredAmountInput, setDeclaredAmountInput] = useState<string>('25000');
  const [simulateTamperedSubmission, setSimulateTamperedSubmission] = useState(false);

  const loadPartnerWorkspace = () => {
    if (!effectivePartnerUid) {
      setPartnerData(null);
      setRequests([]);
      return;
    }
    const profile = getPartnerById(effectivePartnerUid);
    setPartnerData(profile);
    if (profile) {
      setRequests(
        getRequestsForUser(
          {
            uid: profile.uid,
            phone: profile.phone,
            syntheticEmail: `${profile.phone}@bukata.app`,
            fullName: profile.fullName,
            role: 'partner',
            createdAt: profile.createdAt,
          },
          { statusFilter }
        )
      );
    }
  };

  useEffect(() => {
    loadPartnerWorkspace();

    // Abonnement temps réel aux demandes assignées au partenaire
    let unsub: (() => void) | undefined;
    if (currentUser?.role === 'partner') {
      unsub = subscribeRequestsForUser(currentUser, (reqs) => {
        if (statusFilter === 'all') {
          setRequests(reqs);
        } else {
          setRequests(reqs.filter((r) => r.status === statusFilter));
        }
      });
    }

    const handler = () => loadPartnerWorkspace();
    window.addEventListener('bukata-db-updated', handler);
    return () => {
      if (unsub) unsub();
      window.removeEventListener('bukata-db-updated', handler);
    };
  }, [effectivePartnerUid, statusFilter, currentUser]);

  if (!partnerData) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center space-y-3 bg-white rounded-2xl border border-slate-200 mt-8">
        <h2 className="text-base font-bold text-slate-900">Espace Partenaire</h2>
        <p className="text-xs text-slate-500">
          Aucun profil partenaire actif associé à votre compte. Les profils partenaires sont activés par l'administrateur dans Firestore.
        </p>
      </div>
    );
  }

  const commissionSettings = getCommissionSettings();
  const currentService = getServices().find((s) => s.id === partnerData.verticalId);

  const applicableRate =
    partnerData.verticalId === 'it_services'
      ? commissionSettings.it_services.defaultRate
      : partnerData.verticalId === 'tutoring'
      ? commissionSettings.tutoring.defaultRate
      : partnerData.verticalId === 'electrical'
      ? partnerData.customCommissionRate ?? commissionSettings.electrical.defaultRate
      : partnerData.customCommissionRate ?? 10;

  const settlementCycleLabel =
    currentService?.settlementCycleLabel ||
    (partnerData.verticalId === 'it_services'
      ? 'Règlement hebdomadaire'
      : partnerData.verticalId === 'tutoring'
      ? 'Règlement mensuel'
      : 'Règlement après chaque intervention');

  const parsedAmount = Math.max(0, parseInt(declaredAmountInput || '0', 10) || 0);
  const computedCommission = calculateCommissionFcfa(parsedAmount, applicableRate);
  const netForPartner = Math.max(0, parsedAmount - computedCommission);

  const overdueRequests = requests.filter((r) => isRequestOverdue48h(r));

  const handleStatusTransition = async (
    req: ServiceRequest,
    nextStatus: 'acceptee' | 'refusee' | 'en_cours'
  ) => {
    setFeedback(null);
    try {
      await updateRequestStatusByPartner(
        {
          uid: partnerData.uid,
          phone: partnerData.phone,
          syntheticEmail: `${partnerData.phone}@bukata.app`,
          fullName: partnerData.fullName,
          role: 'partner',
          createdAt: partnerData.createdAt,
        },
        req.id,
        nextStatus
      );
      setFeedback({
        type: 'success',
        text: `Statut mis à jour sur #${req.id}.`,
      });
      loadPartnerWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur',
      });
    }
  };

  const handleClosureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingReq) return;
    setFeedback(null);

    try {
      await completeRequestWithDeclaredAmount({
        partnerUser: {
          uid: partnerData.uid,
          phone: partnerData.phone,
          syntheticEmail: `${partnerData.phone}@bukata.app`,
          fullName: partnerData.fullName,
          role: 'partner',
          createdAt: partnerData.createdAt,
        },
        requestId: closingReq.id,
        declaredAmountFcfa: parsedAmount,
        overrideRateForTest: simulateTamperedSubmission ? 2 : undefined,
        overrideCommissionForTest: simulateTamperedSubmission ? 100 : undefined,
      });

      setClosingReq(null);
      setSimulateTamperedSubmission(false);
      setFeedback({
        type: 'success',
        text: `Prestation #${closingReq.id} clôturée. Commission : ${computedCommission.toLocaleString('fr-FR')} FCFA (${applicableRate}%).`,
      });
      loadPartnerWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Rejet par les règles de sécurité',
      });
    }
  };

  return (
    <div className="space-y-8">
      {/* Profil partenaire & Sécurité */}
      <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="text-xs text-slate-600 space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 text-sm">{partnerData.businessName}</span>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {partnerData.status.toUpperCase()}
            </span>
          </div>
          <div className="text-slate-500">
            Représentant : <strong className="text-slate-700">{partnerData.fullName}</strong> · Téléphone : {partnerData.phone}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPasswordModal(true)}
          className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5 self-start md:self-auto cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 text-slate-600" />
          <span>Modifier mon mot de passe</span>
        </button>
      </div>

      {/* Alerte 48h */}
      {overdueRequests.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">
                Déclaration sous 48h requise ({overdueRequests.length} demande en attente de clôture)
              </p>
              <p className="mt-0.5">
                La demande #{overdueRequests[0].id} dépasse le délai de 48h. Clôturez-la rapidement.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setClosingReq(overdueRequests[0]);
              setDeclaredAmountInput('18000');
            }}
            className="min-h-[40px] px-3.5 py-2 bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Clôturer #{overdueRequests[0].id}
          </button>
        </div>
      )}

      {/* Alerte Nouvelle Demande en attente (Temps réel) */}
      {requests.filter((r) => r.status === 'en_attente').length > 0 && (
        <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-emerald-500 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-pulse">
          <div className="flex items-start gap-3 text-xs text-emerald-950">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-emerald-950">
                🚨 Nouvelle demande de service reçue ! ({requests.filter((r) => r.status === 'en_attente').length} en attente)
              </p>
              <p className="mt-1 text-emerald-900">
                La demande #{requests.filter((r) => r.status === 'en_attente')[0].id} de <strong>{requests.filter((r) => r.status === 'en_attente')[0].clientName}</strong> ({requests.filter((r) => r.status === 'en_attente')[0].niameyZone}) vient d'arriver. Répondez-lui rapidement.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleStatusTransition(requests.filter((r) => r.status === 'en_attente')[0], 'acceptee')}
            className="min-h-[40px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg shadow-xs whitespace-nowrap cursor-pointer"
          >
            Accepter #{requests.filter((r) => r.status === 'en_attente')[0].id}
          </button>
        </div>
      )}

      {/* KPI Partenaire */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-200">
          <div className="space-y-1.5">
            <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500">
              <span className="font-semibold text-emerald-700">
                Espace Partenaire
              </span>
              <span aria-hidden="true">·</span>
              <span>{settlementCycleLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Taux grille : {applicableRate} %
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              {partnerData.businessName}
            </h1>
          </div>

          {partnerData.stats.unpaidCommissionTotal > 0 && (
            <a
              href={getPartnerToAdminSettlementWhatsAppUrl(
                partnerData.businessName,
                partnerData.stats.unpaidCommissionTotal
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                Confirmer règlement ({partnerData.stats.unpaidCommissionTotal.toLocaleString('fr-FR')} FCFA)
              </span>
            </a>
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Commissions dues (Non réglées)</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-800">
              {partnerData.stats.unpaidCommissionTotal.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Commissions réglées</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
              {partnerData.stats.paidCommissionTotal.toLocaleString('fr-FR')} FCFA
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Prestations terminées</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
              {partnerData.stats.completedCount}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <p className="text-xs text-slate-500">Note moyenne</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
              {partnerData.stats.averageRating !== null
                ? `★ ${partnerData.stats.averageRating} / 5`
                : '—'}
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-2.5 text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Demandes assignées */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Demandes assignées
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                ['all', 'Toutes'],
                ['en_attente', 'À traiter'],
                ['en_cours', 'En cours'],
                ['terminee', 'Clôturées'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === val
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {requests.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Aucune demande dans ce filtre.
            </p>
          ) : (
            requests.map((req) => {
              const overdue = isRequestOverdue48h(req);
              const hoursElapsed = getHoursElapsedSinceStart(req);

              return (
                <div
                  key={req.id}
                  className="py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex items-center flex-wrap gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        #{req.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800">
                        {STATUS_LABELS[req.status]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Client : {req.clientName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{req.niameyZone}</span>
                      {(req.status === 'en_cours' || req.status === 'acceptee') && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              overdue ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5 inline mr-1" />
                            {hoursElapsed}h {overdue ? '(> 48H)' : '(< 48h)'}
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-sm text-slate-800 leading-relaxed">
                      {req.description}
                    </p>

                    {req.status === 'terminee' && req.declaredAmount !== null && (
                      <div className="pt-1 flex items-center flex-wrap gap-2 text-xs font-mono tabular-nums text-slate-600">
                        <span>
                          Montant déclaré :{' '}
                          <strong className="text-slate-900">
                            {req.declaredAmount.toLocaleString('fr-FR')} FCFA
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Commission :{' '}
                          <strong className="text-slate-900">
                            {req.commissionAmount?.toLocaleString('fr-FR')} FCFA
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={req.commissionPaid ? 'text-emerald-700 font-semibold' : 'text-amber-800 font-semibold'}>
                          {req.commissionPaid ? '✓ Réglé' : 'À régler'}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    <a
                      href={getPartnerToClientWhatsAppUrl(req)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    {req.status === 'en_attente' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStatusTransition(req, 'acceptee')}
                          className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>Accepter</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusTransition(req, 'refusee')}
                          className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-slate-200 hover:bg-red-50 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                          <span>Refuser</span>
                        </button>
                      </>
                    )}

                    {req.status === 'acceptee' && (
                      <button
                        type="button"
                        onClick={() => handleStatusTransition(req, 'en_cours')}
                        className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-slate-900 bg-amber-100 hover:bg-amber-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Démarrer</span>
                      </button>
                    )}

                    {(req.status === 'en_cours' || req.status === 'acceptee') && (
                      <button
                        type="button"
                        onClick={() => {
                          setClosingReq(req);
                          setDeclaredAmountInput(String(partnerData.basePriceFcfa || 25000));
                          setSimulateTamperedSubmission(false);
                        }}
                        className="min-h-[40px] px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Clôturer</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Modal Clôture */}
      {closingReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 border border-slate-200 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Clôturer la prestation #{closingReq.id}
            </h3>

            <form onSubmit={handleClosureSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Montant réel perçu auprès du client (FCFA) *
                </label>
                <input
                  type="number"
                  min={500}
                  step={100}
                  required
                  value={declaredAmountInput}
                  onChange={(e) => setDeclaredAmountInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono tabular-nums font-bold border border-slate-300 rounded-lg"
                />
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Calcul vérifié par firestore.rules :</span>
                </div>
                <div className="flex justify-between font-mono tabular-nums text-slate-600">
                  <span>Montant déclaré :</span>
                  <span className="font-semibold text-slate-900">
                    {parsedAmount.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <div className="flex justify-between font-mono tabular-nums text-slate-600">
                  <span>Taux snapshot ({applicableRate}%) :</span>
                  <span className="font-bold text-amber-800">
                    {computedCommission.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <div className="flex justify-between font-mono tabular-nums text-slate-600">
                  <span>Net conservé par le partenaire :</span>
                  <span className="font-bold text-emerald-700">
                    {netForPartner.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50/60 border border-red-200 text-xs text-red-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateTamperedSubmission}
                  onChange={(e) => setSimulateTamperedSubmission(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong>Test de règles de sécurité :</strong> Tenter de forcer un taux de 2% ou commission 100 FCFA pour tester le rejet Firestore.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClosingReq(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Valider la clôture
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modale de changement de mot de passe */}
      <ChangePasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
    </div>
  );
};
