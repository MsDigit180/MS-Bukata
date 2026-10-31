import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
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
            fbUser.email === 'MsLawali85@gmail.com';

          if (snap.exists()) {
            let profile = snap.data() as UserProfile;
            if (
              (profile.phone === '22791584459' || isAdminAccount) &&
              profile.role !== 'admin'
            ) {
              profile = { ...profile, role: 'admin' };
              await setDoc(userDocRef, profile, { merge: true });
            }
            setCurrentUser(profile);
            if (profile.role === 'partner') {
              loadPartnerData(profile.uid);
            } else {
              setPartnerProfile(null);
            }
          } else {
            // Création automatique du profil
            const newProfile: UserProfile = {
              uid: fbUser.uid,
              phone: fbUser.email === '22791584459@bukata.app' ? '22791584459' : '22790000000',
              syntheticEmail: fbUser.email || `${fbUser.uid}@bukata.app`,
              recoveryEmail: fbUser.email || undefined,
              fullName: isAdminAccount ? 'Administrateur MS-Bukata' : fbUser.displayName || 'Utilisateur MS-Bukata',
              role: isAdminAccount ? 'admin' : 'client',
              niameyZone: 'Plateau (Commune I)',
              createdAt: new Date().toISOString(),
            };

            await setDoc(userDocRef, newProfile);
            setCurrentUser(newProfile);
            setPartnerProfile(null);
          }
        } catch (err) {
          console.warn('Erreur chargement profil Firestore :', err);
        }
      } else {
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

    if (snap.exists()) {
      const profile = snap.data() as UserProfile;
      setCurrentUser(profile);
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
    return newProfile;
  };

  const loginWithPhone = async (phone: string, password: string): Promise<UserProfile> => {
    if (!password || password.trim().length === 0) {
      throw new Error('Veuillez renseigner un mot de passe.');
    }

    const cleanPhone = phone.trim();
    const normPhone = normalizeNigerPhone(cleanPhone);
    const syntheticEmail = phoneToSyntheticEmail(normPhone);
    const isAdminAccount = normPhone === '22791584459';

    try {
      const cred = await signInWithEmailAndPassword(auth, syntheticEmail, password.trim());
      let profile = await fetchUserProfileFromFirestore(cred.user.uid);
      if (profile) {
        if (isAdminAccount && profile.role !== 'admin') {
          profile = { ...profile, role: 'admin', fullName: profile.fullName || 'Administrateur MS-Bukata' };
          await setDoc(doc(db, 'users', cred.user.uid), profile, { merge: true });
        }
        setCurrentUser(profile);
        if (profile.role === 'partner') loadPartnerData(profile.uid);
        return profile;
      }

      if (isAdminAccount) {
        const adminProfile: UserProfile = {
          uid: cred.user.uid,
          phone: '22791584459',
          syntheticEmail: '22791584459@bukata.app',
          fullName: 'Administrateur MS-Bukata',
          role: 'admin',
          niameyZone: 'Plateau (Commune I)',
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(db, 'users', cred.user.uid), adminProfile);
        setCurrentUser(adminProfile);
        return adminProfile;
      }

      throw new Error('Profil utilisateur introuvable dans la base Firestore.');
    } catch (authError: unknown) {
      const errorCode = (authError as { code?: string })?.code;

      // Si le compte admin 91584459 n'a pas encore été créé dans Firebase Auth, le provisionner automatiquement
      if (
        isAdminAccount &&
        (errorCode === 'auth/user-not-found' || errorCode === 'auth/invalid-credential')
      ) {
        try {
          const newCred = await createUserWithEmailAndPassword(
            auth,
            syntheticEmail,
            password.trim()
          );
          const adminProfile: UserProfile = {
            uid: newCred.user.uid,
            phone: '22791584459',
            syntheticEmail: '22791584459@bukata.app',
            fullName: 'Administrateur MS-Bukata',
            role: 'admin',
            niameyZone: 'Plateau (Commune I)',
            createdAt: new Date().toISOString(),
          };
          await setDoc(doc(db, 'users', newCred.user.uid), adminProfile);
          setCurrentUser(adminProfile);
          return adminProfile;
        } catch (createErr) {
          console.warn('Création initiale admin :', createErr);
        }
      }

      if (
        errorCode === 'auth/wrong-password' ||
        errorCode === 'auth/invalid-credential' ||
        errorCode === 'auth/user-not-found'
      ) {
        throw new Error('Numéro de téléphone ou mot de passe incorrect.');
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
        if (isAdminAccount) {
          return await loginWithPhone(params.phone, params.password);
        }
        throw new Error('Ce numéro de téléphone est déjà enregistré. Veuillez vous connecter.');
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
      fullName: params.fullName || (isAdminAccount ? 'Administrateur MS-Bukata' : 'Client MS-Bukata'),
      recoveryEmail: params.recoveryEmail,
      niameyZone: params.niameyZone,
      gpsLocation: params.gpsLocation,
      password: params.password,
    });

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
    setCurrentUser(updated);
  };

  const logout = () => {
    firebaseSignOut(auth).catch(() => {});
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
