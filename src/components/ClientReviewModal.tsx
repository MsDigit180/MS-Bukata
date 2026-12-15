import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Star, X } from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useAuth } from '../context/AuthContext';
import { getServices, submitClientReview } from '../services/dataService';

const DISMISSED_EVAL_PROMPTS_KEY = 'msbukata_dismissed_eval_notifs';

const RATING_LABELS: Record<number, string> = {
  1: 'Très déçu',
  2: 'Passable',
  3: 'Correct',
  4: 'Très bien',
  5: 'Excellent service',
};

function loadDismissedIds(): string[] {
  try {
    const raw = sessionStorage.getItem(DISMISSED_EVAL_PROMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const ClientReviewModal: React.FC = () => {
  const { currentUser, isAuthReady } = useAuth();
  const {
    notifications,
    clientRequests,
    reviewTargetRequest,
    reviewSourceNotifId,
    openReviewModalForRequest,
    closeReviewModal,
    markLocalNotifRead,
    showToast,
  } = useAppStore();

  const [dismissedIds, setDismissedIds] = useState<string[]>(() => loadDismissedIds());
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (reviewTargetRequest) {
      setRating(5);
      setComment('');
      setError(null);
    }
  }, [reviewTargetRequest?.id]);

  const dismissPrompt = (notifId: string) => {
    setDismissedIds((prev) => {
      if (prev.includes(notifId)) return prev;
      const next = [...prev, notifId];
      try {
        sessionStorage.setItem(DISMISSED_EVAL_PROMPTS_KEY, JSON.stringify(next));
      } catch {
        // Ignorer
      }
      return next;
    });
  };

  const pendingEvalAlert = useMemo(() => {
    if (!isAuthReady || !currentUser || currentUser.role !== 'client' || reviewTargetRequest) {
      return null;
    }
    for (const notif of notifications) {
      if (notif.read || !notif.requestId || dismissedIds.includes(notif.id)) continue;
      const req = clientRequests.find((r) => r.id === notif.requestId);
      if (req && req.status === 'terminee' && !req.hasReview) {
        return { notif, req };
      }
    }
    return null;
  }, [isAuthReady, currentUser, reviewTargetRequest, notifications, clientRequests, dismissedIds]);

  const resolveServiceTitle = (verticalId: string) => {
    const list = getServices();
    return (
      list.find((s) => s.id === verticalId)?.shortTitle ||
      list.find((s) => s.id === verticalId)?.title ||
      verticalId
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !reviewTargetRequest) return;
    setError(null);

    if (!comment.trim()) {
      setError('Veuillez écrire un court commentaire sur la prestation.');
      return;
    }

    setSubmitting(true);
    try {
      await submitClientReview({
        client: currentUser,
        requestId: reviewTargetRequest.id,
        rating,
        comment,
      });
      if (reviewSourceNotifId) {
        markLocalNotifRead(reviewSourceNotifId);
      }
      showToast(`Merci ! Votre note (${rating}/5) a été publiée.`);
      closeReviewModal();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer votre évaluation pour le moment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Carte de notification flottante invitant le client à évaluer l'intervention terminée */}
      {pendingEvalAlert && (
        <div
          role="region"
          aria-label="Notification d'évaluation de service"
          className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-[400px] z-40 rounded-2xl bg-white dark:bg-slate-900 border border-[#0C74C9]/25 shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#FF9800]/15 text-[#FF9800] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#0C74C9]">
                  Intervention terminée
                </p>
                <h4 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100 truncate">
                  Évaluez {pendingEvalAlert.req.partnerBusinessName}
                </h4>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismissPrompt(pendingEvalAlert.notif.id)}
              aria-label="Fermer la notification"
              className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">
            Votre prestation <strong className="text-[#1E293B] dark:text-slate-100">#{pendingEvalAlert.req.id}</strong> (
            {resolveServiceTitle(pendingEvalAlert.req.verticalId)})
            {pendingEvalAlert.req.declaredAmount !== null
              ? ` · ${pendingEvalAlert.req.declaredAmount.toLocaleString('fr-FR')} FCFA`
              : ''}{' '}
            est terminée. Donnez votre note pour aider la communauté !
          </p>

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() =>
                openReviewModalForRequest(pendingEvalAlert.req.id, pendingEvalAlert.notif.id)
              }
              className="flex-1 min-h-[40px] px-3.5 rounded-xl bg-[#FF9800] hover:bg-[#F59E0B] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Star className="w-3.5 h-3.5 fill-white" />
              <span>Évaluer le service</span>
            </button>
            <button
              type="button"
              onClick={() => dismissPrompt(pendingEvalAlert.notif.id)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#F2F6FA] hover:bg-slate-200/70 text-[#64748B] text-xs font-semibold cursor-pointer transition-colors"
            >
              Plus tard
            </button>
          </div>
        </div>
      )}

      {/* Modale d'évaluation accessible depuis toute notification ou alerte client */}
      {reviewTargetRequest && currentUser?.role === 'client' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="global-review-title"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#0C74C9]">
                  Évaluation · #{reviewTargetRequest.id}
                </p>
                <h3
                  id="global-review-title"
                  className="font-display text-base font-bold text-[#1E293B] dark:text-slate-100 mt-0.5"
                >
                  Évaluer {reviewTargetRequest.partnerBusinessName}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                  {resolveServiceTitle(reviewTargetRequest.verticalId)}
                  {reviewTargetRequest.declaredAmount !== null
                    ? ` · ${reviewTargetRequest.declaredAmount.toLocaleString('fr-FR')} FCFA`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReviewModal}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full bg-[#F2F6FA] dark:bg-slate-800 text-[#64748B] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-[#1E293B] dark:text-slate-200">
                    Votre note (1 à 5 étoiles)
                  </label>
                  <span className="text-xs font-semibold text-[#FF9800]">
                    {RATING_LABELS[rating] || `${rating}/5`}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className={`min-h-[46px] rounded-xl border font-mono text-sm font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        rating >= star
                          ? 'bg-amber-50 border-[#FF9800] text-[#FF9800]'
                          : 'bg-[#F2F6FA] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                    >
                      <span>{star}</span>
                      <Star
                        className={`w-3.5 h-3.5 ${
                          rating >= star ? 'fill-[#FF9800] text-[#FF9800]' : ''
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="client-review-comment"
                  className="block text-xs font-bold text-[#1E293B] dark:text-slate-200 mb-1"
                >
                  Votre avis sur le service *
                </label>
                <textarea
                  id="client-review-comment"
                  rows={3}
                  required
                  maxLength={600}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Ponctualité, qualité du travail, accueil, respect du tarif..."
                  className="w-full p-3 text-sm bg-[#F2F6FA] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-[#1E293B] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0C74C9]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeReviewModal}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#64748B] bg-[#F2F6FA] hover:bg-slate-200/70 rounded-xl cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[42px] px-4 py-2 text-xs font-bold text-white bg-[#0C74C9] hover:bg-[#0072CE] disabled:opacity-60 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Publication...' : 'Publier mon évaluation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
