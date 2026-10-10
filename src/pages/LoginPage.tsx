import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Lock,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NIAMEY_ZONES, UserProfile } from '../types/models';

export const LoginPage: React.FC = () => {
  const { loginWithPhone, registerClient, loginAsDemoUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const state = (location.state as {
    from?: string;
    verticalId?: string;
    partnerId?: string;
    draft?: string;
  }) || {};

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('96 11 22 33');
  const [password, setPassword] = useState('bukata2026');
  const [fullName, setFullName] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [niameyZone, setNiameyZone] = useState<string>(NIAMEY_ZONES[0]);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showDemoProfiles, setShowDemoProfiles] = useState(false);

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
        });
        routeByUserRole(user);
      }
    } catch {
      // Architectural requirement: always show generic error message
      setErrorMessage('Identifiants incorrects.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemoLogin = (uid: string) => {
    try {
      const user = loginAsDemoUser(uid);
      routeByUserRole(user);
    } catch {
      setErrorMessage('Identifiants incorrects.');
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
                  Votre quartier à Niamey
                </label>
                <select
                  value={niameyZone}
                  onChange={(e) => setNiameyZone(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-slate-900"
                >
                  {NIAMEY_ZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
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

        {/* Pilote Demonstration Accounts Collapsible (strictly localized on login screen for testing) */}
        <div className="pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowDemoProfiles(!showDemoProfiles)}
            className="w-full flex items-center justify-between text-xs text-slate-500 hover:text-slate-800 font-medium py-1 cursor-pointer"
          >
            <span>Accès rapide de test (Comptes Pilote Niamey)</span>
            {showDemoProfiles ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {showDemoProfiles && (
            <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
              <p className="text-[11px] text-slate-500">
                Cliquez pour vous connecter instantanément sous un profil de test :
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickDemoLogin('client-amini-001')}
                  className="px-3 py-2 text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-800 font-medium cursor-pointer flex justify-between items-center"
                >
                  <div>
                    <div className="font-semibold text-slate-900">Client : Aminatou Mahamadou</div>
                    <div className="text-[10px] text-slate-500 font-mono">96 11 22 33</div>
                  </div>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-semibold">
                    Client
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickDemoLogin('partner-it-001')}
                  className="px-3 py-2 text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-800 font-medium cursor-pointer flex justify-between items-center"
                >
                  <div>
                    <div className="font-semibold text-slate-900">Partenaire IT : Ibrahim Souley</div>
                    <div className="text-[10px] text-slate-500 font-mono">96 88 00 11 (SahelTech)</div>
                  </div>
                  <span className="text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded font-semibold">
                    Partenaire
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickDemoLogin('partner-elec-001')}
                  className="px-3 py-2 text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-800 font-medium cursor-pointer flex justify-between items-center"
                >
                  <div>
                    <div className="font-semibold text-slate-900">Partenaire Élec : Salifou Adamou</div>
                    <div className="text-[10px] text-slate-500 font-mono">96 99 00 99 (Ténéré Élec)</div>
                  </div>
                  <span className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded font-semibold">
                    Partenaire
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickDemoLogin('admin-ms-001')}
                  className="px-3 py-2 text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-slate-800 font-medium cursor-pointer flex justify-between items-center"
                >
                  <div>
                    <div className="font-semibold text-slate-900">Admin : MS (Administrateur)</div>
                    <div className="text-[10px] text-slate-500 font-mono">90 00 00 01</div>
                  </div>
                  <span className="text-[10px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded font-semibold">
                    Admin
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
