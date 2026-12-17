import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageCircle, PhoneCall, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRequestsForUser } from '../services/dataService';
import { canClientContactPartner, getClientToPartnerWhatsAppUrl } from '../utils/whatsapp';

export const OfflinePage: React.FC = () => {
  const { currentUser } = useAuth();
  const cachedRequests = currentUser
    ? getRequestsForUser(currentUser, { pageSize: 10 })
    : [];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <WifiOff className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Mode Hors-Ligne (Niamey)
            </h1>
            <p className="text-xs text-slate-500">
              Vos demandes récentes restent consultables grâce au cache PWA.
            </p>
          </div>
        </div>

        <Link
          to="/client"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:underline pt-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour</span>
        </Link>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Demandes en cache ({cachedRequests.length})
        </h2>
        <div className="divide-y divide-slate-200">
          {cachedRequests.map((req) => (
            <div
              key={req.id}
              className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900">
                  #{req.id} · {req.partnerBusinessName}
                </p>
                <p className="text-slate-600">{req.description}</p>
              </div>
              {canClientContactPartner(req) && (
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`tel:+${req.partnerPhone}`}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-slate-800 font-semibold flex items-center gap-1"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Appeler</span>
                  </a>
                  <a
                    href={getClientToPartnerWhatsAppUrl(req)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
