import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  ExternalLink,
  FileText,
  Home,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Percent,
  Phone,
  ShieldCheck,
  Tag,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  fetchServicesCatalogFromFirestore,
  getServices,
  subscribeServices,
} from '../services/dataService';
import {
  formatNigerPhoneDisplay,
  isRealNigerPhone,
  normalizeNigerPhone,
} from '../services/firebaseClient';
import { NIAMEY_ZONES, ServiceVertical, UserProfile, VerticalId } from '../types/models';

export const LoginPage: React.FC = () => {
  const {
    currentUser,
    isAuthReady,
    loginWithPhone,
    registerClient,
    registerPartner,
    upgradeCurrentUserToPartner,
    loginWithGoogle,
    registerPartnerWithGoogle,
    resetPassword,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const state = (location.state as {
    from?: string;
    verticalId?: string;
    partnerId?: string;
    draft?: string;
    accountType?: 'client' | 'partner';
    mode?: 'login' | 'register';
    passwordResetSuccess?: string;
    resetEmail?: string;
    openForgotPassword?: boolean;
  }) || {};

  const searchParams = new URLSearchParams(location.search);
  const requestedPartnerType =
    state.accountType === 'partner' || searchParams.get('type') === 'partner';
  const requestedRegisterMode =
    state.mode === 'register' || searchParams.get('mode') === 'register';

  const [mode, setMode] = useState<'login' | 'register'>(
    requestedRegisterMode ? 'register' : 'login'
  );
  const [accountType, setAccountType] = useState<'client' | 'partner'>(
    requestedPartnerType ? 'partner' : 'client'
  );
  const [phone, setPhone] = useState(() => state.resetEmail || '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [servicesList, setServicesList] = useState<ServiceVertical[]>(() => getServices());
  const [verticalId, setVerticalId] = useState<VerticalId>(
    () => (getServices()[0]?.id || '') as VerticalId
  );
  const [indicativePriceLabel, setIndicativePriceLabel] = useState('');
  const [bio, setBio] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [niameyZone, setNiameyZone] = useState<string>('Plateau (Commune I)');
  const [gpsLocation, setGpsLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [passwordResetBanner, setPasswordResetBanner] = useState<string | null>(
    () => state.passwordResetSuccess || null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);
  const [domainCopied, setDomainCopied] = useState(false);

  const [showResetModal, setShowResetModal] = useState(() => Boolean(state.openForgotPassword));
  const [resetTab, setResetTab] = useState<'email' | 'phone'>('email');
  const [resetInput, setResetInput] = useState('');
  const [resetPhoneInput, setResetPhoneInput] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetCooldownSec, setResetCooldownSec] = useState<number>(() => {
    try {
      const until = Number(localStorage.getItem('msbukata_pwd_reset_cooldown_until') || '0');
      const rem = Math.ceil((until - Date.now()) / 1000);
      return rem > 0 ? rem : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (resetCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldownSec]);

  const isUpgradingClient =
    isAuthReady &&
    currentUser?.role === 'client' &&
    mode === 'register' &&
    accountType === 'partner';

  useEffect(() => {
    const unsub = subscribeServices((services) => {
      setServicesList(services);
      setVerticalId((prev) =>
        services.some((s) => s.id === prev) ? prev : ((services[0]?.id || '') as VerticalId)
      );
    });
    if (mode === 'register' && accountType === 'partner') {
      fetchServicesCatalogFromFirestore()
        .then(({ services }) => {
          setServicesList(services);
          setVerticalId((prev) =>
            services.some((s) => s.id === prev) ? prev : ((services[0]?.id || '') as VerticalId)
          );
        })
        .catch(() => {});
    }
    return () => unsub();
  }, [mode, accountType]);

  useEffect(() => {
    if (isUpgradingClient && currentUser) {
      setFullName((prev) => prev || currentUser.fullName || '');
      setNiameyZone((prev) =>
        prev && prev !== 'Plateau (Commune I)'
          ? prev
          : currentUser.niameyZone || 'Plateau (Commune I)'
      );
      setRecoveryEmail((prev) => prev || currentUser.recoveryEmail || '');
      if (isRealNigerPhone(currentUser.phone, currentUser.role, currentUser.syntheticEmail)) {
        setPhone((prev) => prev || currentUser.phone);
      }
    }
  }, [isUpgradingClient, currentUser]);

  const routeByUserRole = (user: UserProfile) => {
    if (user.role === 'partner') {
      navigate('/partenaire', { replace: true });
      return;
    }
    if (user.role === 'admin') {
      navigate('/admin', { replace: true });
      return;
    }
    if (state.from === '/reservations') {
      navigate('/reservations', { replace: true });
      return;
    }
    const destination = state.from || '/client';
    navigate(destination, {
      replace: true,
      state: {
        targetVertical: state.verticalId,
        targetPartnerId: state.partnerId,
        draft: state.draft,
      },
    });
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
        setGpsError('Impossible de récupérer la position GPS. Vérifiez vos permissions.');
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordResetBanner(null);
    setErrorMessage(null);
    setUnauthorizedDomain(null);
    setEmailProviderDisabled(false);
    setLoading(true);

    try {
      if (mode === 'login') {
        const user = await loginWithPhone(phone, password);
        if (user && user.mustChangePassword !== true) {
          routeByUserRole(user);
        }
      } else if (accountType === 'partner') {
        if (!fullName.trim()) {
          throw new Error('Veuillez renseigner votre nom et prénom.');
        }
        if (!businessName.trim()) {
          throw new Error('Veuillez renseigner le nom de votre entreprise ou activité.');
        }
        const effectivePhone =
          phone.trim() ||
          (isUpgradingClient &&
          isRealNigerPhone(currentUser?.phone, currentUser?.role, currentUser?.syntheticEmail)
            ? currentUser?.phone || ''
            : '');
        const normPhone = normalizeNigerPhone(effectivePhone);
        if (normPhone.length < 11) {
          throw new Error(
            'Veuillez saisir un numéro de téléphone nigérien valide à 8 chiffres (ex: 96 11 22 33).'
          );
        }

        const user = isUpgradingClient
          ? await upgradeCurrentUserToPartner({
              phone: normPhone,
              fullName: fullName.trim(),
              businessName: businessName.trim(),
              verticalId,
              niameyZone,
              recoveryEmail: recoveryEmail.trim() || undefined,
              gpsLocation: gpsLocation || undefined,
              indicativePriceLabel: indicativePriceLabel.trim() || undefined,
              bio: bio.trim() || undefined,
            })
          : await registerPartner({
              phone: normPhone,
              password,
              fullName: fullName.trim(),
              businessName: businessName.trim(),
              verticalId,
              niameyZone,
              recoveryEmail: recoveryEmail.trim() || undefined,
              gpsLocation: gpsLocation || undefined,
              indicativePriceLabel: indicativePriceLabel.trim() || undefined,
              bio: bio.trim() || undefined,
            });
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
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'AUTH_EMAIL_PASSWORD_DISABLED') {
        setEmailProviderDisabled(true);
        setErrorMessage(
          "Le fournisseur « Adresse e-mail / Mot de passe » n'est pas encore activé dans Firebase Console."
        );
      } else {
        setErrorMessage(
          msg ||
            (mode === 'login'
              ? 'Identifiants incorrects.'
              : 'Erreur lors de la création de votre compte.')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setUnauthorizedDomain(null);
    setEmailProviderDisabled(false);
    setLoading(true);
    try {
      if (mode === 'register' && accountType === 'partner') {
        if (!businessName.trim()) {
          throw new Error(
            'Saisissez d’abord le nom de votre entreprise/activité et votre numéro +227 ci-dessus avant de continuer avec Google.'
          );
        }
        const effectivePhone =
          phone.trim() ||
          (isUpgradingClient &&
          isRealNigerPhone(currentUser?.phone, currentUser?.role, currentUser?.syntheticEmail)
            ? currentUser?.phone || ''
            : '');
        const normPhone = normalizeNigerPhone(effectivePhone);
        if (normPhone.length < 11) {
          throw new Error(
            'Saisissez un numéro de téléphone nigérien valide à 8 chiffres (ex: 96 11 22 33) pour recevoir les demandes clients.'
          );
        }

        const user = isUpgradingClient
          ? await upgradeCurrentUserToPartner({
              phone: normPhone,
              fullName: fullName.trim() || currentUser?.fullName || 'Partenaire MS-Bukata',
              businessName: businessName.trim(),
              verticalId,
              niameyZone,
              recoveryEmail: recoveryEmail.trim() || undefined,
              gpsLocation: gpsLocation || undefined,
              indicativePriceLabel: indicativePriceLabel.trim() || undefined,
              bio: bio.trim() || undefined,
            })
          : await registerPartnerWithGoogle({
              phone: normPhone,
              fullName: fullName.trim(),
              businessName: businessName.trim(),
              verticalId,
              niameyZone,
              recoveryEmail: recoveryEmail.trim() || undefined,
              gpsLocation: gpsLocation || undefined,
              indicativePriceLabel: indicativePriceLabel.trim() || undefined,
              bio: bio.trim() || undefined,
            });
        if (user) {
          routeByUserRole(user);
        }
        return;
      }

      const optionalPhone =
        phone.trim() &&
        !phone.includes('@') &&
        isRealNigerPhone(normalizeNigerPhone(phone), 'client')
          ? normalizeNigerPhone(phone)
          : undefined;
      const user = await loginWithGoogle(
        optionalPhone || (mode === 'register' && (fullName.trim() || niameyZone.trim()))
          ? {
              ...(optionalPhone ? { phone: optionalPhone } : {}),
              ...(mode === 'register' && fullName.trim() ? { fullName: fullName.trim() } : {}),
              ...(mode === 'register' && niameyZone.trim() ? { niameyZone: niameyZone.trim() } : {}),
            }
          : undefined
      );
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
    <div className="min-h-screen w-full bg-white sm:bg-[#F2F6FA] flex flex-col overflow-x-hidden">
      {/* Header bleu unifié MS-Bukata */}
      <header className="sticky top-0 z-30 bg-[#0C74C9] text-white shrink-0 shadow-sm">
        {/* Mobile & Tablette (< 1024px) */}
        <div className="lg:hidden max-w-7xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between">
          <Link
            to="/"
            aria-label="Retour à l'accueil"
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-full hover:bg-white/15 text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <span className="font-display text-base font-bold tracking-tight text-white">
            {mode === 'login' ? 'Connexion' : 'Créer un compte'}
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
              to="/"
              className="text-xs font-semibold text-[#64748B] hover:text-[#0C74C9] inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Retour à l’accueil</span>
            </Link>
          </div>

          <div className="bg-white sm:rounded-3xl sm:border sm:border-slate-100 sm:shadow-[0_10px_35px_rgba(15,23,42,0.06)] p-1 sm:p-7 space-y-5">
            {/* En-tête de carte */}
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#EBF4FF] text-[#0C74C9] flex items-center justify-center mx-auto font-display font-bold text-base shadow-2xs relative">
                <span>MS</span>
                <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#FF9800] ring-2 ring-white" />
              </div>
              <h1 className="font-display text-xl font-bold text-[#1E293B]">
                {mode === 'login'
                  ? 'Connexion à MS-Bukata'
                  : accountType === 'partner'
                  ? 'Créer un compte partenaire'
                  : 'Créer un compte client'}
              </h1>
              <p className="text-xs sm:text-[13px] text-[#64748B]">
                {mode === 'login'
                  ? 'Accédez à votre espace client, partenaire ou administrateur'
                  : accountType === 'partner'
                  ? 'Inscrivez votre activité pour accéder directement à votre tableau de bord partenaire'
                  : 'Rejoignez la plateforme pour commander des services vérifiés à Niamey'}
              </p>
            </div>

            {/* Bannière de session active si l'utilisateur est déjà connecté */}
            {isAuthReady && currentUser && currentUser.mustChangePassword !== true && (
              <div className="p-3.5 bg-[#EBF4FF] border border-[#0C74C9]/25 rounded-2xl text-xs text-[#1E293B] space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="font-bold text-[#0C74C9]">
                      Session active · {currentUser.fullName}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {currentUser.role === 'partner'
                        ? 'Vous êtes connecté sur votre compte Partenaire.'
                        : currentUser.role === 'admin'
                        ? 'Vous êtes connecté en tant qu’Administrateur.'
                        : 'Vous êtes connecté sur votre espace Client.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {currentUser.role === 'client' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setAccountType('partner');
                          setErrorMessage(null);
                        }}
                        className="px-3 py-2 rounded-xl bg-white border border-[#0C74C9]/30 text-[#0C74C9] hover:bg-[#F2F6FA] text-xs font-bold cursor-pointer transition-colors"
                      >
                        Devenir partenaire
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => routeByUserRole(currentUser)}
                      className="px-3.5 py-2 rounded-xl bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      {currentUser.role === 'partner'
                        ? 'Mon tableau de bord'
                        : currentUser.role === 'admin'
                        ? 'Ouvrir l’admin'
                        : 'Mon espace client'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Intention message banner if visitor was trying to order */}
            {(state.verticalId || state.from === '/reservations') && (
              <div className="p-3 bg-[#EBF4FF] rounded-2xl text-xs text-[#0C74C9] flex items-center gap-2.5 font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  {state.from === '/reservations'
                    ? 'Connectez-vous pour finaliser votre réservation. Votre panier est conservé et vous serez automatiquement redirigé.'
                    : 'Connectez-vous pour finaliser votre demande de prestation. Vous serez automatiquement redirigé vers votre réservation.'}
                </span>
              </div>
            )}

            {/* Tabs : Se connecter / Créer un compte (identique au segmented switch de Réservations) */}
            <div className="grid grid-cols-2 gap-1 bg-[#F2F6FA] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setUnauthorizedDomain(null);
                  setEmailProviderDisabled(false);
                }}
                className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#0C74C9] shadow-xs'
                    : 'text-[#64748B] hover:text-[#1E293B]'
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
                  setEmailProviderDisabled(false);
                }}
                className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#0C74C9] shadow-xs'
                    : 'text-[#64748B] hover:text-[#1E293B]'
                }`}
              >
                Créer un compte
              </button>
            </div>

            {/* Notification de succès après réinitialisation de mot de passe */}
            {passwordResetBanner && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-start gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{passwordResetBanner}</span>
              </div>
            )}

            {/* Notification d'erreur + aide configuration Firebase */}
            {errorMessage && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-2.5">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
                {emailProviderDisabled && (
                  <div className="bg-white/95 border border-rose-200 rounded-xl p-3 space-y-2.5 text-[11px] text-[#1E293B] leading-relaxed">
                    <p className="font-bold">
                      Vérifiez le projet{' '}
                      <span className="font-mono text-[#0C74C9]">swift-chord-3smzh</span> dans Firebase Console :
                    </p>
                    <ol className="list-decimal pl-4 space-y-1 text-[#64748B]">
                      <li>
                        Ouvrez directement ce projet :{' '}
                        <a
                          href="https://console.firebase.google.com/project/swift-chord-3smzh/authentication/providers"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0C74C9] font-semibold underline inline-flex items-center gap-0.5"
                        >
                          <span>Authentication → Sign-in method (swift-chord-3smzh)</span>
                          <ExternalLink className="w-3 h-3 inline" />
                        </a>
                        .
                      </li>
                      <li>
                        Vérifiez en haut que le projet actif est bien{' '}
                        <strong className="font-mono text-[#1E293B]">swift-chord-3smzh</strong> (et non un autre projet).
                      </li>
                      <li>
                        Dans <strong>Adresse e-mail / Mot de passe</strong>, activez le{' '}
                        <strong>1er interrupteur</strong> (pas uniquement le lien par e-mail) puis cliquez sur{' '}
                        <strong>Enregistrer</strong>.
                      </li>
                    </ol>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={loading}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold leading-snug transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Créer / se connecter immédiatement avec Google
                    </button>
                  </div>
                )}
                {unauthorizedDomain && (
                  <div className="bg-white/95 border border-rose-200 rounded-xl p-3 space-y-2 text-[11px] text-[#1E293B] leading-relaxed">
                    <p className="font-bold">Comment autoriser ce domaine en 30 secondes :</p>
                    <ol className="list-decimal pl-4 space-y-1 text-[#64748B]">
                      <li>
                        Ouvrez Firebase Console (projet{' '}
                        <span className="font-mono font-semibold text-[#1E293B]">
                          swift-chord-3smzh
                        </span>
                        ) → <strong>Authentication</strong> → <strong>Settings</strong> →{' '}
                        <strong>Authorized domains</strong>.
                      </li>
                      <li>
                        Cliquez sur <strong>Add domain</strong> et collez le nom de domaine ci-dessous :
                      </li>
                    </ol>
                    <div className="flex items-center justify-between gap-2 bg-[#F2F6FA] px-2.5 py-1.5 rounded-lg">
                      <code className="font-mono font-bold text-[#0C74C9] truncate">
                        {unauthorizedDomain}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyDomain}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-[#1E293B] hover:bg-slate-50 shrink-0 cursor-pointer"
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

            {/* Formulaire */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <>
                  {/* Choix du type de compte : Client ou Partenaire */}
                  <div>
                    <label className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                      Type de compte à créer
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAccountType('client');
                          setErrorMessage(null);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          accountType === 'client'
                            ? 'bg-[#EBF4FF] border-[#0C74C9] text-[#0C74C9] shadow-2xs'
                            : 'bg-[#F2F6FA] border-slate-200 text-[#64748B] hover:text-[#1E293B]'
                        }`}
                      >
                        <User className="w-4 h-4 shrink-0" />
                        <span>Compte Client</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountType('partner');
                          setErrorMessage(null);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          accountType === 'partner'
                            ? 'bg-[#EBF4FF] border-[#0C74C9] text-[#0C74C9] shadow-2xs'
                            : 'bg-[#F2F6FA] border-slate-200 text-[#64748B] hover:text-[#1E293B]'
                        }`}
                      >
                        <Briefcase className="w-4 h-4 shrink-0" />
                        <span>Compte Partenaire</span>
                      </button>
                    </div>
                  </div>

                  {accountType === 'partner' && (
                    <div className="p-3 rounded-2xl bg-[#EBF4FF]/70 border border-[#0C74C9]/20 text-[11px] text-[#1E293B] leading-relaxed space-y-1">
                      <p className="font-bold text-[#0C74C9]">
                        {isUpgradingClient
                          ? 'Activation du profil partenaire sur votre compte actuel'
                          : 'Accès immédiat à votre tableau de bord partenaire'}
                      </p>
                      <p className="text-[#64748B]">
                        {isUpgradingClient
                          ? 'Votre compte client sera converti en compte Partenaire sans créer de doublon, avec redirection directe vers /partenaire.'
                          : 'Dès l’inscription, vous accédez à votre espace partenaire (/partenaire). Votre fiche passe ensuite en validation administrateur avant d’apparaître côté clients.'}
                      </p>
                    </div>
                  )}

                  {accountType === 'partner' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                          Nom de l’entreprise ou activité
                        </label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                          <input
                            type="text"
                            required
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            placeholder="Ex: Atelier Niamey Tech / Élec Pro"
                            className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                          Service / Filière principale
                        </label>
                        <select
                          required
                          value={verticalId}
                          onChange={(e) => setVerticalId(e.target.value as VerticalId)}
                          disabled={servicesList.length === 0}
                          className="w-full min-h-[42px] px-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors disabled:opacity-60"
                        >
                          {servicesList.length === 0 ? (
                            <option value="">
                              Aucun service disponible dans la base de données
                            </option>
                          ) : (
                            servicesList.map((srv) => (
                              <option key={srv.id} value={srv.id}>
                                {srv.title || srv.shortTitle}
                                {srv.categoryLabel ? ` · ${srv.categoryLabel}` : ''}
                              </option>
                            ))
                          )}
                        </select>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                      Nom et prénom
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={
                          accountType === 'partner'
                            ? 'Ex: Abdoulaye Moussa'
                            : 'Ex: Aminatou Mahamadou'
                        }
                        className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                      {accountType === 'partner'
                        ? 'Quartier principal à Niamey'
                        : 'Votre quartier à Niamey'}
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                      <input
                        type="text"
                        list="niamey-zones-list"
                        required
                        value={niameyZone}
                        onChange={(e) => setNiameyZone(e.target.value)}
                        placeholder="Ex: Plateau, Yantala, Kouara Kano..."
                        className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                      />
                      <datalist id="niamey-zones-list">
                        {NIAMEY_ZONES.map((z) => (
                          <option key={z} value={z} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {accountType === 'partner' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                          Tarif indicatif (optionnel)
                        </label>
                        <div className="relative">
                          <Tag className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                          <input
                            type="text"
                            value={indicativePriceLabel}
                            onChange={(e) => setIndicativePriceLabel(e.target.value)}
                            placeholder="Ex: À partir de 5 000 FCFA ou Sur devis"
                            className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                          Présentation courte (optionnel)
                        </label>
                        <div className="relative">
                          <FileText className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                          <textarea
                            rows={2}
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            placeholder="Décrivez brièvement vos spécialités et votre expérience..."
                            className="w-full pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[#1E293B]">
                        Position GPS (optionnel)
                      </label>
                      <button
                        type="button"
                        onClick={handleGetLocation}
                        disabled={gpsLoading}
                        className="text-[11px] font-semibold text-[#0C74C9] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Crosshair className="w-3 h-3" />
                        <span>{gpsLoading ? 'Localisation...' : 'Détecter ma position'}</span>
                      </button>
                    </div>
                    {gpsLocation ? (
                      <div className="p-2.5 bg-[#EBF4FF] rounded-xl text-[11px] text-[#0C74C9] flex items-center justify-between font-medium">
                        <span className="tabular-nums">
                          Lat: {gpsLocation.lat.toFixed(5)}, Lng: {gpsLocation.lng.toFixed(5)}
                        </span>
                        <span className="font-bold inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          GPS capturé
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#64748B]">
                        {accountType === 'partner'
                          ? 'Indiquez votre secteur d’intervention à Niamey.'
                          : 'Enregistrez vos coordonnées pour faciliter l’arrivée du prestataire.'}
                      </p>
                    )}
                    {gpsError && <p className="text-[11px] text-rose-600 mt-1">{gpsError}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                      E-mail de récupération (optionnel)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                      <input
                        type="email"
                        value={recoveryEmail}
                        onChange={(e) => setRecoveryEmail(e.target.value)}
                        placeholder="contact@exemple.com"
                        className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                  {mode === 'login' ? 'Téléphone (+227) ou E-mail' : 'Numéro de téléphone nigérien'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={
                      mode === 'login'
                        ? '96 11 22 33 ou nom@exemple.com'
                        : '96 11 22 33 ou +227...'
                    }
                    className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl font-mono focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                  />
                </div>
                <p className="text-[10px] text-[#64748B] mt-1">
                  {mode === 'login'
                    ? 'Numéro nigérien +227 ou adresse e-mail du compte'
                    : 'Identifiant unique sur le réseau +227'}
                </p>
              </div>

              {!isUpgradingClient && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#1E293B]">
                      Mot de passe
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = phone.trim();
                          const looksLikeEmail = trimmed.includes('@');
                          setResetTab(looksLikeEmail || !trimmed ? 'email' : 'phone');
                          setResetInput(looksLikeEmail ? trimmed : '');
                          setResetPhoneInput(!looksLikeEmail ? trimmed : '');
                          setResetSuccessMessage(null);
                          setResetError(null);
                          setShowResetModal(true);
                        }}
                        className="text-[11px] font-semibold text-[#0C74C9] hover:underline cursor-pointer"
                      >
                        Mot de passe oublié ?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                    <input
                      type="password"
                      required
                      minLength={mode === 'register' ? 6 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Minimum 6 caractères' : '••••••••'}
                      className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9] transition-colors"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] px-4 py-2.5 bg-[#0C74C9] hover:bg-[#0072CE] active:scale-[0.99] text-white text-sm font-bold rounded-xl transition-all cursor-pointer shadow-xs disabled:opacity-50"
              >
                {loading
                  ? 'Traitement en cours...'
                  : mode === 'login'
                  ? 'Se connecter'
                  : accountType === 'partner'
                  ? isUpgradingClient
                    ? 'Activer mon espace partenaire'
                    : 'Créer mon compte partenaire'
                  : 'Créer mon compte client'}
              </button>
            </form>

            {!isUpgradingClient && (
              <>
                {/* Séparateur */}
                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase">
                    <span className="bg-white px-3 text-[#64748B] font-semibold">Ou</span>
                  </div>
                </div>

                {/* Bouton Google */}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#F2F6FA] hover:bg-[#E5F0FA] border border-slate-200/80 text-[#1E293B] text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2.5 disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                  <span>
                    {mode === 'register' && accountType === 'partner'
                      ? 'Créer mon compte partenaire avec Google'
                      : 'Continuer avec Google'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </main>

      {/* Modal Mot de passe oublié */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Réinitialisation de mot de passe"
        >
          <div
            onClick={() => setShowResetModal(false)}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full sm:max-w-md rounded-t-[28px] sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-[#1E293B]">
                Mot de passe oublié
              </h3>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-[#F2F6FA] hover:bg-slate-200 text-[#64748B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Sélecteur : Compte avec e-mail vérifié / Google vs Compte avec numéro (+227) */}
            <div className="grid grid-cols-2 gap-1 bg-[#F2F6FA] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setResetTab('email');
                  setResetError(null);
                }}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  resetTab === 'email'
                    ? 'bg-white text-[#0C74C9] shadow-xs'
                    : 'text-[#64748B] hover:text-[#1E293B]'
                }`}
              >
                Par e-mail
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetTab('phone');
                  setResetError(null);
                }}
                className={`min-h-[38px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  resetTab === 'phone'
                    ? 'bg-white text-[#0C74C9] shadow-xs'
                    : 'text-[#64748B] hover:text-[#1E293B]'
                }`}
              >
                Par téléphone (+227)
              </button>
            </div>

            {resetTab === 'email' ? (
              <>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Si vous avez vérifié une adresse e-mail dans votre profil (ou utilisé Google),
                  recevez un lien officiel de réinitialisation directement dans votre boîte mail.
                </p>

                {resetSuccessMessage ? (
                  <div className="p-4 bg-[#EBF4FF] border border-[#0C74C9]/20 rounded-2xl space-y-2.5 text-xs text-[#1E293B]">
                    <p className="font-bold text-[#0C74C9]">Demande prise en compte</p>
                    <p className="leading-relaxed">{resetSuccessMessage}</p>
                    <p className="text-[11px] text-[#64748B]">
                      Pensez à vérifier votre dossier Spam ou Courrier indésirable.
                    </p>
                    <div className="pt-1 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={resetCooldownSec > 0}
                        onClick={() => setResetSuccessMessage(null)}
                        className="text-[11px] font-semibold text-[#0C74C9] hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {resetCooldownSec > 0
                          ? `Renvoyer dans ${resetCooldownSec}s`
                          : 'Renvoyer un lien'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowResetModal(false)}
                        className="min-h-[36px] px-4 py-1.5 text-xs font-bold text-white bg-[#0C74C9] hover:bg-[#0072CE] rounded-xl cursor-pointer"
                      >
                        Fermer
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (resetCooldownSec > 0) return;
                      setResetError(null);
                      setResetLoading(true);
                      try {
                        const neutralMsg = await resetPassword(resetInput);
                        setResetSuccessMessage(neutralMsg);
                        try {
                          localStorage.setItem(
                            'msbukata_pwd_reset_cooldown_until',
                            String(Date.now() + 60_000)
                          );
                        } catch {
                          // ignore storage errors
                        }
                        setResetCooldownSec(60);
                      } catch (err) {
                        setResetError(
                          err instanceof Error
                            ? err.message
                            : 'Impossible d’envoyer le lien de réinitialisation.'
                        );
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
                      <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                        Adresse e-mail du compte
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                        <input
                          type="email"
                          required
                          value={resetInput}
                          onChange={(e) => setResetInput(e.target.value)}
                          placeholder="nom@gmail.com"
                          className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9]"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowResetModal(false)}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={resetLoading || resetCooldownSec > 0}
                        className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#0C74C9] hover:bg-[#0072CE] rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        {resetLoading
                          ? 'Envoi...'
                          : resetCooldownSec > 0
                          ? `Patientez (${resetCooldownSec}s)`
                          : 'Envoyer le lien par e-mail'}
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 bg-[#EBF4FF] border border-[#0C74C9]/20 rounded-2xl text-xs text-[#1E293B] space-y-1.5 leading-relaxed">
                  <p className="font-bold text-[#0C74C9]">
                    Compte uniquement téléphone (+227)
                  </p>
                  <p className="text-[#64748B]">
                    Votre compte a été créé uniquement avec un numéro de téléphone (sans e-mail
                    vérifié). Aucune réinitialisation automatique n’existe pour ces comptes :
                    contactez notre administration sur <strong>WhatsApp</strong> afin de vérifier votre
                    identité et connaître la marche à suivre pour retrouver votre accès.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                    Votre numéro de téléphone (+227)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      value={resetPhoneInput}
                      onChange={(e) => setResetPhoneInput(e.target.value)}
                      placeholder="Ex: 96 11 22 33"
                      className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs font-mono text-[#1E293B] bg-[#F2F6FA] border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0C74C9]"
                    />
                  </div>
                </div>

                {(() => {
                  const envWhatsappRaw = (
                    (import.meta.env.VITE_PLATFORM_ADMIN_WHATSAPP as string | undefined) || ''
                  ).trim();
                  const cleanSupportDigits = envWhatsappRaw.replace(/\D/g, '');
                  const cleanSupport =
                    cleanSupportDigits.length >= 8
                      ? normalizeNigerPhone(cleanSupportDigits)
                      : '';
                  const cleanUserPhone = resetPhoneInput.trim()
                    ? formatNigerPhoneDisplay(normalizeNigerPhone(resetPhoneInput))
                    : 'mon numéro +227';
                  const waMessage = `Bonjour l'équipe MS-Bukata, j'ai oublié l'accès à mon compte téléphone (${cleanUserPhone}). Pouvez-vous m'expliquer comment retrouver mon accès ?`;
                  const waUrl = cleanSupport
                    ? `https://wa.me/${cleanSupport}?text=${encodeURIComponent(waMessage)}`
                    : '';
                  return (
                    <div className="space-y-3">
                      {!waUrl && (
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900">
                          Le numéro WhatsApp du support (variable{' '}
                          <span className="font-mono font-semibold">
                            VITE_PLATFORM_ADMIN_WHATSAPP
                          </span>
                          ) n’est pas encore configuré.
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowResetModal(false)}
                          className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#1E293B] cursor-pointer"
                        >
                          Fermer
                        </button>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>Contacter l’admin sur WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
