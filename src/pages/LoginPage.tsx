import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserProfile } from '../types/models';

export const LoginPage: React.FC = () => {
  const { loginWithPhone, registerClient, loginWithGoogle, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const state = (location.state as {
    from?: string;
    verticalId?: string;
    partnerId?: string;
    draft?: string;
  }) || {};

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [niameyZone, setNiameyZone] = useState<string>('Plateau (Commune I)');
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [domainCopied, setDomainCopied] = useState(false);

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetInput, setResetInput] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [generatedTempPass, setGeneratedTempPass] = useState<string>('');

  const routeByUserRole = (user: UserProfile) => {
    if (user.role === 'client') {
      const destination = state.from || '/client';
      navigate(destination, {
        replace: true,
        state: {
          targetVertical: state.verticalId,
          targetPartnerId: state.partnerId,
          draft: state.draft,
        },
      });
    } else if (user.role === 'partner') {
      navigate('/partenaire', { replace: true });
    } else if (user.role === 'admin') {
      navigate('/admin', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      setGpsError("La géolocalisation n'est pas supportée par votre navigateur.");
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setGpsError("Impossible de récupérer la position GPS. Vérifiez vos permissions.");
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setUnauthorizedDomain(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const user = await loginWithPhone(phone, password);
        routeByUserRole(user);
      } else {
        const user = await registerClient({
          phone,
          password,
          fullName,
          recoveryEmail,
          niameyZone,
          gpsLocation: gpsLocation || undefined,
        });
        routeByUserRole(user);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : mode === 'login'
          ? 'Identifiants incorrects.'
          : 'Erreur lors de la création de votre compte.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setUnauthorizedDomain(null);
    setLoading(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        routeByUserRole(user);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la connexion Google.';
      if (msg.startsWith('AUTH_UNAUTHORIZED_DOMAIN:')) {
        const host = msg.replace('AUTH_UNAUTHORIZED_DOMAIN:', '').trim() || window.location.hostname;
        setUnauthorizedDomain(host);
        setErrorMessage(
          `Le domaine "${host}" n'est pas encore autorisé pour Google Sign-In dans Firebase Console.`
        );
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setDomainCopied(true);
      window.setTimeout(() => setDomainCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-[80vh] flex flex-col justify-center max-w-md mx-auto px-4 py-8">
      <div className="mb-4">
        <Link
          to="/"
          className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1.5 font-medium transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Retour à l'accueil
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center mx-auto mb-2 font-display font-bold">
            MS
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            {mode === 'login' ? 'Connexion à MS-Bukata' : 'Créer un compte client'}
          </h1>
          <p className="text-xs text-slate-500">
            {mode === 'login'
              ? 'Accédez à votre espace avec votre numéro nigérien'
              : 'Rejoignez la plateforme pour commander des services vérifiés'}
          </p>
        </div>

        {/* Intention message banner if visitor was trying to order */}
        {state.verticalId && (
          <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Connectez-vous pour finaliser votre demande de prestation. Vous serez
              automatiquement redirigé vers le formulaire prérempli.
            </span>
          </div>
        )}

        {/* Tabs: Login / Register */}
        <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMessage(null);
              setUnauthorizedDomain(null);
            }}
            className={`flex-1 py-2 rounded-lg transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Se connecter
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMessage(null);
              setUnauthorizedDomain(null);
            }}
            className={`flex-1 py-2 rounded-lg transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Créer un compte
          </button>
        </div>

        {/* Generic Error Notification */}
        {errorMessage && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-2.5">
            <div className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
            {unauthorizedDomain && (
              <div className="bg-white/90 border border-rose-200 rounded-lg p-2.5 space-y-2 text-[11px] text-slate-700 leading-relaxed">
                <p className="font-semibold text-slate-900">
                  Comment autoriser ce domaine en 30 secondes :
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Ouvrez la console Firebase (projet <span className="font-mono font-semibold">swift-chord-3smzh</span>) → <strong>Authentication</strong> → <strong>Settings</strong> → <strong>Authorized domains</strong>.
                  </li>
                  <li>
                    Cliquez sur <strong>Add domain</strong> et collez le nom de domaine ci-dessous :
                  </li>
                </ol>
                <div className="flex items-center justify-between gap-2 bg-slate-100 px-2.5 py-1.5 rounded-md">
                  <code className="font-mono font-bold text-slate-900 truncate">
                    {unauthorizedDomain}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyDomain}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                  >
                    {domainCopied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nom et prénom
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex: Aminatou Mahamadou"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Votre quartier à Niamey (saisie libre)
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    value={niameyZone}
                    onChange={(e) => setNiameyZone(e.target.value)}
                    placeholder="Ex: Plateau, Yantala, Kouara Kano..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Position GPS (Optionnel)
                  </label>
                  <button
                    type="button"
                    onClick={handleGetLocation}
                    disabled={gpsLoading}
                    className="text-[11px] font-medium text-emerald-700 hover:text-emerald-800 underline cursor-pointer disabled:opacity-50"
                  >
                    {gpsLoading ? 'Localisation...' : '📍 Détecter ma position GPS'}
                  </button>
                </div>
                {gpsLocation ? (
                  <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-center justify-between">
                    <span>Lat: {gpsLocation.lat.toFixed(5)}, Lng: {gpsLocation.lng.toFixed(5)}</span>
                    <span className="font-semibold text-emerald-700">✓ GPS capturé</span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Cliquez sur détecter pour enregistrer vos coordonnées GPS précises.
                  </p>
                )}
                {gpsError && (
                  <p className="text-[11px] text-rose-600 mt-1">{gpsError}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email de récupération (optionnel)
                </label>
                <input
                  type="email"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="contact@exemple.com"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {mode === 'login' ? 'Téléphone (+227) ou E-mail' : 'Numéro de téléphone nigérien'}
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={
                  mode === 'login' ? '96 11 22 33 ou MsLawali85@gmail.com' : '96 11 22 33 ou +227...'
                }
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              {mode === 'login'
                ? 'Numéro nigérien +227 ou adresse e-mail du compte'
                : 'Identifiant unique sur le réseau +227'}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Mot de passe
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(true);
                    setResetInput(phone);
                    setResetSuccess(false);
                    setResetError(null);
                  }}
                  className="text-[11px] font-medium text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs disabled:opacity-50"
          >
            {loading ? 'Traitement en cours...' : mode === 'login' ? 'Connexion' : 'Créer mon compte client'}
          </button>
        </form>

        <div className="relative my-2">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200"></div>
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-slate-400 font-medium">Ou</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full min-h-[44px] px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-2xs disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Continuer avec Google</span>
        </button>
      </div>

      {/* Modal Mot de passe oublié */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-200 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Réinitialisation de mot de passe</h3>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="text-slate-400 hover:text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Fermer
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Entrez votre email ou numéro de téléphone. Un e-mail sera envoyé contenant un <strong>mot de passe temporaire</strong> que vous changerez dès la connexion.
            </p>

            {resetSuccess ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 text-xs text-emerald-900">
                <p className="font-bold">✓ E-mail de réinitialisation envoyé avec succès !</p>
                <p>Votre mot de passe temporaire aléatoire et sécurisé est : <strong className="font-mono bg-emerald-100 px-1.5 py-0.5 rounded text-emerald-950 font-bold">{generatedTempPass}</strong></p>
                <p className="text-[11px] text-emerald-700">Utilisez ce mot de passe temporaire pour vous connecter, puis modifiez-le dans votre espace.</p>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setResetError(null);
                  setResetLoading(true);
                  try {
                    const temp = await resetPassword(resetInput);
                    setGeneratedTempPass(temp);
                    setResetSuccess(true);
                  } catch (err) {
                    setResetError(err instanceof Error ? err.message : 'Erreur lors de la réinitialisation.');
                  } finally {
                    setResetLoading(false);
                  }
                }}
                className="space-y-4"
              >
                {resetError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
                    {resetError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Téléphone ou Email
                  </label>
                  <input
                    type="text"
                    required
                    value={resetInput}
                    onChange={(e) => setResetInput(e.target.value)}
                    placeholder="96 11 22 33 ou contact@..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowResetModal(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {resetLoading ? 'Envoi...' : 'Envoyer le lien'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
