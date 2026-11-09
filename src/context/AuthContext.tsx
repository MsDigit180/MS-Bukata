import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInAnonymously,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  fetchUserProfileFromFirestore,
  getPartnerById,
  initFirestoreConfiguration,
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
    // 1. Initialiser la connexion et synchroniser la configuration Firestore si nécessaire
    testConnection().then(() => initFirestoreConfiguration());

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
          const isAdminAccount =
            fbUser.email === '22791584459@bukata.app' ||
            fbUser.email === 'admin.91584459.secure@bukata.app' ||
            fbUser.email === 'MsLawali85@gmail.com' ||
            fbUser.uid === 'admin-fallback-91584459';

          let profile: UserProfile;
          if (snap.exists()) {
            profile = snap.data() as UserProfile;
            if (
              (profile.phone === '22791584459' || isAdminAccount) &&
              profile.role !== 'admin'
            ) {
              profile = { ...profile, role: 'admin' };
              await setDoc(userDocRef, profile, { merge: true });
            }
          } else {
            // Création automatique du profil
            profile = {
              uid: fbUser.uid,
              phone: isAdminAccount ? '22791584459' : (fbUser.phoneNumber || '22790000000'),
              syntheticEmail: fbUser.email || `${fbUser.uid}@bukata.app`,
              recoveryEmail: fbUser.email || undefined,
              fullName: isAdminAccount ? 'Administrateur MS-Bukata' : (fbUser.displayName || 'Utilisateur MS-Bukata'),
              role: isAdminAccount ? 'admin' : 'client',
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
          if (profile.role === 'partner') {
            loadPartnerData(profile.uid);
          } else {
            setPartnerProfile(null);
          }
        } catch (err) {
          console.warn('Erreur chargement profil Firestore :', err);
        }
      } else {
        // Si aucun utilisateur Firebase Auth n'est connecté, vérifier s'il existe une session locale active
        const localSession = localStorage.getItem('msbukata_session');
        if (localSession) {
          try {
            const parsed = JSON.parse(localSession) as UserProfile;
            if (parsed && parsed.phone) {
              setCurrentUser(parsed);
              if (parsed.role === 'partner') {
                loadPartnerData(parsed.uid);
              }
            } else {
              setCurrentUser(null);
              setPartnerProfile(null);
            }
          } catch {
            setCurrentUser(null);
            setPartnerProfile(null);
          }
        } else {
          setCurrentUser(null);
          setPartnerProfile(null);
        }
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

    if (snap.exists()) {
      const profile = snap.data() as UserProfile;
      setCurrentUser(profile);
      localStorage.setItem('msbukata_session', JSON.stringify(profile));
      if (profile.role === 'partner') loadPartnerData(profile.uid);
      return profile;
    }

    const newProfile: UserProfile = {
      uid: cred.user.uid,
      phone: '22790000000',
      syntheticEmail: cred.user.email || `${cred.user.uid}@bukata.app`,
      recoveryEmail: cred.user.email || undefined,
      fullName: cred.user.displayName || 'Client Google',
      role: 'client',
      niameyZone: 'Plateau (Commune I)',
      createdAt: new Date().toISOString(),
    };

    await setDoc(userDocRef, newProfile);
    setCurrentUser(newProfile);
    localStorage.setItem('msbukata_session', JSON.stringify(newProfile));
    return newProfile;
  };

  const loginWithPhone = async (phone: string, password: string): Promise<UserProfile> => {
    if (!password || password.trim().length === 0) {
      throw new Error('Veuillez renseigner un mot de passe.');
    }

    const cleanPhone = phone.trim();
    const normPhone = normalizeNigerPhone(cleanPhone);
    const isAdminAccount = normPhone === '22791584459';

    // Cas Administrateur dédié (Numéro : 91584459 / Mot de passe : 100111)
    if (isAdminAccount) {
      const storedAdminPassword = localStorage.getItem('msbukata_admin_pass') || '100111';
      if (password.trim() !== storedAdminPassword) {
        throw new Error('Numéro de téléphone ou mot de passe incorrect.');
      }

      const adminAuthEmail = '22791584459@bukata.app';
      let authUid = 'admin-fallback-91584459';

      // 1. Tenter la connexion / création sur Firebase Auth pour synchronisation cloud
      try {
        const cred = await signInWithEmailAndPassword(auth, adminAuthEmail, password.trim());
        authUid = cred.user.uid;
      } catch (authErr: unknown) {
        const code = (authErr as { code?: string })?.code;
        if (
          code === 'auth/user-not-found' ||
          code === 'auth/invalid-credential' ||
          code === 'auth/invalid-email'
        ) {
          try {
            const newCred = await createUserWithEmailAndPassword(auth, adminAuthEmail, password.trim());
            authUid = newCred.user.uid;
          } catch (createErr) {
            console.warn('Info création compte Firebase Auth :', createErr);
          }
        } else if (code === 'auth/operation-not-allowed') {
          console.info(
            "Firebase Auth Email/Password requiert l'activation dans la console Firebase. Session locale administrateur active."
          );
        } else {
          console.warn('Info Firebase Auth admin :', authErr);
        }
      }

      // 2. Préparer le profil administrateur
      let profile: UserProfile = {
        uid: authUid,
        phone: '22791584459',
        syntheticEmail: adminAuthEmail,
        recoveryEmail: 'MsLawali85@gmail.com',
        fullName: 'Administrateur MS-Bukata',
        role: 'admin',
        niameyZone: 'Plateau (Commune I)',
        createdAt: new Date().toISOString(),
      };

      // 3. Synchroniser avec Firestore si disponible
      try {
        const userDocRef = doc(db, 'users', authUid);
        const snap = await getDoc(userDocRef);
        if (snap.exists()) {
          profile = { ...(snap.data() as UserProfile), role: 'admin', phone: '22791584459' };
        } else {
          await setDoc(userDocRef, profile, { merge: true });
        }
      } catch (fsErr) {
        console.warn('Info synchronisation Firestore profil admin :', fsErr);
      }

      // 4. Mémoriser la session locale persistante
      localStorage.setItem('msbukata_session', JSON.stringify(profile));
      localStorage.setItem('msbukata_admin_pass', storedAdminPassword);
      setCurrentUser(profile);
      setPartnerProfile(null);
      return profile;
    }

    // Utilisateurs clients et partenaires standard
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
      throw new Error('Profil utilisateur introuvable dans la base Firestore.');
    } catch (authError: unknown) {
      const errorCode = (authError as { code?: string })?.code;
      if (
        errorCode === 'auth/wrong-password' ||
        errorCode === 'auth/invalid-credential' ||
        errorCode === 'auth/user-not-found'
      ) {
        throw new Error('Numéro de téléphone ou mot de passe incorrect.');
      } else if (errorCode === 'auth/operation-not-allowed') {
        throw new Error(
          "L'authentification par numéro/mot de passe requiert l'activation du fournisseur 'Adresse e-mail/Mot de passe' dans la console Firebase."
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
    const isAdminAccount = normPhone === '22791584459';

    if (isAdminAccount) {
      return await loginWithPhone(params.phone, params.password);
    }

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
        // Si Firebase Email/Password n'est pas encore actif en console, créer un uid local
        uid = `client-${normPhone}`;
      } else {
        throw new Error(
          authErr instanceof Error
            ? authErr.message
            : 'Erreur lors de la création de votre compte sécurisé.'
        );
      }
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

    if (currentUser.phone === '22791584459') {
      const currentPass = localStorage.getItem('msbukata_admin_pass') || '100111';
      if (oldPassword.trim() !== currentPass) {
        throw new Error("L'ancien mot de passe actuel est incorrect.");
      }
      localStorage.setItem('msbukata_admin_pass', newPassword.trim());
    }

    const updated = await updateUserPassword({
      uid: currentUser.uid,
      oldPassword,
      newPassword,
    });
    localStorage.setItem('msbukata_session', JSON.stringify(updated));
    setCurrentUser(updated);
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
