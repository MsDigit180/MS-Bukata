import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatNigerPhoneDisplay, isRealNigerPhone } from '../services/firebaseClient';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { currentUser, firebaseUser, changePassword, requestVerifiedLoginEmail } = useAuth();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [showEmailWarningConfirm, setShowEmailWarningConfirm] = useState(false);
  const [needsEmailReauth, setNeedsEmailReauth] = useState(false);
  const [emailReauthPassword, setEmailReauthPassword] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [emailVerificationStatus, setEmailVerificationStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const verifiedLoginEmail =
    firebaseUser?.emailVerified &&
    firebaseUser.email &&
    !firebaseUser.email.toLowerCase().endsWith('@bukata.app')
      ? firebaseUser.email
      : currentUser?.syntheticEmail && !currentUser.syntheticEmail.toLowerCase().endsWith('@bukata.app')
      ? currentUser.syntheticEmail
      : null;

  useEffect(() => {
    if (isOpen && currentUser) {
      setEmailInput(
        verifiedLoginEmail ||
          (currentUser.recoveryEmail && !currentUser.recoveryEmail.endsWith('@bukata.app')
            ? currentUser.recoveryEmail
            : '')
      );
      setShowEmailWarningConfirm(false);
      setNeedsEmailReauth(false);
      setEmailReauthPassword('');
      setEmailVerificationStatus(null);
    }
  }, [isOpen, currentUser, verifiedLoginEmail]);

  if (!isOpen || !currentUser) return null;

  const handleRequestEmailVerification = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setEmailVerificationStatus(null);
    const clean = emailInput.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || clean.length > 120) {
      setEmailVerificationStatus({
        type: 'error',
        text: 'Veuillez saisir une adresse e-mail valide (ex: nom@gmail.com).',
      });
      return;
    }
    if (clean.endsWith('@bukata.app')) {
      setEmailVerificationStatus({
        type: 'error',
        text: 'Saisissez une adresse e-mail personnelle réelle (pas @bukata.app).',
      });
      return;
    }
    setShowEmailWarningConfirm(true);
  };

  const handleConfirmSendVerification = async () => {
    setEmailVerificationStatus(null);
    setSendingVerification(true);
    try {
      await requestVerifiedLoginEmail(
        emailInput,
        needsEmailReauth ? emailReauthPassword : oldPassword || undefined
      );
      setShowEmailWarningConfirm(false);
      setNeedsEmailReauth(false);
      setEmailReauthPassword('');
      setEmailVerificationStatus({
        type: 'success',
        text: `Lien de vérification envoyé à ${emailInput.trim().toLowerCase()}. Ouvrez votre boîte mail et cliquez sur le lien pour activer la connexion et la récupération par e-mail.`,
      });
    } catch (err) {
      const errCode = (err as { code?: string })?.code;
      if (errCode === 'REQUIRES_REAUTH') {
        setNeedsEmailReauth(true);
        setEmailVerificationStatus({
          type: 'error',
          text: 'Pour sécuriser votre compte, confirmez votre mot de passe actuel ci-dessous puis validez à nouveau.',
        });
      } else {
        setEmailVerificationStatus({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Impossible d’envoyer le lien de vérification e-mail.',
        });
      }
    } finally {
      setSendingVerification(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.trim().length < 6) {
      setError('Le nouveau mot de passe doit comporter au moins 6 caractères.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Les deux nouveaux mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      await changePassword(oldPassword, newPassword);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        onClose();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la modification.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setError(null);
    setSuccess(false);
    setEmailVerificationStatus(null);
    setShowEmailWarningConfirm(false);
    setNeedsEmailReauth(false);
    setEmailReauthPassword('');
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    onClose();
  };

  const phoneDisplay = isRealNigerPhone(
    currentUser.phone,
    currentUser.role,
    currentUser.syntheticEmail
  )
    ? formatNigerPhoneDisplay(currentUser.phone)
    : verifiedLoginEmail || currentUser.uid;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0C74C9] text-white flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#1E293B] dark:text-slate-100">
                Sécurité &amp; mot de passe
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400 font-mono">
                {phoneDisplay} ({currentUser.role})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Bloc facultatif : Vérifier un e-mail réel */}
        <div className="rounded-xl bg-[#F2F6FA] dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#1E293B] dark:text-slate-200 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-[#0C74C9]" />
              <span>E-mail de connexion &amp; récupération (facultatif)</span>
            </label>
            {verifiedLoginEmail && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                Vérifié
              </span>
            )}
          </div>

          {verifiedLoginEmail ? (
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed">
              E-mail vérifié actif :{' '}
              <span className="font-mono font-semibold text-[#1E293B] dark:text-slate-200">
                {verifiedLoginEmail}
              </span>
              . Utilisez cette adresse (ou Google) pour vous connecter et réinitialiser votre mot de
              passe en autonomie.
            </p>
          ) : (
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed">
              Facultatif : vérifiez une vraie adresse e-mail pour recevoir un lien de
              réinitialisation automatique en cas d’oubli. Sans e-mail vérifié, vous continuez à
              vous connecter avec votre numéro de téléphone.
            </p>
          )}

          <div className="flex items-center gap-2">
            <input
              type="email"
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value);
                setShowEmailWarningConfirm(false);
              }}
              placeholder="exemple@gmail.com"
              className="flex-1 min-h-[38px] px-3 py-1.5 text-xs bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#0C74C9]"
            />
            <button
              type="button"
              disabled={sendingVerification || !emailInput.trim()}
              onClick={() => handleRequestEmailVerification()}
              className="min-h-[38px] px-3 py-1.5 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Vérifier
            </button>
          </div>

          {showEmailWarningConfirm && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-3 space-y-2.5 text-[11px] text-amber-950 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Attention :</strong> après avoir cliqué sur le lien de vérification reçu
                  sur <span className="font-mono font-semibold">{emailInput.trim().toLowerCase()}</span>
                  , vous devrez vous connecter avec <strong>votre adresse e-mail</strong> et non plus
                  avec votre numéro de téléphone.
                </p>
              </div>

              {needsEmailReauth && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Mot de passe actuel (confirmation de sécurité)
                  </label>
                  <input
                    type="password"
                    value={emailReauthPassword}
                    onChange={(e) => setEmailReauthPassword(e.target.value)}
                    placeholder="Saisissez votre mot de passe actuel"
                    className="w-full min-h-[36px] px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 text-[#1E293B] dark:text-slate-100 border border-amber-300 dark:border-amber-700 rounded-lg focus:outline-none focus:border-[#0C74C9]"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEmailWarningConfirm(false);
                    setNeedsEmailReauth(false);
                    setEmailReauthPassword('');
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={sendingVerification || (needsEmailReauth && !emailReauthPassword.trim())}
                  onClick={handleConfirmSendVerification}
                  className="min-h-[32px] px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {sendingVerification ? 'Envoi du lien...' : 'Confirmer et envoyer le lien'}
                </button>
              </div>
            </div>
          )}

          {emailVerificationStatus && (
            <p
              className={`text-[11px] font-medium leading-relaxed ${
                emailVerificationStatus.type === 'success'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {emailVerificationStatus.text}
            </p>
          )}
        </div>

        {success ? (
          <div className="py-6 text-center space-y-2">
            <div className="w-12 h-12 bg-[#EBF4FF] dark:bg-sky-950 text-[#0C74C9] dark:text-sky-400 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h4 className="font-display text-sm font-bold text-[#1E293B] dark:text-slate-100">
              Mot de passe mis à jour avec succès !
            </h4>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Votre nouveau mot de passe est immédiatement actif pour vos prochaines connexions.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-700 dark:text-rose-300 font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-300 mb-1">
                Ancien mot de passe actuel
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2.5 text-xs bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] focus:ring-1 focus:ring-[#0C74C9]"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords(!showPasswords)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-300 mb-1">
                Nouveau mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Au moins 6 caractères"
                  className="w-full pl-9 pr-3 py-2.5 text-xs bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] focus:ring-1 focus:ring-[#0C74C9]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] dark:text-slate-300 mb-1">
                Confirmer le nouveau mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Répétez le nouveau mot de passe"
                  className="w-full pl-9 pr-3 py-2.5 text-xs bg-[#F2F6FA] dark:bg-slate-950 text-[#1E293B] dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white focus:border-[#0C74C9] focus:ring-1 focus:ring-[#0C74C9]"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[40px] px-4 py-2 bg-[#F2F6FA] dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#1E293B] dark:text-slate-200 text-xs font-semibold rounded-xl cursor-pointer transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={loading}
                className="min-h-[40px] px-4 py-2 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-xs disabled:opacity-50"
              >
                {loading ? 'Modification...' : 'Enregistrer'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
