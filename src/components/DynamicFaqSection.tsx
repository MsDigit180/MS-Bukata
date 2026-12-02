import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Loader2,
  RefreshCw,
  Send,
} from 'lucide-react';

interface FaqItem {
  question: string;
  answer: string;
  topic: string;
  relatedQuestions: string[];
}

interface DynamicFaqSectionProps {
  categoriesCount: number;
  servicesCount: number;
  activePartnersCount: number;
}

const PRESET_QUESTIONS: Array<{ label: string; category: 'fonctionnement' | 'validation' }> = [
  {
    label: 'Comment fonctionne MS-Bukata du choix du service à l’intervention ?',
    category: 'fonctionnement',
  },
  {
    label: 'Quelles sont les étapes de validation des partenaires sur la plateforme ?',
    category: 'validation',
  },
  {
    label: 'Comment s’effectue le règlement et y a-t-il des frais pour le client ?',
    category: 'fonctionnement',
  },
  {
    label: 'Quelles règles garantissent la fiabilité et le suivi des partenaires actifs ?',
    category: 'validation',
  },
  {
    label: 'À quoi sert la clause de fidélité de 6 mois et comment ouvrir un litige ?',
    category: 'fonctionnement',
  },
];

const TOPIC_LABELS: Record<string, string> = {
  fonctionnement: 'Fonctionnement MS-Bukata',
  validation_partenaires: 'Validation des partenaires',
  paiement_commissions: 'Paiement & commissions',
  securite_garanties: 'Garanties & médiation',
};

export const DynamicFaqSection: React.FC<DynamicFaqSectionProps> = ({
  categoriesCount,
  servicesCount,
  activePartnersCount,
}) => {
  const [questionInput, setQuestionInput] = useState('');
  const [activeTopicFilter, setActiveTopicFilter] = useState<'all' | 'fonctionnement' | 'validation'>('all');
  const [loadingQuestion, setLoadingQuestion] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [faqHistory, setFaqHistory] = useState<FaqItem[]>([]);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);

  const filteredPresets = PRESET_QUESTIONS.filter(
    (q) => activeTopicFilter === 'all' || q.category === activeTopicFilter
  );

  const askFaq = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || loadingQuestion) return;

    // Si déjà obtenue dans la session, rouvrir directement sans requête redondante
    const existingIdx = faqHistory.findIndex(
      (item) => item.question.toLowerCase() === trimmed.toLowerCase()
    );
    if (existingIdx >= 0) {
      setExpandedIndex(existingIdx);
      setErrorBanner(null);
      return;
    }

    setLoadingQuestion(trimmed);
    setErrorBanner(null);
    setLastFailedQuestion(null);

    try {
      const response = await fetch('/api/faq/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          context: {
            categoriesCount,
            servicesCount,
            activePartnersCount,
          },
        }),
      });

      const data = (await response.json()) as Partial<FaqItem> & { error?: string };

      if (!response.ok || !data.answer) {
        throw new Error(
          data.error || 'Impossible d’obtenir une réponse pour le moment.'
        );
      }

      const nextItem: FaqItem = {
        question: data.question || trimmed,
        answer: data.answer,
        topic: data.topic || 'fonctionnement',
        relatedQuestions: Array.isArray(data.relatedQuestions)
          ? data.relatedQuestions
          : [],
      };

      setFaqHistory((prev) => [nextItem, ...prev]);
      setExpandedIndex(0);
      setQuestionInput('');
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Erreur de connexion lors de la génération de la réponse.'
      );
      setLastFailedQuestion(trimmed);
    } finally {
      setLoadingQuestion(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askFaq(questionInput);
  };

  return (
    <section id="faq" className="max-w-5xl mx-auto px-4 scroll-mt-20 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span>Foire aux questions dynamique</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Questions fréquentes sur MS-Bukata
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Sélectionnez une question ou posez la vôtre pour obtenir une réponse instantanée sur le fonctionnement de la plateforme et la validation des partenaires à Niamey.
            </p>
          </div>

          {/* Onglets thématiques interactifs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start md:self-auto shrink-0">
            {(
              [
                ['all', 'Tout'],
                ['fonctionnement', 'Fonctionnement'],
                ['validation', 'Validation partenaires'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTopicFilter(key)}
                className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTopicFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Formulaire de question libre */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            maxLength={600}
            placeholder="Posez votre question (ex. : Combien de temps prend la validation d’un partenaire ?)"
            aria-label="Poser une question sur MS-Bukata"
            className="flex-1 min-h-[44px] px-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900"
          />
          <button
            type="submit"
            disabled={!questionInput.trim() || Boolean(loadingQuestion)}
            className="min-h-[44px] px-5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loadingQuestion ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Réponse en cours...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Obtenir une réponse</span>
              </>
            )}
          </button>
        </form>

        {/* Questions suggérées cliquables */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-slate-500">
            Questions fréquentes suggérées
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filteredPresets.map((preset) => {
              const isAskingThis = loadingQuestion === preset.label;
              const alreadyAnswered = faqHistory.some(
                (item) => item.question.toLowerCase() === preset.label.toLowerCase()
              );
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={Boolean(loadingQuestion)}
                  onClick={() => askFaq(preset.label)}
                  className={`text-left px-4 py-3 rounded-xl border text-xs transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60 ${
                    alreadyAnswered
                      ? 'bg-emerald-50/50 border-emerald-200 text-slate-900 font-medium'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400 hover:bg-white'
                  }`}
                >
                  <span className="leading-snug">{preset.label}</span>
                  {isAskingThis && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* État de chargement */}
        {loadingQuestion && (
          <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 animate-pulse">
            <p className="text-xs font-semibold text-slate-800">
              Recherche de réponse pour : « {loadingQuestion} »
            </p>
            <div className="h-3 bg-slate-200 rounded w-11/12" />
            <div className="h-3 bg-slate-200 rounded w-4/5" />
          </div>
        )}

        {/* État d'erreur */}
        {errorBanner && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-red-900">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
            {lastFailedQuestion && (
              <button
                type="button"
                onClick={() => askFaq(lastFailedQuestion)}
                className="min-h-[36px] px-3.5 py-1.5 bg-red-700 hover:bg-red-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
            )}
          </div>
        )}

        {/* Réponses générées (accordéon dynamique) */}
        {faqHistory.length > 0 && (
          <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
            {faqHistory.map((item, idx) => {
              const isOpen = expandedIndex === idx;
              const topicText = TOPIC_LABELS[item.topic] || 'Information MS-Bukata';
              return (
                <div key={`${item.question}-${idx}`} className="py-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => setExpandedIndex(isOpen ? null : idx)}
                    className="w-full text-left flex items-start justify-between gap-4 cursor-pointer"
                  >
                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-emerald-700 block">
                        {topicText}
                      </span>
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                        {item.question}
                      </h3>
                    </div>
                    <span className="p-1 text-slate-500 shrink-0 mt-1">
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="space-y-3 pl-0 sm:pr-8">
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {item.answer}
                      </p>

                      {item.relatedQuestions.length > 0 && (
                        <div className="pt-2 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] text-slate-500 font-medium">
                            Aller plus loin :
                          </span>
                          {item.relatedQuestions.map((followUp) => (
                            <button
                              key={followUp}
                              type="button"
                              disabled={Boolean(loadingQuestion)}
                              onClick={() => askFaq(followUp)}
                              className="text-xs text-emerald-800 hover:text-emerald-950 font-medium underline underline-offset-2 cursor-pointer disabled:opacity-50 text-left"
                            >
                              {followUp}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
