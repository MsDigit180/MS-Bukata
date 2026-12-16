import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Percent,
  RefreshCw,
} from 'lucide-react';
import { auth } from '../services/firebaseClient';

type ActionViewState = 'verifying' | 'ready' | 'expired' | 'unsupported' | 'network_error';

export const AuthActionPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const mode = (searchParams.get('mode') || '').trim();
  const oobCode = (searchParams.get('oobCode') || '').trim();

  const [viewState, setViewState] = useState<ActionViewState>('verifying');
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [unsupportedReason, setUnsupportedReason] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const verifyResetLink = useCallback(async () => {
    setErrorMessage(null);

    if (mode !== 'resetPassword') {
      setUnsupportedReason(
        mode
          ? `L’action demandée (« ${mode} ») n’est pas prise en charge sur cette page. Seule la réinitialisation de mot de passe est autorisée ici.`
          : 'Lien incomplet ou invalide. Seule la réinitialisation de mot de passe est prise en charge sur cette page.'
      );
      setViewState('unsupported');
      return;
    }

    if (!oobCode) {
      setViewState('expired');
      return;
    }

    setViewState('verifying');
    try {
      const email = await verifyPasswordResetCode(auth, oobCode);
      setVerifiedEmail(email || null);
      setViewState('ready');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/network-request-failed') {
        setErrorMessage(
          'Erreur réseau : impossible de vérifier le lien pour le moment. Vérifiez votre connexion Internet et réessayez.'
        );
        setViewState('network_error');
        return;
      }
      setViewState('expired');
    }
  }, [mode, oobCode]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!active) return;
      await verifyResetLink();
    };
    run();
    return () => {
      active = false;
    };
  }, [verifyResetLink]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanPassword = newPassword.trim();
    if (cleanPassword.length < 6) {
      setErrorMessage('Le mot de passe doit comporter au moins 6 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!oobCode) {
      setViewState('expired');
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, cleanPassword);
      navigate('/connexion', {
        replace: true,
        state: {
          passwordResetSuccess:
            'Votre mot de passe a été réinitialisé avec succès. Vous pouvez maintenant vous connecter.',
          resetEmail: verifiedEmail || undefined,
        },
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (
        code === 'auth/expired-action-code' ||
        code === 'auth/invalid-action-code' ||
        code === 'auth/user-disabled' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMessage(null);
        setViewState('expired');
      } else if (code === 'auth/weak-password') {
        setErrorMessage(
          'Le mot de passe est trop faible. Il doit comporter au moins 6 caractères.'
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMessage(
          'Erreur réseau : impossible de joindre le serveur. Vérifiez votre connexion Internet et réessayez.'
        );
      } else {
        setErrorMessage(
          'Impossible de réinitialiser le mot de passe pour le moment. Veuillez réessayer.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white sm:bg-[#F2F6FA] flex flex-col overflow-x-hidden">
      {/* Header bleu unifié MS-Bukata */}
      <header className="sticky top-0 z-30 bg-[#0C74C9] text-white shrink-0 shadow-sm">
        {/* Mobile & Tablette (< 1024px) */}
        <div className="lg:hidden max-w-7xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between">
          <Link
            to="/connexion"
            aria-label="Retour à la connexion"
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-full hover:bg-white/15 text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <span className="font-display text-base font-bold tracking-tight text-white">
            Nouveau mot de passe
          </span>
          <div className="w-10" aria-hidden="true" />
        </div>

        {/* Ordinateur (>= 1024px) */}
        <div className="hidden lg:flex max-w-7xl mx-auto px-6 xl:px-8 h-[72px] items-center justify-between gap-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-white text-[#0C74C9] flex items-center justify-center font-display font-bold text-sm shadow-xs">
              MS
            </div>
            <div>
              <div className="font-display text-base font-bold leading-tight">MS-Bukata</div>
              <div className="text-[11px] text-white/80 leading-tight">Services à Niamey</div>
            </div>
          </Link>

          <nav aria-label="Navigation" className="flex items-center gap-2 shrink-0">
            <Link
              to="/accueil"
              className="min-h-[40px] px-3.5 rounded-xl text-sm font-medium text-white/90 hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Home className="w-4 h-4" />
              <span>Accueil</span>
            </Link>
            <Link
              to="/offres"
              className="min-h-[40px] px-3.5 rounded-xl text-sm font-medium text-white/90 hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Percent className="w-4 h-4" />
              <span>Offres</span>
            </Link>
          </nav>
        </div>
      </header>

      {/* Contenu principal centré */}
      <main className="flex-1 flex flex-col items-center justify-start sm:justify-center px-4 sm:px-6 py-6 sm:py-10">
        <div className="w-full max-w-md space-y-4">
          <div className="hidden sm:block">
            <Link
              to="/connexion"
              className="text-xs font-semibold text-[#64748B] hover:text-[#0C74C9] inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour à la connexion</span>
            </Link>
          </div>

          <div className="bg-white sm:rounded-3xl sm:border sm:border-slate-100 sm:shadow-[0_10px_35px_rgba(15,23,42,0.06)] p-2 sm:p-7 space-y-5">
            {/* En-tête de carte */}
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#EBF4FF] text-[#0C74C9] flex items-center justify-center mx-auto font-display font-bold text-base shadow-2xs relative">
                <KeyRound className="w-5 h-5" />
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#FF9800] ring-2 ring-white" />
              </div>
              <h1 className="font-display text-xl font-bold text-[#1E293B]">
                Réinitialiser le mot de passe
              </h1>
              <p className="text-xs sm:text-[13px] text-[#64748B]">
                Définissez un nouveau mot de passe sécurisé pour votre compte MS-Bukata
              </p>
            </div>

            {viewState === 'verifying' && (
              <div className="py-8 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-7 h-7 text-[#0C74C9] animate-spin" />
                <p className="text-xs font-medium text-[#64748B]">
                  Vérification du lien de sécurité en cours...
                </p>
              </div>
            )}

            {viewState === 'unsupported' && (
              <div className="space-y-4">
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1.5">
                  <div className="flex items-start gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>Action non valide</span>
                  </div>
                  <p className="pl-6 leading-relaxed">{unsupportedReason}</p>
                </div>

                <Link
                  to="/connexion"
                  className="w-full min-h-[44px] px-4 py-2.5 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs sm:text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Aller à la page de connexion</span>
                </Link>
              </div>
            )}

            {viewState === 'expired' && (
              <div className="space-y-4">
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1.5">
                  <div className="flex items-start gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>Ce lien a expiré ou a déjà été utilisé</span>
                  </div>
                  <p className="pl-6 leading-relaxed text-rose-700">
                    Pour protéger votre compte, chaque lien de réinitialisation est à usage unique
                    et valable pour une durée limitée. Vous pouvez effectuer une nouvelle demande.
                  </p>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      navigate('/connexion', {
                        state: { openForgotPassword: true },
                      })
                    }
                    className="w-full min-h-[44px] px-4 py-2.5 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Refaire une demande</span>
                  </button>
                  <Link
                    to="/connexion"
                    className="w-full min-h-[40px] px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#1E293B] flex items-center justify-center"
                  >
                    Retour à la connexion
                  </Link>
                </div>
              </div>
            )}

            {viewState === 'network_error' && (
              <div className="space-y-4">
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 space-y-1.5">
                  <div className="flex items-start gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>Problème de connexion</span>
                  </div>
                  <p className="pl-6 leading-relaxed">{errorMessage}</p>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={verifyResetLink}
                    className="w-full min-h-[44px] px-4 py-2.5 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Réessayer</span>
                  </button>
                  <Link
                    to="/connexion"
                    className="w-full min-h-[40px] px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#1E293B] flex items-center justify-center"
                  >
                    Retour à la connexion
                  </Link>
                </div>
              </div>
            )}

            {viewState === 'ready' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                {verifiedEmail && (
                  <div className="p-3 bg-[#EBF4FF] border border-[#0C74C9]/20 rounded-2xl text-xs text-[#1E293B] flex items-center gap-2.5">
                    <Mail className="w-4 h-4 text-[#0C74C9] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#64748B]">Compte concerné</p>
                      <p className="font-mono font-semibold text-[#0C74C9] truncate">
                        {verifiedEmail}
                      </p>
                    </div>
                  </div>
                )}

                {errorMessage && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                    Nouveau mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoFocus
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 caractères"
                      className="w-full min-h-[42px] pl-10 pr-10 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={
                        showNewPassword
                          ? 'Masquer le nouveau mot de passe'
                          : 'Afficher le nouveau mot de passe'
                      }
                      className="absolute right-3 top-2.5 p-0.5 text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <p className="text-[10px] text-[#64748B] mt-1">
                    Au moins 6 caractères requis
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                    Confirmer le mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Répétez le mot de passe"
                      className="w-full min-h-[42px] pl-10 pr-10 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? 'Masquer la confirmation du mot de passe'
                          : 'Afficher la confirmation du mot de passe'
                      }
                      className="absolute right-3 top-2.5 p-0.5 text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#0C74C9] hover:bg-[#0072CE] active:scale-[0.99] text-white text-sm font-bold rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {submitting
                    ? 'Enregistrement en cours...'
                    : 'Enregistrer le nouveau mot de passe'}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
