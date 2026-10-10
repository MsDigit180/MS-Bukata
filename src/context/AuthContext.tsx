import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  getAllUsers,
  getPartnerById,
  registerNewClientProfile,
  syncInitialDataToFirestore,
  updateUserPassword,
} from '../services/dataService';
import {
  auth,
  normalizeNigerPhone,
  phoneToSyntheticEmail,
  testConnection,
} from '../services/firebaseClient';
import { PartnerAggregatedStats, PartnerProfile, UserProfile } from '../types/models';

interface AuthContextValue {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  partnerProfile: (PartnerProfile & { stats: PartnerAggregatedStats }) | null;
  loginWithGoogle: () => Promise<UserProfile | null>;
  loginWithPhone: (phone: string, password: string) => Promise<UserProfile>;
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  loginAsDemoUser: (uid: string) => UserProfile;
  registerClient: (params: {
    phone: string;
    password: string;
    fullName: string;
    recoveryEmail?: string;
    niameyZone: string;
    gpsLocation?: { lat: number; lng: number };
  }) => Promise<UserProfile>;
  logout: () => void;
  switchDemoUser: (uid: string) => void;
  refreshUserState: () => void;
  availableDemoUsers: UserProfile[];
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ACTIVE_UID_KEY = 'ms_bukata_active_uid_v1';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<UserProfile[]>(() => getAllUsers());
  const [currentUid, setCurrentUid] = useState<string | null>(() => {
    return localStorage.getItem(ACTIVE_UID_KEY) || null;
  });
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  useEffect(() => {
    // Initial connection test & Firestore seed
    testConnection().then(() => syncInitialDataToFirestore());

    const unsubscribe = onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        // If logged in via Google (e.g. MsLawali85@gmail.com)
        const all = getAllUsers();
        const existing = all.find(
          (u) => u.uid === fbUser.uid || u.recoveryEmail === fbUser.email
        );
        if (existing) {
          setCurrentUid(existing.uid);
          localStorage.setItem(ACTIVE_UID_KEY, existing.uid);
        } else {
          // Add profile
          const isAdminUser = fbUser.email === 'MsLawali85@gmail.com';
          const newProfile: UserProfile = {
            uid: fbUser.uid,
            phone: '22790000000',
            syntheticEmail: fbUser.email || 'user@bukata.app',
            recoveryEmail: fbUser.email || undefined,
            fullName: fbUser.displayName || 'Utilisateur Google',
            role: isAdminUser ? 'admin' : 'client',
            createdAt: new Date().toISOString(),
          };
          users.push(newProfile);
          setUsers([...users]);
          setCurrentUid(newProfile.uid);
          localStorage.setItem(ACTIVE_UID_KEY, newProfile.uid);
        }
      }
    });

    const handleDbUpdate = () => {
      setUsers(getAllUsers());
    };
    window.addEventListener('bukata-db-updated', handleDbUpdate);

    return () => {
      unsubscribe();
      window.removeEventListener('bukata-db-updated', handleDbUpdate);
    };
  }, []);

  const currentUser = users.find((u) => u.uid === currentUid) || null;
  const partnerProfile =
    currentUser?.role === 'partner' ? getPartnerById(currentUser.uid) : null;

  const loginWithGoogle = async (): Promise<UserProfile | null> => {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const all = getAllUsers();
    return all.find((u) => u.uid === cred.user.uid || u.recoveryEmail === cred.user.email) || null;
  };

  const switchDemoUser = (uid: string) => {
    localStorage.setItem(ACTIVE_UID_KEY, uid);
    setCurrentUid(uid);
  };

  const loginAsDemoUser = (uid: string): UserProfile => {
    const all = getAllUsers();
    const matched = all.find((u) => u.uid === uid);
    if (!matched) throw new Error('Identifiants incorrects.');
    localStorage.setItem(ACTIVE_UID_KEY, matched.uid);
    setCurrentUid(matched.uid);
    return matched;
  };

  const loginWithPhone = async (phone: string, password: string): Promise<UserProfile> => {
    if (!password || password.trim().length === 0) {
      throw new Error('Identifiants incorrects.');
    }
    const cleanPhone = phone.trim();
    const rawDigits = cleanPhone.replace(/\D/g, '');
    const normPhone = normalizeNigerPhone(cleanPhone);
    const synthetic = phoneToSyntheticEmail(cleanPhone);

    const all = getAllUsers();
    const matched = all.find(
      (u) =>
        u.phone === normPhone ||
        u.phone === rawDigits ||
        (u.phone.startsWith('227') && u.phone.slice(3) === rawDigits) ||
        (rawDigits.startsWith('227') && u.phone === rawDigits.slice(3)) ||
        u.syntheticEmail === synthetic ||
        u.syntheticEmail === `${normPhone}@bukata.app`
    );
    if (!matched) {
      // Message générique sans révéler si le compte existe ou non
      throw new Error('Identifiants incorrects.');
    }

    const expectedPassword =
      matched.password || (matched.role === 'admin' ? '1234' : 'bukata2026');
    const isPasswordValid =
      password.trim() === expectedPassword ||
      (matched.role === 'admin' &&
        (expectedPassword === 'admin2026' || !matched.password) &&
        password.trim() === '1234');

    if (!isPasswordValid) {
      throw new Error('Identifiants incorrects.');
    }

    localStorage.setItem(ACTIVE_UID_KEY, matched.uid);
    setCurrentUid(matched.uid);
    return matched;
  };

  const changePassword = async (oldPassword: string, newPassword: string): Promise<void> => {
    if (!currentUser) throw new Error('Vous devez être connecté pour changer votre mot de passe.');
    const updated = await updateUserPassword({
      uid: currentUser.uid,
      oldPassword,
      newPassword,
    });
    setUsers(getAllUsers());
    setCurrentUid(updated.uid);
  };

  const registerClient = async (params: {
    phone: string;
    password: string;
    fullName: string;
    recoveryEmail?: string;
    niameyZone: string;
    gpsLocation?: { lat: number; lng: number };
  }): Promise<UserProfile> => {
    if (params.password.length < 4) {
      throw new Error('Le mot de passe doit comporter au moins 4 caractères.');
    }
    const created = registerNewClientProfile({
      phone: params.phone,
      fullName: params.fullName,
      recoveryEmail: params.recoveryEmail,
      niameyZone: params.niameyZone,
      gpsLocation: params.gpsLocation,
      password: params.password,
    });
    setUsers(getAllUsers());
    localStorage.setItem(ACTIVE_UID_KEY, created.uid);
    setCurrentUid(created.uid);
    return created;
  };

  const logout = () => {
    firebaseSignOut(auth).catch(() => {});
    localStorage.removeItem(ACTIVE_UID_KEY);
    setCurrentUid(null);
  };

  const refreshUserState = () => {
    setUsers(getAllUsers());
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        partnerProfile,
        loginWithGoogle,
        loginWithPhone,
        changePassword,
        loginAsDemoUser,
        registerClient,
        logout,
        switchDemoUser,
        refreshUserState,
        availableDemoUsers: users,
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
