import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NIAMEY_ZONES, UserProfile } from '../types/models';

export const LoginPage: React.FC = () => {
  const { loginWithPhone, registerClient } = useAuth();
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

        {/* Identifiants Administrateur configurés */}
        {mode === 'login' && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Compte Administrateur :</span>
              </div>
              <p className="text-[11px] text-slate-600">
                N° <span className="font-mono font-medium text-slate-900">91584459</span> • Pass : <span className="font-mono font-medium text-slate-900">100111</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPhone('91584459');
                setPassword('100111');
                setErrorMessage(null);
              }}
              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-lg text-[11px] transition-colors cursor-pointer shrink-0"
            >
              Remplir
            </button>
          </div>
        )}

        {/* Generic Error Notification */}
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
            {errorMessage}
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
              Numéro de téléphone nigérien
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="96 11 22 33 ou +227..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              Identifiant unique sur le réseau +227
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Mot de passe
            </label>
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
      </div>
    </div>
  );
};
