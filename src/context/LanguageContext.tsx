import React, { createContext, useContext, useState, useEffect } from 'react';

export type Language = 'fr' | 'en' | 'ha';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const translations: Record<Language, Record<string, string>> = {
  fr: {
    app_title: 'MS-Bukata Niamey',
    home: 'Accueil',
    services: 'Nos services ou filières',
    architecture: 'Architecture',
    login: 'Connexion / Inscription',
    client_space: 'Espace Client',
    partner_space: 'Espace Partenaire',
    admin_space: 'Espace Admin',
    logout: 'Déconnexion',
    search_placeholder: 'Rechercher une prestation...',
    footer_tagline: 'Plateforme officielle de mise en relation et de validation des prestations à Niamey, Niger.',
    rights_reserved: 'Tous droits réservés.',
    faq_title: 'Foire Aux Questions (FAQ)',
    faq_subtitle: 'Propulsé par Gemini · Tout savoir sur MS-Bukata et les partenaires agréés',
    ask_ai_question: 'Posez votre question sur MS-Bukata...',
    submit: 'Envoyer',
    cancel: 'Annuler',
    close: 'Fermer',
    connect: 'Se connecter',
    register: "Créer un compte",
    dark_mode: 'Mode Sombre',
    light_mode: 'Mode Clair',
  },
  en: {
    app_title: 'MS-Bukata Niamey',
    home: 'Home',
    services: 'Our Services & Sectors',
    architecture: 'Architecture',
    login: 'Login / Register',
    client_space: 'Client Space',
    partner_space: 'Partner Space',
    admin_space: 'Admin Space',
    logout: 'Logout',
    search_placeholder: 'Search for a service...',
    footer_tagline: 'Official platform for connecting and validating services in Niamey, Niger.',
    rights_reserved: 'All rights reserved.',
    faq_title: 'Frequently Asked Questions (FAQ)',
    faq_subtitle: 'Powered by Gemini · Everything about MS-Bukata and verified partners',
    ask_ai_question: 'Ask your question about MS-Bukata...',
    submit: 'Submit',
    cancel: 'Cancel',
    close: 'Close',
    connect: 'Sign In',
    register: 'Create Account',
    dark_mode: 'Dark Mode',
    light_mode: 'Light Mode',
  },
  ha: {
    app_title: 'MS-Bukata Niamey',
    home: 'Babban Gida',
    services: 'Ayyukanmu da Sashe',
    architecture: 'Tsarin Gine-gine',
    login: 'Shiga / Rijista',
    client_space: 'Wurin Abokin Ciniki',
    partner_space: 'Wurin Abokin Aiki',
    admin_space: 'Wurin Mai Gudanarwa',
    logout: 'Fita',
    search_placeholder: 'Nemi sabis...',
    footer_tagline: 'Babban dandalin hada-hadar da tabbatar da ayyuka a Yamai, Nijar.',
    rights_reserved: 'Dukkan haƙƙoƙi suna kariya.',
    faq_title: 'Tambayoyi da Amsoshi (FAQ)',
    faq_subtitle: 'Wanda Gemini ke tallafawa · San komai game da MS-Bukata da abokan aiki',
    ask_ai_question: 'Yi tambayarka game da MS-Bukata...',
    submit: 'Aika',
    cancel: 'Soke',
    close: 'Rufe',
    connect: 'Shiga',
    register: 'Buɗe Asusun',
    dark_mode: 'Yanayin Duhu',
    light_mode: 'Yanayin Haske',
  },
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('msbukata_lang');
    if (saved === 'en' || saved === 'ha' || saved === 'fr') return saved;
    return 'fr';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('msbukata_lang', lang);
  };

  const t = (key: string): string => {
    const dict = translations[language] || translations.fr;
    return dict[key] || translations.fr[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
