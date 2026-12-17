import React, { useState } from 'react';
import {
  PlayCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  getCommissionSettings,
  validateClosureSecurityRules,
} from '../services/dataService';
import { PartnerProfile, ServiceRequest } from '../types/models';

export const ArchitectureDocsPage: React.FC = () => {
  const [simulationResults, setSimulationResults] = useState<Array<{
    id: string;
    title: string;
    blocked: boolean;
    detail: string;
  }>>([]);

  const runAllSecuritySimulations = () => {
    const settings = getCommissionSettings();
    const samplePartner: PartnerProfile = {
      uid: 'sim-partner-001',
      fullName: 'Partenaire Test',
      businessName: 'Test IT Niamey',
      phone: '22790000002',
      verticalId: 'it_services',
      status: 'actif',
      isExclusive: true,
      indicativePriceLabel: '25 000 FCFA',
      basePriceFcfa: 25000,
      zones: ['Plateau (Commune I)'],
      bio: 'Test',
      availabilityNote: 'Disponible 7j/7',
      warningCount: 0,
      antiBypassAcceptedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    const sampleReq: ServiceRequest = {
      id: 'sim-req-001',
      clientId: 'sim-client-001',
      clientName: 'Client Test',
      clientPhone: '22790000001',
      partnerId: 'sim-partner-001',
      partnerName: 'Partenaire Test',
      partnerBusinessName: 'Test IT Niamey',
      partnerPhone: '22790000002',
      verticalId: 'it_services',
      description: 'Prestation test',
      urgency: 'normale',
      status: 'en_cours',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      startedAt: new Date().toISOString(),
      niameyZone: 'Plateau (Commune I)',
      declaredAmount: null,
      commissionRate: null,
      commissionAmount: null,
      commissionPaid: false,
      hasReview: false,
    };

    const test1 = validateClosureSecurityRules({
      actorUid: sampleReq.partnerId,
      actorRole: 'partner',
      request: { ...sampleReq, status: 'en_cours', verticalId: 'it_services' },
      partner: samplePartner,
      declaredAmount: 25000,
      commissionRate: 2,
      commissionAmount: 500,
      settings,
    });

    const test2 = validateClosureSecurityRules({
      actorUid: sampleReq.partnerId,
      actorRole: 'partner',
      request: { ...sampleReq, status: 'en_cours', verticalId: 'it_services' },
      partner: samplePartner,
      declaredAmount: 25000,
      commissionRate: 12,
      commissionAmount: 500,
      settings,
    });

    const test3 = validateClosureSecurityRules({
      actorUid: 'sim-partner-rogue',
      actorRole: 'partner',
      request: { ...sampleReq, partnerId: 'sim-partner-001', status: 'en_cours' },
      partner: samplePartner,
      declaredAmount: 25000,
      commissionRate: 12,
      commissionAmount: 3000,
      settings,
    });

    setSimulationResults([
      {
        id: '1',
        title: 'Taux falsifié (2% au lieu de 12%)',
        blocked: !test1.allowed,
        detail: test1.reason || 'Autorisé',
      },
      {
        id: '2',
        title: 'Arithmétique falsifiée (500 FCFA au lieu de 3 000 FCFA)',
        blocked: !test2.allowed,
        detail: test2.reason || 'Autorisé',
      },
      {
        id: '3',
        title: 'Usurpation partenaire (Partner B clôture fiche Partner A)',
        blocked: !test3.allowed,
        detail: test3.reason || 'Autorisé',
      },
    ]);
  };

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4">
        <div>
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Architecture Cloud Firestore · Règles de sécurité actives
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            Sécurité &amp; Architecture Firestore
          </h1>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Banc d’essai des règles de sécurité
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Simulez des tentatives d’altération de taux ou d’usurpation.
            </p>
          </div>
          <button
            type="button"
            onClick={runAllSecuritySimulations}
            className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <PlayCircle className="w-4 h-4" />
            <span>Tester les règles</span>
          </button>
        </div>

        {simulationResults.length > 0 && (
          <div className="space-y-2">
            {simulationResults.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 flex items-start justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{r.title}</p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">{r.detail}</p>
                </div>
                <span
                  className={`font-semibold flex items-center gap-1 shrink-0 ${
                    r.blocked
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {r.blocked ? (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Bloqué</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" />
                      <span>Échec</span>
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
