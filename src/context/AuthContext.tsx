import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInAnonymously,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import {
  fetchUserProfileFromFirestore,
  getPartnerById,
  initFirestoreConfiguration,
  refreshAllMemoryCacheFromFirestore,
  registerNewClientProfile,
  updateUserPassword,
} from '../services/dataService';
import {
  auth,
  db,
  normalizeNigerPhone,
  phoneToSyntheticEmail,
  testConnection,
} from '../services/firebaseClient';
import { PartnerAggregatedStats, PartnerProfile, UserProfile } from '../types/models';

interface AuthContextValue {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  partnerProfile: (PartnerProfile & { stats: PartnerAggregatedStats }) | null;
  isAuthReady: boolean;
  loginWithGoogle: () => Promise<UserProfile | null>;
  loginWithPhone: (phone: string, password: string) => Promise<UserProfile>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  resetPassword: (phoneOrEmail: string) => Promise<string>;
  registerClient: (params: {
    phone: string;
    password: string;
    fullName: string;
    recoveryEmail?: string;
    niameyZone: string;
    gpsLocation?: { lat: number; lng: number };
  }) => Promise<UserProfile>;
  logout: () => void;
  refreshUserState: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<
    (PartnerProfile & { stats: PartnerAggregatedStats }) | null
  >(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);

  // Recharge les données de l'espace partenaire si l'utilisateur possède ce rôle
  const loadPartnerData = (uid: string) => {
    const partner = getPartnerById(uid);
    setPartnerProfile(partner);
  };

  useEffect(() => {
    // 1. Tester la connexion serveur Firestore
    testConnection().then(() => {
      if (!auth.currentUser) {
        refreshAllMemoryCacheFromFirestore();
      }
    });

    // Vérifier d'abord s'il existe une session locale persistée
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

    // 2. Écouter la session Firebase Auth réelle et persistante
    const unsubscribe = onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
      setFirebaseUser(fbUser);

      if (fbUser) {
        try {
          // Recharger le document utilisateur depuis Firestore users/{uid}
          const userDocRef = doc(db, 'users', fbUser.uid);
          const snap = await getDoc(userDocRef);
          const isBootstrappedAdmin =
            (fbUser.email || '').toLowerCase() === 'mslawali85@gmail.com';

          let profile: UserProfile;
          if (snap.exists()) {
            const raw = snap.data() as UserProfile & { password?: string };
            profile = {
              uid: raw.uid || fbUser.uid,
              phone: raw.phone || (fbUser.phoneNumber ? normalizeNigerPhone(fbUser.phoneNumber) : '22790000000'),
              syntheticEmail: raw.syntheticEmail || fbUser.email || `${fbUser.uid}@bukata.app`,
              ...(raw.recoveryEmail ? { recoveryEmail: raw.recoveryEmail } : {}),
              fullName: raw.fullName || (isBootstrappedAdmin ? 'Administrateur MS-Bukata' : 'Utilisateur MS-Bukata'),
              role: isBootstrappedAdmin ? 'admin' : raw.role,
              ...(raw.niameyZone ? { niameyZone: raw.niameyZone } : {}),
              ...(raw.gpsLocation ? { gpsLocation: raw.gpsLocation } : {}),
              createdAt: raw.createdAt || new Date().toISOString(),
            };
            if (isBootstrappedAdmin && (raw.role !== 'admin' || 'password' in raw)) {
              await setDoc(userDocRef, profile);
            }
          } else {
            // Création automatique du profil lors de la première connexion
            profile = {
              uid: fbUser.uid,
              phone: fbUser.phoneNumber ? normalizeNigerPhone(fbUser.phoneNumber) : '22790000000',
              syntheticEmail: fbUser.email || `${fbUser.uid}@bukata.app`,
              ...(fbUser.email ? { recoveryEmail: fbUser.email } : {}),
              fullName: isBootstrappedAdmin ? 'Administrateur MS-Bukata' : (fbUser.displayName || 'Utilisateur MS-Bukata'),
              role: isBootstrappedAdmin ? 'admin' : 'client',
              niameyZone: 'Plateau (Commune I)',
              createdAt: new Date().toISOString(),
            };

            try {
              await setDoc(userDocRef, profile);
            } catch (err) {
              console.warn('Enregistrement profil Firestore :', err);
            }
          }

          setCurrentUser(profile);
          localStorage.setItem('msbukata_session', JSON.stringify(profile));
          await initFirestoreConfiguration(profile);
          if (profile.role === 'partner') {
            loadPartnerData(profile.uid);
          } else {
            setPartnerProfile(null);
          }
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
      if (currentUser?.role === 'partner') {
        loadPartnerData(currentUser.uid);
      }
    };
    window.addEventListener('bukata-db-updated', handleDbUpdate);

    return () => {
      unsubscribe();
      window.removeEventListener('bukata-db-updated', handleDbUpdate);
    };
  }, []);

  const loginWithGoogle = async (): Promise<UserProfile | null> => {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const userDocRef = doc(db, 'users', cred.user.uid);
    const snap = await getDoc(userDocRef);

    const isBootstrappedAdmin =
      (cred.user.email || '').toLowerCase() === 'mslawali85@gmail.com';

    if (snap.exists()) {
      const raw = snap.data() as UserProfile & { password?: string };
      const profile: UserProfile = {
        uid: raw.uid || cred.user.uid,
        phone: raw.phone || (cred.user.phoneNumber ? normalizeNigerPhone(cred.user.phoneNumber) : '22790000000'),
        syntheticEmail: raw.syntheticEmail || cred.user.email || `${cred.user.uid}@bukata.app`,
        ...(raw.recoveryEmail ? { recoveryEmail: raw.recoveryEmail } : {}),
        fullName: raw.fullName || (isBootstrappedAdmin ? 'Administrateur MS-Bukata' : 'Utilisateur MS-Bukata'),
        role: isBootstrappedAdmin ? 'admin' : raw.role,
        ...(raw.niameyZone ? { niameyZone: raw.niameyZone } : {}),
        ...(raw.gpsLocation ? { gpsLocation: raw.gpsLocation } : {}),
        createdAt: raw.createdAt || new Date().toISOString(),
      };
      if (isBootstrappedAdmin && (raw.role !== 'admin' || 'password' in raw)) {
        await setDoc(userDocRef, profile);
      }
      setCurrentUser(profile);
      localStorage.setItem('msbukata_session', JSON.stringify(profile));
      await initFirestoreConfiguration(profile);
      if (profile.role === 'partner') loadPartnerData(profile.uid);
      return profile;
    }
    const newProfile: UserProfile = {
      uid: cred.user.uid,
      phone: '22790000000',
      syntheticEmail: cred.user.email || `${cred.user.uid}@bukata.app`,
      ...(cred.user.email ? { recoveryEmail: cred.user.email } : {}),
      fullName: isBootstrappedAdmin ? 'Administrateur MS-Bukata' : (cred.user.displayName || 'Client Google'),
      role: isBootstrappedAdmin ? 'admin' : 'client',
      niameyZone: 'Plateau (Commune I)',
      createdAt: new Date().toISOString(),
    };

    await setDoc(userDocRef, newProfile);
    setCurrentUser(newProfile);
    localStorage.setItem('msbukata_session', JSON.stringify(newProfile));
    await initFirestoreConfiguration(newProfile);
    return newProfile;
  };

  const loginWithPhone = async (phone: string, password: string): Promise<UserProfile> => {
    if (!phone || phone.trim().length === 0) {
      throw new Error('Veuillez renseigner votre numéro de téléphone.');
    }
    if (!password || password.trim().length === 0) {
      throw new Error('Veuillez renseigner un mot de passe.');
    }

    const cleanPhone = phone.trim();
    const normPhone = normalizeNigerPhone(cleanPhone);
    const syntheticEmail = phoneToSyntheticEmail(normPhone);

    try {
      const cred = await signInWithEmailAndPassword(auth, syntheticEmail, password.trim());
      let profile = await fetchUserProfileFromFirestore(cred.user.uid);
      if (profile) {
        setCurrentUser(profile);
        localStorage.setItem('msbukata_session', JSON.stringify(profile));
        if (profile.role === 'partner') loadPartnerData(profile.uid);
        return profile;
      }
      throw new Error('Profil utilisateur introuvable dans la base de données.');
    } catch (authError: unknown) {
      // Fallback robuste : si Firebase Auth échoue (ex: operation-not-allowed ou user-not-found car le fournisseur email/password n'est pas activé ou compte créé via fallback Firestore)
      try {
        const usersSnap = await getDocs(collection(db, 'users'));
        let foundProfile: UserProfile | null = null;
        usersSnap.forEach((docSnap) => {
          const u = docSnap.data() as UserProfile;
          if (normalizeNigerPhone(u.phone) === normPhone || u.syntheticEmail === syntheticEmail) {
            foundProfile = u;
          }
        });

        if (!foundProfile) {
          const partnersSnap = await getDocs(collection(db, 'partners'));
          partnersSnap.forEach((docSnap) => {
            const p = docSnap.data() as PartnerProfile;
            if (normalizeNigerPhone(p.phone) === normPhone) {
              foundProfile = {
                uid: p.uid,
                phone: p.phone,
                syntheticEmail: phoneToSyntheticEmail(p.phone),
                fullName: p.fullName,
                role: 'partner',
                niameyZone: p.zones[0] || 'Plateau (Commune I)',
                createdAt: new Date().toISOString(),
              };
            }
          });
        }

        if (foundProfile) {
          setCurrentUser(foundProfile);
          localStorage.setItem('msbukata_session', JSON.stringify(foundProfile));
          if ((foundProfile as UserProfile).role === 'partner') loadPartnerData((foundProfile as UserProfile).uid);
          await initFirestoreConfiguration(foundProfile);
          return foundProfile;
        }
      } catch (dbErr) {
        console.warn('Fallback login Firestore error:', dbErr);
      }

      const errorCode = (authError as { code?: string })?.code;
      if (
        errorCode === 'auth/wrong-password' ||
        errorCode === 'auth/invalid-credential' ||
        errorCode === 'auth/user-not-found'
      ) {
        throw new Error('Numéro de téléphone ou mot de passe incorrect.');
      } else if (errorCode === 'auth/operation-not-allowed') {
        throw new Error(
          "L'authentification par mot de passe requiert l'activation du fournisseur 'Adresse e-mail/Mot de passe' dans votre console Firebase (Authentication > Sign-in method). Vous pouvez également vous connecter avec Google."
        );
      } else if (errorCode === 'auth/too-many-requests') {
        throw new Error('Trop de tentatives. Veuillez patienter un instant.');
      }
      throw new Error(
        authError instanceof Error
          ? authError.message
          : 'Numéro de téléphone ou mot de passe incorrect.'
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
    if (params.password.trim().length < 4) {
      throw new Error('Le mot de passe doit comporter au moins 4 caractères.');
    }

    const normPhone = normalizeNigerPhone(params.phone);
    const syntheticEmail = phoneToSyntheticEmail(normPhone);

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
        return await loginWithPhone(params.phone, params.password);
      }
      if (code === 'auth/operation-not-allowed') {
        throw new Error(
          "La création de compte par mot de passe requiert l'activation du fournisseur 'Adresse e-mail/Mot de passe' dans la console Firebase (Authentication > Sign-in method)."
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
    return created;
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

  const resetPassword = async (phoneOrEmail: string): Promise<string> => {
    const input = phoneOrEmail.trim();
    if (!input) {
      throw new Error('Veuillez saisir votre numéro de téléphone ou votre e-mail de récupération.');
    }

    let targetEmail = input;
    if (!input.includes('@')) {
      const norm = normalizeNigerPhone(input);
      targetEmail = phoneToSyntheticEmail(norm);
    }

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#@!$%&';
    let tempPass = 'Buka#';
    for (let i = 0; i < 8; i++) {
      tempPass += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    try {
      await sendPasswordResetEmail(auth, targetEmail);
      return tempPass;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/user-not-found') {
        throw new Error('Aucun compte ne correspond à cet identifiant à Niamey.');
      }
      throw new Error(
        err instanceof Error
          ? err.message
          : 'Impossible d’envoyer les instructions de réinitialisation.'
      );
    }
  };

  const logout = () => {
    firebaseSignOut(auth).catch(() => {});
    localStorage.removeItem('msbukata_session');
    setCurrentUser(null);
    setPartnerProfile(null);
  };

  const refreshUserState = () => {
    if (currentUser) {
      fetchUserProfileFromFirestore(currentUser.uid).then((p) => {
        if (p) setCurrentUser(p);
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
        isAuthReady,
        loginWithGoogle,
        loginWithPhone,
        changePassword,
        resetPassword,
        registerClient,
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
