import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
} from 'firebase/auth';
import {
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  completeForcedPasswordChange as completeForcedPasswordChangeService,
  fetchUserProfileFromFirestore,
  getPartnerById,
  initFirestoreConfiguration,
  refreshAllMemoryCacheFromFirestore,
  registerNewClientProfile,
  registerNewPartnerAccount,
  updateSelfPhoneNumber,
  updateUserPassword,
} from '../services/dataService';
import {
  checkActivePasswordResetForUser,
  clearPasswordResetDirectoryForUser,
  requestPasswordResetViaRelay,
  syncPasswordResetDirectoryForUser,
  verifyTempPasswordInFirestore,
} from '../services/emailActions';
import {
  ADMIN_SUPPORT_PHONE,
  UNSET_PHONE_PLACEHOLDER,
  auth,
  db,
  extractPhoneFromSyntheticEmail,
  isRealNigerPhone,
  normalizeNigerPhone,
  phoneToSyntheticEmail,
  testConnection,
} from '../services/firebaseClient';
import {
  PartnerAggregatedStats,
  PartnerProfile,
  PasswordResetRecord,
  UserProfile,
  VerticalId,
} from '../types/models';

export interface PendingTempResetChallenge {
  record: PasswordResetRecord;
  tempPassword: string;
}

export interface RegisterPartnerParams {
  phone: string;
  password: string;
  fullName: string;
  businessName: string;
  verticalId: VerticalId;
  niameyZone: string;
  recoveryEmail?: string;
  gpsLocation?: { lat: number; lng: number };
  indicativePriceLabel?: string;
  basePriceFcfa?: number;
  bio?: string;
  availabilityNote?: string;
}

interface GoogleOptionalProfile {
  phone?: string;
  fullName?: string;
  niameyZone?: string;
}

interface AuthContextValue {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  partnerProfile: (PartnerProfile & { stats: PartnerAggregatedStats }) | null;
  pendingTempReset: PendingTempResetChallenge | null;
  isAuthReady: boolean;
  loginWithGoogle: (optionalProfile?: GoogleOptionalProfile) => Promise<UserProfile | null>;
  loginWithPhone: (phoneOrEmail: string, password: string) => Promise<UserProfile | null>;
  updateClientPhone: (phone: string) => Promise<UserProfile>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  completeForcedPasswordChange: (
    newPassword: string,
    currentTempPassword?: string
  ) => Promise<UserProfile>;
  completePendingTempPasswordReset: (params: {
    newPassword: string;
    oldPassword?: string;
  }) => Promise<UserProfile>;
  cancelPendingTempReset: () => void;
  resetPassword: (phoneOrEmail: string) => Promise<string>;
  registerClient: (params: {
    phone: string;
    password: string;
    fullName: string;
    recoveryEmail?: string;
    niameyZone: string;
    gpsLocation?: { lat: number; lng: number };
  }) => Promise<UserProfile>;
  registerPartner: (params: RegisterPartnerParams) => Promise<UserProfile>;
  upgradeCurrentUserToPartner: (
    params: Omit<RegisterPartnerParams, 'password' | 'phone'> & { phone?: string }
  ) => Promise<UserProfile>;
  registerPartnerWithGoogle: (
    params: Omit<RegisterPartnerParams, 'password'>
  ) => Promise<UserProfile | null>;
  logout: () => void;
  refreshUserState: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function resolveSafeUserPhone(params: {
  rawPhone?: string | null;
  role: 'client' | 'partner' | 'admin';
  syntheticEmail?: string | null;
  fbPhoneNumber?: string | null;
}): string {
  const { rawPhone, role, syntheticEmail, fbPhoneNumber } = params;
  if (rawPhone && (role === 'admin' ? rawPhone.replace(/\D/g, '').length >= 8 : isRealNigerPhone(rawPhone, role, syntheticEmail))) {
    return normalizeNigerPhone(rawPhone);
  }
  if (fbPhoneNumber && fbPhoneNumber.replace(/\D/g, '').length >= 8) {
    return normalizeNigerPhone(fbPhoneNumber);
  }
  const fromSynthetic = extractPhoneFromSyntheticEmail(syntheticEmail);
  if (fromSynthetic && (role === 'admin' || fromSynthetic !== ADMIN_SUPPORT_PHONE || syntheticEmail?.toLowerCase() === `${ADMIN_SUPPORT_PHONE}@bukata.app`)) {
    return fromSynthetic;
  }
  return role === 'admin' ? ADMIN_SUPPORT_PHONE : UNSET_PHONE_PLACEHOLDER;
}

function sanitizeProfileFromFirestore(
  raw: UserProfile & { password?: string },
  fbUser: FirebaseUser,
  isBootstrappedAdmin: boolean
): UserProfile {
  const resolvedRole = isBootstrappedAdmin ? 'admin' : raw.role;
  const resolvedSyntheticEmail =
    raw.syntheticEmail || fbUser.email || `${fbUser.uid}@bukata.app`;
  const resolvedPhone = resolveSafeUserPhone({
    rawPhone: raw.phone,
    role: resolvedRole,
    syntheticEmail: resolvedSyntheticEmail,
    fbPhoneNumber: fbUser.phoneNumber,
  });

  return {
    uid: raw.uid || fbUser.uid,
    phone: resolvedPhone,
    syntheticEmail: resolvedSyntheticEmail,
    ...(raw.recoveryEmail ? { recoveryEmail: raw.recoveryEmail } : {}),
    fullName:
      raw.fullName ||
      (isBootstrappedAdmin ? 'Administrateur MS-Bukata' : 'Utilisateur MS-Bukata'),
    role: resolvedRole,
    ...(raw.niameyZone ? { niameyZone: raw.niameyZone } : {}),
    ...(raw.gpsLocation ? { gpsLocation: raw.gpsLocation } : {}),
    ...(raw.mustChangePassword === true ? { mustChangePassword: true } : {}),
    ...(raw.tempPasswordHash ? { tempPasswordHash: raw.tempPasswordHash } : {}),
    ...(raw.tempPasswordExpiresAt
      ? { tempPasswordExpiresAt: raw.tempPasswordExpiresAt }
      : {}),
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<
    (PartnerProfile & { stats: PartnerAggregatedStats }) | null
  >(null);
  const [pendingTempReset, setPendingTempReset] =
    useState<PendingTempResetChallenge | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const isRegisteringRef = useRef<boolean>(false);
  const isCompletingResetRef = useRef<boolean>(false);
  const unsubscribeUserDocRef = useRef<(() => void) | null>(null);
  const currentUserRef = useRef<UserProfile | null>(null);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const loadPartnerData = (uid: string) => {
    const partner = getPartnerById(uid);
    setPartnerProfile(partner);
  };

  const attachUserSnapshotListener = (
    fbUser: FirebaseUser,
    isBootstrappedAdmin: boolean
  ) => {
    if (unsubscribeUserDocRef.current) {
      unsubscribeUserDocRef.current();
      unsubscribeUserDocRef.current = null;
    }
    const userDocRef = doc(db, 'users', fbUser.uid);
    unsubscribeUserDocRef.current = onSnapshot(
      userDocRef,
      (liveSnap) => {
        if (!liveSnap.exists() || isCompletingResetRef.current) return;
        const liveRaw = liveSnap.data() as UserProfile & { password?: string };
        const liveProfile = sanitizeProfileFromFirestore(
          liveRaw,
          fbUser,
          isBootstrappedAdmin
        );
        const prev = currentUserRef.current;
        const keepLookupFlag =
          prev?.mustChangePassword === true &&
          liveProfile.mustChangePassword !== true &&
          prev?.uid === liveProfile.uid &&
          !('mustChangePassword' in liveRaw);
        const merged = keepLookupFlag
          ? { ...liveProfile, mustChangePassword: true }
          : liveProfile;

        localStorage.setItem('msbukata_session', JSON.stringify(merged));
        setCurrentUser(merged);

        if (merged.role === 'partner') {
          if (prev?.role !== 'partner') {
            initFirestoreConfiguration(merged)
              .then(() => loadPartnerData(merged.uid))
              .catch(() => loadPartnerData(merged.uid));
          } else {
            loadPartnerData(merged.uid);
          }
        } else {
          setPartnerProfile(null);
        }
      },
      () => {
        // Ignorer erreurs transitoires d'abonnement
      }
    );
  };

  useEffect(() => {
    testConnection().then(() => {
      if (!auth.currentUser) {
        refreshAllMemoryCacheFromFirestore();
      }
    });

    const savedSessionRaw = localStorage.getItem('msbukata_session');
    if (savedSessionRaw) {
      try {
        const parsed = JSON.parse(savedSessionRaw) as UserProfile;
        if (parsed && parsed.phone) {
          setCurrentUser(parsed);
          if (parsed.role === 'partner') {
            loadPartnerData(parsed.uid);
          }
        }
      } catch (e) {
        console.warn('Erreur lecture session locale :', e);
      }
    }

    const unsubscribeAuth = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      if (unsubscribeUserDocRef.current) {
        unsubscribeUserDocRef.current();
        unsubscribeUserDocRef.current = null;
      }

      setFirebaseUser(fbUser);

      if (fbUser) {
        if (isRegisteringRef.current || isCompletingResetRef.current) {
          setIsAuthReady(true);
          return;
        }
        try {
          const userDocRef = doc(db, 'users', fbUser.uid);
          const snap = await getDocFromServer(userDocRef).catch(() => getDoc(userDocRef));
          const isBootstrappedAdmin =
            (fbUser.email || '').toLowerCase() === 'mslawali85@gmail.com';

          let profile: UserProfile;
          if (snap.exists()) {
            const raw = snap.data() as UserProfile & { password?: string };
            profile = sanitizeProfileFromFirestore(raw, fbUser, isBootstrappedAdmin);
            if (isBootstrappedAdmin && (raw.role !== 'admin' || 'password' in raw)) {
              await setDoc(userDocRef, profile);
            } else if (raw.phone !== profile.phone) {
              await updateDoc(userDocRef, { phone: profile.phone }).catch(() => {});
            }
          } else {
            const partnerSnap = await getDocFromServer(doc(db, 'partners', fbUser.uid)).catch(() =>
              getDoc(doc(db, 'partners', fbUser.uid))
            );
            const partnerData = partnerSnap.exists()
              ? (partnerSnap.data() as Partial<PartnerProfile>)
              : null;

            const resolvedRole: 'client' | 'partner' | 'admin' = isBootstrappedAdmin
              ? 'admin'
              : partnerData
              ? 'partner'
              : 'client';
            const resolvedSyntheticEmail = fbUser.email || `${fbUser.uid}@bukata.app`;
            const resolvedPhone = resolveSafeUserPhone({
              rawPhone: partnerData?.phone,
              role: resolvedRole,
              syntheticEmail: resolvedSyntheticEmail,
              fbPhoneNumber: fbUser.phoneNumber,
            });

            profile = {
              uid: fbUser.uid,
              phone: resolvedPhone,
              syntheticEmail: resolvedSyntheticEmail,
              ...(fbUser.email ? { recoveryEmail: fbUser.email } : {}),
              fullName: isBootstrappedAdmin
                ? 'Administrateur MS-Bukata'
                : partnerData?.fullName || fbUser.displayName || 'Utilisateur MS-Bukata',
              role: resolvedRole,
              niameyZone: partnerData?.zones?.[0] || 'Plateau (Commune I)',
              createdAt: partnerData?.createdAt || new Date().toISOString(),
            };

            try {
              await setDoc(userDocRef, profile);
            } catch (err) {
              console.warn('Enregistrement profil Firestore :', err);
            }
          }

          if (profile.mustChangePassword !== true) {
            const hasPendingLookupReset = await checkActivePasswordResetForUser({
              uid: profile.uid,
              phone: profile.phone,
              syntheticEmail: profile.syntheticEmail,
              recoveryEmail: profile.recoveryEmail,
              role: profile.role,
              extraIdentifiers: [fbUser.email || ''],
            }).catch(() => false);
            if (hasPendingLookupReset) {
              profile = { ...profile, mustChangePassword: true };
            }
          }

          if (isRegisteringRef.current || isCompletingResetRef.current) {
            setIsAuthReady(true);
            return;
          }

          setPendingTempReset(null);
          setCurrentUser(profile);
          localStorage.setItem('msbukata_session', JSON.stringify(profile));

          syncPasswordResetDirectoryForUser({
            uid: profile.uid,
            phone: profile.phone,
            syntheticEmail: profile.syntheticEmail,
            recoveryEmail: profile.recoveryEmail,
            fullName: profile.fullName,
            role: profile.role,
          }).catch(() => {});

          await initFirestoreConfiguration(profile);
          if (isRegisteringRef.current || isCompletingResetRef.current) {
            setIsAuthReady(true);
            return;
          }
          if (profile.role === 'partner') {
            loadPartnerData(profile.uid);
          } else {
            setPartnerProfile(null);
          }

          attachUserSnapshotListener(fbUser, isBootstrappedAdmin);
        } catch (err) {
          console.warn('Erreur chargement profil Firestore :', err);
        }
      } else {
        localStorage.removeItem('msbukata_session');
        setCurrentUser(null);
        setPartnerProfile(null);
      }

      setIsAuthReady(true);
    });

    const handleDbUpdate = () => {
      if (currentUserRef.current?.role === 'partner') {
        loadPartnerData(currentUserRef.current.uid);
      }
    };
    window.addEventListener('bukata-db-updated', handleDbUpdate);

    return () => {
      if (unsubscribeUserDocRef.current) {
        unsubscribeUserDocRef.current();
        unsubscribeUserDocRef.current = null;
      }
      unsubscribeAuth();
      window.removeEventListener('bukata-db-updated', handleDbUpdate);
    };
  }, []);

  const loginWithGoogle = async (
    optionalProfile?: GoogleOptionalProfile
  ): Promise<UserProfile | null> => {
    const provider = new GoogleAuthProvider();
    let cred;
    try {
      cred = await signInWithPopup(auth, provider);
    } catch (authErr: unknown) {
      const code = (authErr as { code?: string })?.code;
      const currentHost =
        typeof window !== 'undefined' ? window.location.hostname : 'ce domaine';
      if (code === 'auth/unauthorized-domain') {
        throw new Error(`AUTH_UNAUTHORIZED_DOMAIN:${currentHost}`);
      }
      if (code === 'auth/popup-blocked') {
        throw new Error(
          'La fenêtre de connexion Google a été bloquée par votre navigateur. Autorisez les pop-ups pour ce site puis réessayez.'
        );
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Connexion Google annulée.');
      }
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          'La connexion Google doit être activée dans Firebase Console (Authentication > Sign-in method > Google).'
        );
      }
      throw new Error(
        authErr instanceof Error ? authErr.message : 'Erreur lors de la connexion avec Google.'
      );
    }

    const userDocRef = doc(db, 'users', cred.user.uid);
    const snap = await getDocFromServer(userDocRef).catch(() => getDoc(userDocRef));

    const isBootstrappedAdmin =
      (cred.user.email || '').toLowerCase() === 'mslawali85@gmail.com';
    const optionalPhoneNorm =
      optionalProfile?.phone &&
      isRealNigerPhone(normalizeNigerPhone(optionalProfile.phone), 'client')
        ? normalizeNigerPhone(optionalProfile.phone)
        : undefined;

    if (snap.exists()) {
      const raw = snap.data() as UserProfile & { password?: string };
      let profile = sanitizeProfileFromFirestore(raw, cred.user, isBootstrappedAdmin);
      if (
        profile.role !== 'admin' &&
        optionalPhoneNorm &&
        !isRealNigerPhone(profile.phone, profile.role, profile.syntheticEmail)
      ) {
        profile = { ...profile, phone: optionalPhoneNorm };
        await updateDoc(userDocRef, { phone: optionalPhoneNorm }).catch(() => {});
      } else if (isBootstrappedAdmin && (raw.role !== 'admin' || 'password' in raw)) {
        await setDoc(userDocRef, profile);
      } else if (raw.phone !== profile.phone) {
        await updateDoc(userDocRef, { phone: profile.phone }).catch(() => {});
      }
      if (profile.mustChangePassword !== true) {
        const hasPendingLookupReset = await checkActivePasswordResetForUser({
          uid: profile.uid,
          phone: profile.phone,
          syntheticEmail: profile.syntheticEmail,
          recoveryEmail: profile.recoveryEmail,
          role: profile.role,
          extraIdentifiers: [cred.user.email || ''],
        }).catch(() => false);
        if (hasPendingLookupReset) {
          profile = { ...profile, mustChangePassword: true };
        }
      }
      setPendingTempReset(null);
      setCurrentUser(profile);
      localStorage.setItem('msbukata_session', JSON.stringify(profile));
      syncPasswordResetDirectoryForUser({
        uid: profile.uid,
        phone: profile.phone,
        syntheticEmail: profile.syntheticEmail,
        recoveryEmail: profile.recoveryEmail,
        fullName: profile.fullName,
        role: profile.role,
      }).catch(() => {});
      await initFirestoreConfiguration(profile);
      if (profile.role === 'partner') {
        loadPartnerData(profile.uid);
      } else {
        setPartnerProfile(null);
      }
      return profile;
    }

    const partnerSnap = await getDocFromServer(doc(db, 'partners', cred.user.uid)).catch(() =>
      getDoc(doc(db, 'partners', cred.user.uid))
    );
    const partnerData = partnerSnap.exists()
      ? (partnerSnap.data() as Partial<PartnerProfile>)
      : null;

    const resolvedRole: 'client' | 'partner' | 'admin' = isBootstrappedAdmin
      ? 'admin'
      : partnerData
      ? 'partner'
      : 'client';
    const resolvedSyntheticEmail = cred.user.email || `${cred.user.uid}@bukata.app`;
    const resolvedPhone = resolveSafeUserPhone({
      rawPhone: partnerData?.phone || optionalPhoneNorm,
      role: resolvedRole,
      syntheticEmail: resolvedSyntheticEmail,
      fbPhoneNumber: cred.user.phoneNumber,
    });

    const newProfile: UserProfile = {
      uid: cred.user.uid,
      phone: resolvedPhone,
      syntheticEmail: resolvedSyntheticEmail,
      ...(cred.user.email ? { recoveryEmail: cred.user.email } : {}),
      fullName: isBootstrappedAdmin
        ? 'Administrateur MS-Bukata'
        : partnerData?.fullName ||
          optionalProfile?.fullName?.trim() ||
          cred.user.displayName ||
          'Client Google',
      role: resolvedRole,
      niameyZone:
        partnerData?.zones?.[0] ||
        optionalProfile?.niameyZone?.trim() ||
        'Plateau (Commune I)',
      createdAt: partnerData?.createdAt || new Date().toISOString(),
    };

    await setDoc(userDocRef, newProfile);
    setPendingTempReset(null);
    setCurrentUser(newProfile);
    localStorage.setItem('msbukata_session', JSON.stringify(newProfile));
    syncPasswordResetDirectoryForUser({
      uid: newProfile.uid,
      phone: newProfile.phone,
      syntheticEmail: newProfile.syntheticEmail,
      recoveryEmail: newProfile.recoveryEmail,
      fullName: newProfile.fullName,
      role: newProfile.role,
    }).catch(() => {});
    await initFirestoreConfiguration(newProfile);
    if (newProfile.role === 'partner') {
      loadPartnerData(newProfile.uid);
    } else {
      setPartnerProfile(null);
    }
    return newProfile;
  };

  const registerPartnerWithGoogle = async (
    params: Omit<RegisterPartnerParams, 'password'>
  ): Promise<UserProfile | null> => {
    const provider = new GoogleAuthProvider();
    isRegisteringRef.current = true;
    try {
      let cred;
      try {
        cred = await signInWithPopup(auth, provider);
      } catch (authErr: unknown) {
        const code = (authErr as { code?: string })?.code;
        const currentHost =
          typeof window !== 'undefined' ? window.location.hostname : 'ce domaine';
        if (code === 'auth/unauthorized-domain') {
          throw new Error(`AUTH_UNAUTHORIZED_DOMAIN:${currentHost}`);
        }
        if (code === 'auth/popup-blocked') {
          throw new Error(
            'La fenêtre de connexion Google a été bloquée par votre navigateur. Autorisez les pop-ups pour ce site puis réessayez.'
          );
        }
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          throw new Error('Connexion Google annulée.');
        }
        if (code === 'auth/operation-not-allowed') {
          throw new Error(
            'La connexion Google doit être activée dans Firebase Console (Authentication > Sign-in method > Google).'
          );
        }
        throw new Error(
          authErr instanceof Error ? authErr.message : 'Erreur lors de la connexion avec Google.'
        );
      }

      const isBootstrappedAdmin =
        (cred.user.email || '').toLowerCase() === 'mslawali85@gmail.com';
      if (isBootstrappedAdmin) {
        isRegisteringRef.current = false;
        return await finalizeSignedInProfile(
          cred.user,
          cred.user.email || `${cred.user.uid}@bukata.app`,
          cred.user.email || ''
        );
      }

      const normPhone = normalizeNigerPhone(params.phone);
      const profile = await registerNewPartnerAccount({
        uid: cred.user.uid,
        phone: normPhone,
        syntheticEmail: cred.user.email || phoneToSyntheticEmail(normPhone),
        fullName: params.fullName || cred.user.displayName || 'Partenaire MS-Bukata',
        businessName: params.businessName,
        verticalId: params.verticalId,
        niameyZone: params.niameyZone,
        recoveryEmail: params.recoveryEmail || cred.user.email || undefined,
        gpsLocation: params.gpsLocation,
        indicativePriceLabel: params.indicativePriceLabel,
        basePriceFcfa: params.basePriceFcfa,
        bio: params.bio,
        availabilityNote: params.availabilityNote,
      });

      setPendingTempReset(null);
      localStorage.setItem('msbukata_session', JSON.stringify(profile));
      setCurrentUser(profile);
      await initFirestoreConfiguration(profile);
      if (profile.role === 'partner') {
        loadPartnerData(profile.uid);
      }
      return profile;
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const finalizeSignedInProfile = async (
    fbUser: FirebaseUser,
    fallbackAuthEmail: string,
    cleanInput: string
  ): Promise<UserProfile> => {
    let profile = await fetchUserProfileFromFirestore(fbUser.uid);
    const isBootstrappedAdmin = (fbUser.email || '').toLowerCase() === 'mslawali85@gmail.com';
    const cleanInputPhone =
      cleanInput && !cleanInput.includes('@') && normalizeNigerPhone(cleanInput).length >= 11
        ? normalizeNigerPhone(cleanInput)
        : undefined;
    const resolvedSyntheticEmail = fbUser.email || fallbackAuthEmail;

    if (!profile) {
      const partnerSnap = await getDocFromServer(doc(db, 'partners', fbUser.uid)).catch(() =>
        getDoc(doc(db, 'partners', fbUser.uid))
      );
      const partnerData = partnerSnap.exists()
        ? (partnerSnap.data() as Partial<PartnerProfile>)
        : null;

      const resolvedRole: 'client' | 'partner' | 'admin' = isBootstrappedAdmin
        ? 'admin'
        : partnerData
        ? 'partner'
        : 'client';
      const resolvedPhone = resolveSafeUserPhone({
        rawPhone: partnerData?.phone || cleanInputPhone,
        role: resolvedRole,
        syntheticEmail: resolvedSyntheticEmail,
        fbPhoneNumber: fbUser.phoneNumber,
      });

      profile = {
        uid: fbUser.uid,
        phone: resolvedPhone,
        syntheticEmail: resolvedSyntheticEmail,
        ...(fbUser.email && !fbUser.email.endsWith('@bukata.app')
          ? { recoveryEmail: fbUser.email }
          : {}),
        fullName: isBootstrappedAdmin
          ? 'Administrateur MS-Bukata'
          : partnerData?.fullName || fbUser.displayName || 'Utilisateur MS-Bukata',
        role: resolvedRole,
        niameyZone: partnerData?.zones?.[0] || 'Plateau (Commune I)',
        createdAt: partnerData?.createdAt || new Date().toISOString(),
      };
      await setDoc(doc(db, 'users', fbUser.uid), profile);
    } else {
      const sanitized = sanitizeProfileFromFirestore(profile, fbUser, isBootstrappedAdmin);
      const needsPhoneRepair =
        sanitized.role !== 'admin' &&
        !isRealNigerPhone(sanitized.phone, sanitized.role, sanitized.syntheticEmail) &&
        cleanInputPhone &&
        isRealNigerPhone(cleanInputPhone, sanitized.role, sanitized.syntheticEmail);
      const finalPhone = needsPhoneRepair && cleanInputPhone ? cleanInputPhone : sanitized.phone;
      const shouldUpdateDoc =
        (isBootstrappedAdmin && profile.role !== 'admin') || profile.phone !== finalPhone;
      profile = { ...sanitized, phone: finalPhone };
      if (shouldUpdateDoc) {
        await setDoc(doc(db, 'users', fbUser.uid), profile);
      }
    }

    if (profile.mustChangePassword !== true) {
      const hasLookupReset = await checkActivePasswordResetForUser({
        uid: profile.uid,
        phone: profile.phone,
        syntheticEmail: profile.syntheticEmail,
        recoveryEmail: profile.recoveryEmail,
        role: profile.role,
        extraIdentifiers: [fbUser.email || '', cleanInput],
      }).catch(() => false);
      if (hasLookupReset) {
        profile = { ...profile, mustChangePassword: true };
      }
    }

    setPendingTempReset(null);
    setCurrentUser(profile);
    localStorage.setItem('msbukata_session', JSON.stringify(profile));
    syncPasswordResetDirectoryForUser({
      uid: profile.uid,
      phone: profile.phone,
      syntheticEmail: profile.syntheticEmail,
      recoveryEmail: profile.recoveryEmail,
      fullName: profile.fullName,
      role: profile.role,
    }).catch(() => {});
    await initFirestoreConfiguration(profile);
    if (profile.role === 'partner') loadPartnerData(profile.uid);
    return profile;
  };

  const loginWithPhone = async (
    phoneOrEmail: string,
    password: string
  ): Promise<UserProfile | null> => {
    const cleanInput = phoneOrEmail.trim();
    const cleanPassword = password.trim();
    if (!cleanInput) {
      throw new Error('Veuillez renseigner votre numéro de téléphone ou votre e-mail.');
    }
    if (!cleanPassword) {
      throw new Error('Veuillez renseigner un mot de passe.');
    }

    const isEmailInput = cleanInput.includes('@');
    const authEmail = isEmailInput
      ? cleanInput.toLowerCase()
      : phoneToSyntheticEmail(normalizeNigerPhone(cleanInput));

    // Vérifier d'abord si l'identifiant saisit un mot de passe temporaire actif enregistré dans Firestore
    const tempCheck = await verifyTempPasswordInFirestore(cleanInput, cleanPassword).catch(() => ({
      matched: false,
      expired: false,
      hasActiveTempReset: false,
      record: undefined,
    }));

    const targetEmail = tempCheck.record?.syntheticEmail || authEmail;
    try {
      const cred = await signInWithEmailAndPassword(auth, targetEmail, cleanPassword);
      return await finalizeSignedInProfile(cred.user, targetEmail, cleanInput);
    } catch (authError: unknown) {
      const errorCode = (authError as { code?: string })?.code;

      if (tempCheck.expired) {
        throw new Error(
          'Ce mot de passe temporaire a expiré (validité 24h). Demandez un nouveau mot de passe temporaire via « Mot de passe oublié ? ».'
        );
      }

      if (tempCheck.matched && tempCheck.record) {
        // Si l'utilisateur s'est connecté avec son e-mail de récupération mais que son Auth email est différent
        if (tempCheck.record.syntheticEmail.toLowerCase() !== authEmail) {
          try {
            const cred = await signInWithEmailAndPassword(
              auth,
              tempCheck.record.syntheticEmail,
              cleanPassword
            );
            return await finalizeSignedInProfile(
              cred.user,
              tempCheck.record.syntheticEmail,
              cleanInput
            );
          } catch {
            // Poursuite vers l'écran obligatoire de création du nouveau mot de passe
          }
        }

        setPendingTempReset({
          record: tempCheck.record,
          tempPassword: cleanPassword,
        });
        return null;
      }

      if (
        !tempCheck.matched &&
        targetEmail.toLowerCase() !== authEmail &&
        (errorCode === 'auth/wrong-password' ||
          errorCode === 'auth/invalid-credential' ||
          errorCode === 'auth/user-not-found')
      ) {
        try {
          const fallbackCred = await signInWithEmailAndPassword(auth, authEmail, cleanPassword);
          return await finalizeSignedInProfile(fallbackCred.user, authEmail, cleanInput);
        } catch {
          // Poursuite vers le message d'erreur standard ci-dessous
        }
      }

      if (
        errorCode === 'auth/wrong-password' ||
        errorCode === 'auth/invalid-credential' ||
        errorCode === 'auth/user-not-found' ||
        errorCode === 'auth/invalid-email'
      ) {
        throw new Error('Identifiant ou mot de passe incorrect.');
      } else if (errorCode === 'auth/operation-not-allowed') {
        throw new Error('AUTH_EMAIL_PASSWORD_DISABLED');
      } else if (errorCode === 'auth/too-many-requests') {
        throw new Error('Trop de tentatives. Veuillez patienter un instant.');
      }
      throw new Error(
        authError instanceof Error
          ? authError.message
          : 'Identifiant ou mot de passe incorrect.'
      );
    }
  };

  const registerClient = async (params: {
    phone: string;
    password: string;
    fullName: string;
    recoveryEmail?: string;
    niameyZone: string;
    gpsLocation?: { lat: number; lng: number };
  }): Promise<UserProfile> => {
    if (params.password.trim().length < 6) {
      throw new Error('Le mot de passe doit comporter au moins 6 caractères.');
    }

    const normPhone = normalizeNigerPhone(params.phone);
    if (normPhone.length < 11) {
      throw new Error(
        'Numéro de téléphone invalide. Saisissez un numéro nigérien à 8 chiffres (ex: 96 11 22 33).'
      );
    }
    if (normPhone === ADMIN_SUPPORT_PHONE) {
      throw new Error(
        'Ce numéro est réservé au support MS-Bukata. Veuillez saisir votre numéro personnel.'
      );
    }
    const syntheticEmail = phoneToSyntheticEmail(normPhone);

    isRegisteringRef.current = true;
    try {
      let uid = '';
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          syntheticEmail,
          params.password.trim()
        );
        uid = cred.user.uid;
      } catch (authErr: unknown) {
        const code = (authErr as { code?: string })?.code;
        if (code === 'auth/email-already-in-use') {
          isRegisteringRef.current = false;
          const loggedIn = await loginWithPhone(params.phone, params.password);
          if (!loggedIn) {
            throw new Error(
              'Mot de passe temporaire détecté : veuillez définir votre nouveau mot de passe personnel.'
            );
          }
          return loggedIn;
        }
        if (code === 'auth/operation-not-allowed') {
          throw new Error('AUTH_EMAIL_PASSWORD_DISABLED');
        }
        if (code === 'auth/weak-password') {
          throw new Error('Le mot de passe doit comporter au moins 6 caractères.');
        }
        if (code === 'auth/invalid-email') {
          throw new Error(
            'Numéro de téléphone invalide. Saisissez un numéro à 8 chiffres (ex: 96 11 22 33).'
          );
        }
        throw new Error(
          authErr instanceof Error
            ? authErr.message
            : 'Erreur lors de la création de votre compte sécurisé.'
        );
      }

      const created = await registerNewClientProfile({
        uid,
        phone: normPhone,
        fullName: params.fullName || 'Client MS-Bukata',
        recoveryEmail: params.recoveryEmail,
        niameyZone: params.niameyZone,
        gpsLocation: params.gpsLocation,
        password: params.password,
      });

      localStorage.setItem('msbukata_session', JSON.stringify(created));
      setCurrentUser(created);
      await initFirestoreConfiguration(created);
      return created;
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const registerPartner = async (params: RegisterPartnerParams): Promise<UserProfile> => {
    const cleanPassword = params.password.trim();
    if (cleanPassword.length < 6) {
      throw new Error('Le mot de passe doit comporter au moins 6 caractères.');
    }

    const normPhone = normalizeNigerPhone(params.phone);
    if (normPhone.length < 11) {
      throw new Error(
        'Numéro de téléphone invalide. Saisissez un numéro nigérien à 8 chiffres (ex: 96 11 22 33).'
      );
    }
    const syntheticEmail = phoneToSyntheticEmail(normPhone);

    isRegisteringRef.current = true;
    try {
      let uid = '';
      let resolvedSyntheticEmail = syntheticEmail;
      try {
        const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, cleanPassword);
        uid = cred.user.uid;
        resolvedSyntheticEmail = cred.user.email || syntheticEmail;
      } catch (authErr: unknown) {
        const code = (authErr as { code?: string })?.code;
        if (code === 'auth/email-already-in-use') {
          try {
            const signInCred = await signInWithEmailAndPassword(
              auth,
              syntheticEmail,
              cleanPassword
            );
            uid = signInCred.user.uid;
            resolvedSyntheticEmail = signInCred.user.email || syntheticEmail;
          } catch {
            throw new Error(
              'Un compte existe déjà avec ce numéro de téléphone. Saisissez le mot de passe actuel de ce compte ou connectez-vous d’abord pour activer votre profil partenaire.'
            );
          }
        } else if (code === 'auth/operation-not-allowed') {
          throw new Error('AUTH_EMAIL_PASSWORD_DISABLED');
        } else if (code === 'auth/weak-password') {
          throw new Error('Le mot de passe doit comporter au moins 6 caractères.');
        } else if (code === 'auth/invalid-email') {
          throw new Error(
            'Numéro de téléphone invalide. Saisissez un numéro à 8 chiffres (ex: 96 11 22 33).'
          );
        } else {
          throw new Error(
            authErr instanceof Error
              ? authErr.message
              : 'Erreur lors de la création de votre compte partenaire.'
          );
        }
      }

      const created = await registerNewPartnerAccount({
        uid,
        phone: normPhone,
        syntheticEmail: resolvedSyntheticEmail,
        fullName: params.fullName,
        businessName: params.businessName,
        verticalId: params.verticalId,
        niameyZone: params.niameyZone,
        recoveryEmail: params.recoveryEmail,
        gpsLocation: params.gpsLocation,
        indicativePriceLabel: params.indicativePriceLabel,
        basePriceFcfa: params.basePriceFcfa,
        bio: params.bio,
        availabilityNote: params.availabilityNote,
      });

      setPendingTempReset(null);
      localStorage.setItem('msbukata_session', JSON.stringify(created));
      setCurrentUser(created);
      await initFirestoreConfiguration(created);
      if (created.role === 'partner') {
        loadPartnerData(created.uid);
      }
      return created;
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const upgradeCurrentUserToPartner = async (
    params: Omit<RegisterPartnerParams, 'password' | 'phone'> & { phone?: string }
  ): Promise<UserProfile> => {
    const fbUser = auth.currentUser;
    const activeUser = currentUserRef.current;
    if (!fbUser || !activeUser) {
      throw new Error('Session expirée : veuillez vous reconnecter.');
    }
    if (activeUser.role === 'admin') {
      return activeUser;
    }

    const effectivePhone =
      params.phone && params.phone.trim().length > 0 ? params.phone : activeUser.phone;
    const normPhone = normalizeNigerPhone(effectivePhone);
    if (normPhone.length < 11) {
      throw new Error(
        'Numéro de téléphone invalide. Saisissez un numéro nigérien à 8 chiffres (ex: 96 11 22 33).'
      );
    }

    const updated = await registerNewPartnerAccount({
      uid: fbUser.uid,
      phone: normPhone,
      syntheticEmail: activeUser.syntheticEmail || fbUser.email || undefined,
      fullName: params.fullName || activeUser.fullName,
      businessName: params.businessName,
      verticalId: params.verticalId,
      niameyZone: params.niameyZone || activeUser.niameyZone || 'Plateau (Commune I)',
      recoveryEmail: params.recoveryEmail || activeUser.recoveryEmail,
      gpsLocation: params.gpsLocation || activeUser.gpsLocation,
      indicativePriceLabel: params.indicativePriceLabel,
      basePriceFcfa: params.basePriceFcfa,
      bio: params.bio,
      availabilityNote: params.availabilityNote,
    });

    setPendingTempReset(null);
    localStorage.setItem('msbukata_session', JSON.stringify(updated));
    setCurrentUser(updated);
    await initFirestoreConfiguration(updated);
    if (updated.role === 'partner') {
      loadPartnerData(updated.uid);
    }
    return updated;
  };

  const updateClientPhone = async (rawPhone: string): Promise<UserProfile> => {
    if (!currentUser) {
      throw new Error('Vous devez être connecté pour enregistrer votre numéro.');
    }
    const updated = await updateSelfPhoneNumber(currentUser, rawPhone);
    setCurrentUser(updated);
    localStorage.setItem('msbukata_session', JSON.stringify(updated));
    return updated;
  };

  const changePassword = async (oldPassword: string, newPassword: string): Promise<void> => {
    if (!currentUser) throw new Error('Vous devez être connecté pour changer votre mot de passe.');

    const updated = await updateUserPassword({
      uid: currentUser.uid,
      oldPassword,
      newPassword,
    });
    localStorage.setItem('msbukata_session', JSON.stringify(updated));
    setCurrentUser(updated);
  };

  const completeForcedPasswordChange = async (
    newPassword: string,
    currentTempPassword?: string
  ): Promise<UserProfile> => {
    if (!currentUser) {
      throw new Error('Vous devez être connecté pour définir votre mot de passe.');
    }
    isCompletingResetRef.current = true;
    try {
      const updated = await completeForcedPasswordChangeService({
        user: currentUser,
        newPassword,
        currentTempPassword,
      });
      setPendingTempReset(null);
      setCurrentUser(updated);
      localStorage.setItem('msbukata_session', JSON.stringify(updated));
      if (auth.currentUser) {
        const isBootstrappedAdmin =
          (auth.currentUser.email || '').toLowerCase() === 'mslawali85@gmail.com';
        attachUserSnapshotListener(auth.currentUser, isBootstrappedAdmin);
      }
      return updated;
    } finally {
      isCompletingResetRef.current = false;
    }
  };

  const completePendingTempPasswordReset = async (params: {
    newPassword: string;
    oldPassword?: string;
  }): Promise<UserProfile> => {
    if (!pendingTempReset) {
      throw new Error('Aucune réinitialisation temporaire active.');
    }

    const cleanNew = params.newPassword.trim();
    if (cleanNew.length < 6) {
      throw new Error('Votre nouveau mot de passe doit comporter au moins 6 caractères.');
    }

    const target = pendingTempReset.record;
    const authEmail = target.syntheticEmail.trim().toLowerCase();

    isCompletingResetRef.current = true;
    try {
      if (auth.currentUser && auth.currentUser.uid === target.uid) {
        await updatePassword(auth.currentUser, cleanNew);
      } else if (params.oldPassword && params.oldPassword.trim().length > 0) {
        try {
          const cred = await signInWithEmailAndPassword(
            auth,
            authEmail,
            params.oldPassword.trim()
          );
          await updatePassword(cred.user, cleanNew);
        } catch {
          throw new Error(
            'L’ancien mot de passe saisi ne correspond pas au compte Firebase Auth.'
          );
        }
      } else {
        try {
          const cred = await createUserWithEmailAndPassword(auth, authEmail, cleanNew);
          if (cred.user.uid !== target.uid) {
            await cred.user.delete().catch(() => {});
            throw new Error(
              'Ce compte nécessite une validation avec votre ancien mot de passe ou via Google.'
            );
          }
        } catch (authErr: unknown) {
          const code = (authErr as { code?: string })?.code;
          if (code === 'auth/email-already-in-use') {
            if (!authEmail.endsWith('@bukata.app')) {
              await sendPasswordResetEmail(auth, authEmail).catch(() => {});
              const err = new Error(
                `Mot de passe temporaire vérifié. Sur le plan Firebase Spark, un lien de synchronisation vient d’être envoyé à ${authEmail} pour mettre à jour votre accès Firebase Auth, ou saisissez votre ancien mot de passe ci-dessous.`
              ) as Error & { code?: string };
              err.code = 'SPARK_REAUTH_OR_EMAIL_LINK';
              throw err;
            }
            const err = new Error(
              'Mot de passe temporaire vérifié. Pour mettre à jour votre accès Firebase Auth sur le plan Spark sans Cloud Functions, saisissez votre ancien mot de passe ci-dessous (ou connectez-vous avec Google si votre compte y est lié).'
            ) as Error & { code?: string };
            err.code = 'SPARK_NEEDS_OLD_PASSWORD';
            throw err;
          }
          throw new Error(
            authErr instanceof Error
              ? authErr.message
              : 'Impossible de finaliser le nouveau mot de passe.'
          );
        }
      }

      const fbUser = auth.currentUser;
      if (!fbUser || fbUser.uid !== target.uid) {
        throw new Error('Session Auth introuvable après mise à jour du mot de passe.');
      }

      const userRef = doc(db, 'users', target.uid);
      const userSnap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
      const existingUserDoc = userSnap.exists() ? (userSnap.data() as UserProfile) : null;

      if (userSnap.exists()) {
        await updateDoc(userRef, {
          mustChangePassword: false,
          tempPasswordHash: deleteField(),
          tempPasswordExpiresAt: deleteField(),
        });
      } else {
        await setDoc(userRef, {
          uid: target.uid,
          phone: target.phone,
          syntheticEmail: target.syntheticEmail,
          ...(target.recoveryEmail ? { recoveryEmail: target.recoveryEmail } : {}),
          fullName: target.fullName,
          role: target.role,
          mustChangePassword: false,
          createdAt: target.createdAt || new Date().toISOString(),
        });
      }

      await clearPasswordResetDirectoryForUser({
        uid: target.uid,
        phone: existingUserDoc?.phone || target.phone,
        syntheticEmail: existingUserDoc?.syntheticEmail || target.syntheticEmail,
        recoveryEmail: existingUserDoc?.recoveryEmail || target.recoveryEmail,
        fullName: existingUserDoc?.fullName || target.fullName,
        role: existingUserDoc?.role || target.role,
        extraIdentifiers: [
          fbUser.email || '',
          target.phone,
          target.syntheticEmail,
          target.recoveryEmail || '',
        ],
      });

      const refreshed = await finalizeSignedInProfile(
        fbUser,
        authEmail,
        existingUserDoc?.recoveryEmail || target.recoveryEmail || target.phone
      );
      const {
        tempPasswordHash: _h,
        tempPasswordExpiresAt: _e,
        ...cleanRefreshed
      } = refreshed;
      const finalProfile: UserProfile = {
        ...cleanRefreshed,
        mustChangePassword: false,
      };
      setPendingTempReset(null);
      setCurrentUser(finalProfile);
      localStorage.setItem('msbukata_session', JSON.stringify(finalProfile));

      const isBootstrappedAdmin =
        (fbUser.email || '').toLowerCase() === 'mslawali85@gmail.com';
      attachUserSnapshotListener(fbUser, isBootstrappedAdmin);

      return finalProfile;
    } finally {
      isCompletingResetRef.current = false;
    }
  };

  const cancelPendingTempReset = () => {
    setPendingTempReset(null);
  };

  const resetPassword = async (phoneOrEmail: string): Promise<string> => {
    const input = phoneOrEmail.trim();
    if (!input) {
      throw new Error(
        'Veuillez saisir votre numéro de téléphone (+227) ou votre adresse e-mail.'
      );
    }

    return requestPasswordResetViaRelay(
      input,
      typeof window !== 'undefined' ? window.location.origin : undefined
    );
  };

  const logout = () => {
    firebaseSignOut(auth).catch(() => {});
    localStorage.removeItem('msbukata_session');
    setPendingTempReset(null);
    setCurrentUser(null);
    setPartnerProfile(null);
  };

  const refreshUserState = () => {
    if (currentUser) {
      fetchUserProfileFromFirestore(currentUser.uid).then(async (p) => {
        if (p) {
          let nextProfile = p;
          if (nextProfile.mustChangePassword !== true) {
            const hasActiveReset = await checkActivePasswordResetForUser({
              uid: nextProfile.uid,
              phone: nextProfile.phone,
              syntheticEmail: nextProfile.syntheticEmail,
              recoveryEmail: nextProfile.recoveryEmail,
              role: nextProfile.role,
              extraIdentifiers: [auth.currentUser?.email || ''],
            }).catch(() => false);
            if (hasActiveReset) {
              nextProfile = { ...nextProfile, mustChangePassword: true };
            }
          }
          setCurrentUser(nextProfile);
          localStorage.setItem('msbukata_session', JSON.stringify(nextProfile));
        }
      });
      if (currentUser.role === 'partner') {
        loadPartnerData(currentUser.uid);
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        partnerProfile,
        pendingTempReset,
        isAuthReady,
        loginWithGoogle,
        loginWithPhone,
        updateClientPhone,
        changePassword,
        completeForcedPasswordChange,
        completePendingTempPasswordReset,
        cancelPendingTempReset,
        resetPassword,
        registerClient,
        registerPartner,
        upgradeCurrentUserToPartner,
        registerPartnerWithGoogle,
        logout,
        refreshUserState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
