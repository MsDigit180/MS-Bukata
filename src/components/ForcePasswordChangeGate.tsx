import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useAuth } from '../context/AuthContext';
import { formatNigerPhoneDisplay, isRealNigerPhone } from '../services/firebaseClient';
import { UserRole } from '../types/models';

function getDashboardPathForRole(role: UserRole): string {
  if (role === 'partner') return '/partenaire';
  if (role === 'admin') return '/admin';
  return '/client';
}

export const ForcePasswordChangeGate: React.FC = () => {
  const {
    currentUser,
    pendingTempReset,
    isAuthReady,
    completeForcedPasswordChange,
    completePendingTempPasswordReset,
    cancelPendingTempReset,
    loginWithGoogle,
    logout,
  } = useAuth();
  const { showToast } = useAppStore();
  const navigate = useNavigate();

  const [tempPassword, setTempPassword] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);
  const [needsOldAuthPassword, setNeedsOldAuthPassword] = useState(false);
  const [oldAuthPassword, setOldAuthPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isActiveForcedUser = Boolean(
    isAuthReady && currentUser && currentUser.mustChangePassword === true
  );
  const isActivePendingReset = Boolean(pendingTempReset);
  const isLocked = isActiveForcedUser || isActivePendingReset;

  const targetUid = currentUser?.uid || pendingTempReset?.record.uid || '';
  const targetName =
    currentUser?.fullName || pendingTempReset?.record.fullName || 'Utilisateur MS-Bukata';
  const targetPhone = currentUser?.phone || pendingTempReset?.record.phone || '';
  const targetRecoveryEmail =
    currentUser?.recoveryEmail || pendingTempReset?.record.recoveryEmail || '';
  const targetSyntheticEmail =
    currentUser?.syntheticEmail || pendingTempReset?.record.syntheticEmail || '';
  const targetRole: UserRole =
    currentUser?.role || pendingTempReset?.record.role || 'client';

  useEffect(() => {
    setTempPassword('');
    setNeedsReauth(false);
    setNeedsOldAuthPassword(false);
    setOldAuthPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
  }, [targetUid, currentUser?.mustChangePassword, isActivePendingReset]);

  if (!isLocked) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.trim().length < 6) {
      setError('Votre nouveau mot de passe doit comporter au moins 6 caractères.');
      return;
    }

    if (newPassword.trim() !== confirmPassword.trim()) {
      setError('Les deux nouveaux mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      let updatedUser;
      if (isActiveForcedUser) {
        updatedUser = await completeForcedPasswordChange(
          newPassword.trim(),
          needsReauth ? tempPassword.trim() : undefined
        );
      } else {
        updatedUser = await completePendingTempPasswordReset({
          newPassword: newPassword.trim(),
          oldPassword: needsOldAuthPassword ? oldAuthPassword.trim() : undefined,
        });
      }

      setTempPassword('');
      setOldAuthPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNeedsReauth(false);
      setNeedsOldAuthPassword(false);
      showToast('Nouveau mot de passe enregistré ! Bienvenue sur MS-Bukata.');
      navigate(getDashboardPathForRole(updatedUser.role), { replace: true });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'REQUIRES_REAUTH') {
        setNeedsReauth(true);
      } else if (
        code === 'SPARK_NEEDS_OLD_PASSWORD' ||
        code === 'SPARK_REAUTH_OR_EMAIL_LINK'
      ) {
        setNeedsOldAuthPassword(true);
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour votre mot de passe.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleContinue = async () => {
    setError(null);
    setLoading(true);
    try {
      const profile = await loginWithGoogle();
      if (profile && profile.mustChangePassword !== true) {
        navigate(getDashboardPathForRole(profile.role), { replace: true });
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de finaliser la connexion Google.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleExit = () => {
    if (isActivePendingReset) {
      cancelPendingTempReset();
    }
    logout();
    navigate('/connexion', { replace: true });
  };

  const displayIdentifier = isRealNigerPhone(
    targetPhone,
    targetRole,
    targetSyntheticEmail
  )
    ? formatNigerPhoneDisplay(targetPhone)
    : targetRecoveryEmail || targetSyntheticEmail;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pwd-title"
      className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="w-10 h-10 rounded-2xl bg-[#0C74C9] text-white flex items-center justify-center shrink-0 shadow-xs">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#0C74C9]">
              Sécurité MS-Bukata
            </p>
            <h2
              id="force-pwd-title"
              className="font-display text-base font-bold text-[#1E293B] dark:text-slate-100"
            >
              Créer votre nouveau mot de passe personnel
            </h2>
          </div>
        </div>

        <div className="rounded-2xl bg-[#EBF4FF] dark:bg-sky-950/40 border border-[#0C74C9]/20 dark:border-sky-800/60 p-3.5 text-xs text-[#1E293B] dark:text-slate-200 space-y-1.5">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-[#0C74C9] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Vous venez de vous connecter avec un <strong>mot de passe temporaire</strong>. Pour
              accéder à votre espace ({targetRole === 'partner' ? 'Partenaire' : targetRole === 'admin' ? 'Administrateur' : 'Client'}), veuillez définir votre nouveau mot de passe personnel.
            </p>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400 pl-6">
            Compte :{' '}
            <span className="font-semibold text-[#1E293B] dark:text-slate-200">
              {targetName}
            </span>{' '}
            (<span className="font-mono">{displayIdentifier}</span>)
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 font-medium leading-relaxed">
              {error}
            </div>
          )}

          {needsReauth && (
            <div>
              <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-300 mb-1">
                Mot de passe temporaire actuel *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={tempPassword}
                  onChange={(e) => setTempPassword(e.target.value)}
                  placeholder="Saisissez le mot de passe temporaire reçu"
                  className="w-full pl-9 pr-10 py-2.5 text-xs bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] focus:ring-1 focus:ring-[#0C74C9]"
                />
              </div>
            </div>
          )}

          {needsOldAuthPassword && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-300">
                Ancien mot de passe du compte (pour validation Auth)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={oldAuthPassword}
                  onChange={(e) => setOldAuthPassword(e.target.value)}
                  placeholder="Saisissez votre ancien mot de passe si connu"
                  className="w-full pl-9 pr-10 py-2.5 text-xs bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] focus:ring-1 focus:ring-[#0C74C9]"
                />
              </div>
              <button
                type="button"
                onClick={handleGoogleContinue}
                disabled={loading}
                className="w-full min-h-[38px] px-3 py-2 bg-[#F2F6FA] hover:bg-[#E5F0FA] dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[#1E293B] dark:text-slate-100 text-xs font-semibold rounded-xl cursor-pointer transition-colors disabled:opacity-50"
              >
                Ou valider via Google Sign-In
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-300 mb-1">
              Nouveau mot de passe personnel *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={6}
                autoFocus
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Au moins 6 caractères"
                className="w-full pl-9 pr-10 py-2.5 text-xs bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] focus:ring-1 focus:ring-[#0C74C9]"
              />
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                aria-label={showPasswords ? 'Masquer' : 'Afficher'}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-300 mb-1">
              Confirmer le nouveau mot de passe *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Répétez votre nouveau mot de passe"
                className="w-full pl-9 pr-3 py-2.5 text-xs bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] focus:ring-1 focus:ring-[#0C74C9]"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleExit}
              disabled={loading}
              className="min-h-[40px] px-3 py-2 text-xs font-semibold text-[#64748B] hover:text-rose-600 dark:text-slate-400 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Se déconnecter</span>
            </button>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[42px] px-5 py-2.5 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-xs disabled:opacity-50"
            >
              {loading ? 'Enregistrement...' : 'Valider et accéder à mon espace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
