import React, { useEffect, useState } from 'react';
import { Phone, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isRealNigerPhone } from '../services/firebaseClient';

const DISMISS_STORAGE_PREFIX = 'msbukata_phone_prompt_dismissed_';

export const ClientPhonePromptModal: React.FC = () => {
  const { currentUser, firebaseUser, isAuthReady, updateClientPhone } = useAuth();
  const [phoneInput, setPhoneInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const needsPhone =
    isAuthReady &&
    Boolean(firebaseUser) &&
    Boolean(currentUser) &&
    currentUser?.role === 'client' &&
    !isRealNigerPhone(currentUser.phone, currentUser.role, currentUser.syntheticEmail);

  useEffect(() => {
    if (!currentUser?.uid) {
      setDismissed(false);
      return;
    }
    try {
      const wasDismissed =
        sessionStorage.getItem(`${DISMISS_STORAGE_PREFIX}${currentUser.uid}`) === '1';
      setDismissed(wasDismissed);
    } catch {
      setDismissed(false);
    }
  }, [currentUser?.uid]);

  if (!needsPhone || dismissed || !currentUser) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(`${DISMISS_STORAGE_PREFIX}${currentUser.uid}`, '1');
    } catch {
      // ignore storage failure
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updateClientPhone(phoneInput);
      setPhoneInput('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer votre numéro de téléphone.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-phone-prompt-title"
      className="fixed inset-0 z-[90] bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EBF4FF] text-[#0C74C9] flex items-center justify-center shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#0C74C9]">
                Finaliser votre profil client
              </p>
              <h2
                id="client-phone-prompt-title"
                className="font-display text-base font-bold text-[#1E293B] dark:text-slate-100"
              >
                Ajoutez votre numéro de téléphone (+227)
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Fermer"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">
          Vous êtes connecté avec <strong>{currentUser.fullName}</strong>. Indiquez votre numéro
          nigérien (+227) afin que nos prestataires et l’équipe MS-Bukata puissent vous joindre
          pour vos demandes.
        </p>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-200 mb-1">
              Numéro de téléphone nigérien (+227) *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
              <input
                type="tel"
                required
                autoFocus
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="Ex: 96 11 22 33"
                className="w-full min-h-[44px] pl-10 pr-3 py-2 text-sm text-[#1E293B] dark:text-slate-100 bg-[#F2F6FA] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-[#0C74C9]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Visible uniquement par les prestataires assignés et l’administrateur.</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleDismiss}
              disabled={saving}
              className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Plus tard
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer mon numéro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
