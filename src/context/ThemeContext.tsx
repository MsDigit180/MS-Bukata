import React, { createContext, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export type ThemePreference = 'light' | 'dark';

interface ThemeContextValue {
  preference: ThemePreference;
  isDark: boolean;
  canToggleDark: boolean;
  toggleTheme: () => void;
  setPreference: (pref: ThemePreference) => void;
}

const STORAGE_KEY = 'msbukata_pro_theme';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const location = useLocation();

  const [preference, setPreferenceState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Le mode sombre est strictement réservé aux rôles Administrateur et Partenaire
  const isProRole = currentUser?.role === 'admin' || currentUser?.role === 'partner';
  const isProRoute =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/partenaire');

  const canToggleDark = isProRole;
  const isDark = isProRole && isProRoute && preference === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [isDark]);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignorer si stockage local indisponible
    }
  };

  const toggleTheme = () => {
    if (!canToggleDark) return;
    setPreference(preference === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider
      value={{
        preference,
        isDark,
        canToggleDark,
        toggleTheme,
        setPreference,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme doit être utilisé à l’intérieur de ThemeProvider');
  }
  return ctx;
}
