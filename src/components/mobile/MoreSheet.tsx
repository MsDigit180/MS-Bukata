import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase,
  CalendarCheck2,
  ChevronDown,
  Download,
  FileText,
  Globe,
  Heart,
  HelpCircle,
  Inbox,
  Info,
  MapPin,
  Settings,
  Shield,
  ShieldCheck,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { MoreSectionId, useAppStore } from '../../context/AppStoreContext';
import { useAuth } from '../../context/AuthContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface MoreEntry {
  id: string;
  label: string;
  icon: React.ReactNode;
  bgClass: string;
  onClick: () => void;
}

export const MoreSheet: React.FC = () => {
  const {
    isMoreOpen,
    setIsMoreOpen,
    setActiveTab,
    setBookingsSubTab,
    setActiveMoreSection,
    setIsLocationPickerOpen,
    showToast,
  } = useAppStore();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { isInstallable, install } = usePWAInstall();
  const [page, setPage] = useState<0 | 1>(0);

  if (!isMoreOpen) return null;

  const openSection = (section: MoreSectionId) => {
    setIsMoreOpen(false);
    setActiveMoreSection(section);
  };

  // Page 1 : Les 12 entrées exactes demandées (3 lignes × 4 colonnes)
  const page1Items: MoreEntry[] = [
    // Ligne 1
    {
      id: 'profil',
      label: 'Profil',
      icon: <User className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('profil'),
    },
    {
      id: 'inbox',
      label: 'Boîte de réception',
      icon: <Inbox className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('inbox'),
    },
    {
      id: 'langue',
      label: 'Langue',
      icon: <Globe className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('langue'),
    },
    {
      id: 'parametres',
      label: 'Paramètres',
      icon: <Settings className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('parametres'),
    },
    // Ligne 2
    {
      id: 'reservations',
      label: 'Réservations',
      icon: <CalendarCheck2 className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => {
        setIsMoreOpen(false);
        setActiveTab('reservations');
        setBookingsSubTab('historique');
        navigate('/reservations');
      },
    },
    {
      id: 'coupons',
      label: 'Coupons',
      icon: <Ticket className="w-5 h-5 text-[#FF9800]" />,
      bgClass: 'bg-[#FFF5E6]',
      onClick: () => openSection('coupons'),
    },
    {
      id: 'favoris',
      label: 'Mes Favoris',
      icon: <Heart className="w-5 h-5 text-rose-500" />,
      bgClass: 'bg-rose-50',
      onClick: () => openSection('favoris'),
    },
    {
      id: 'zone',
      label: 'Zone de service',
      icon: <MapPin className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => {
        setIsMoreOpen(false);
        setIsLocationPickerOpen(true);
      },
    },
    // Ligne 3
    {
      id: 'about',
      label: 'À propos de nous',
      icon: <Info className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('about'),
    },
    {
      id: 'support',
      label: 'Aide et support',
      icon: <HelpCircle className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('support'),
    },
    {
      id: 'privacy',
      label: 'Politique de confidentialité',
      icon: <Shield className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('privacy'),
    },
    {
      id: 'terms',
      label: 'Conditions générales',
      icon: <FileText className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => openSection('terms'),
    },
  ];

  // Page 2 : Accès PWA & Espaces professionnels
  const page2Items: MoreEntry[] = [
    {
      id: 'install_pwa',
      label: 'Installer l’app',
      icon: <Download className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: async () => {
        if (isInstallable) {
          await install();
          setIsMoreOpen(false);
        } else {
          openSection('parametres');
          showToast('Consultez le guide d’installation PWA ci-dessous');
        }
      },
    },
    {
      id: 'partenaire',
      label: 'Espace Partenaire',
      icon: <Briefcase className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => {
        setIsMoreOpen(false);
        if (currentUser?.role === 'partner') {
          navigate('/partenaire');
        } else {
          navigate('/connexion', {
            state: {
              accountType: 'partner',
              mode: currentUser?.role === 'client' ? 'register' : undefined,
            },
          });
        }
      },
    },
    {
      id: 'catalogue',
      label: 'Catalogue Pro',
      icon: <ShieldCheck className="w-5 h-5 text-[#0C74C9]" />,
      bgClass: 'bg-[#EBF4FF]',
      onClick: () => {
        setIsMoreOpen(false);
        navigate('/services');
      },
    },
    {
      id: 'admin',
      label: 'Administration',
      icon: <Settings className="w-5 h-5 text-[#1E293B]" />,
      bgClass: 'bg-slate-100',
      onClick: () => {
        setIsMoreOpen(false);
        navigate('/admin');
      },
    },
  ];

  const items = page === 0 ? page1Items : page2Items;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end lg:items-center lg:justify-center lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Menu Plus d'options"
    >
      {/* Fond sombre semi-transparent */}
      <div
        onClick={() => setIsMoreOpen(false)}
        className="absolute inset-0 bg-slate-900/55 backdrop-blur-[2px]"
      />

      {/* Feuille blanche : Bottom sheet sur mobile/tablette, modale centrée sur ordinateur */}
      <div className="relative z-10 bg-white rounded-t-[28px] lg:rounded-3xl lg:w-full lg:max-w-xl px-4 sm:px-6 pt-2 lg:pt-5 pb-6 shadow-[0_-10px_40px_rgba(15,23,42,0.22)] lg:shadow-2xl">
        {/* Chevron bleu centré pour fermer (Mobile & Tablette) */}
        <div className="flex lg:hidden justify-center pb-2">
          <button
            type="button"
            onClick={() => setIsMoreOpen(false)}
            aria-label="Fermer le menu Plus"
            className="min-h-[36px] min-w-[64px] flex items-center justify-center rounded-full hover:bg-[#F2F6FA] text-[#0C74C9] cursor-pointer transition-colors"
          >
            <ChevronDown className="w-6 h-6 stroke-[2.5]" />
          </button>
        </div>

        {/* En-tête avec bouton fermer (Ordinateur >= 1024px) */}
        <div className="hidden lg:flex items-center justify-between pb-3 mb-2 border-b border-slate-100">
          <h2 className="font-display text-base font-bold text-[#1E293B]">
            Plus d’options
          </h2>
          <button
            type="button"
            onClick={() => setIsMoreOpen(false)}
            aria-label="Fermer le menu Plus"
            className="w-9 h-9 rounded-full bg-[#F2F6FA] hover:bg-slate-200 text-[#64748B] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grille 4 colonnes × 3 lignes */}
        <div className="grid grid-cols-4 gap-x-2 sm:gap-x-4 gap-y-4 sm:gap-y-5 py-2 min-h-[268px] content-start">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="flex flex-col items-center gap-1.5 group cursor-pointer focus:outline-none min-w-0"
            >
              <div
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl ${item.bgClass} flex items-center justify-center group-hover:scale-95 transition-transform`}
              >
                {item.icon}
              </div>
              <span className="text-[11px] sm:text-xs font-medium text-[#1E293B] text-center leading-tight line-clamp-2 px-0.5 w-full break-words">
                {item.label}
              </span>
            </button>
          ))}
        </div>

        {/* Pagination par points */}
        <div className="flex items-center justify-center gap-1.5 pt-3 pb-3">
          {[0, 1].map((idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setPage(idx as 0 | 1)}
              aria-label={`Page ${idx + 1}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                page === idx ? 'w-5 bg-[#0C74C9]' : 'w-2 bg-slate-300'
              }`}
            />
          ))}
        </div>

        {/* Mention version centrée en bleu */}
        <div className="text-center text-xs font-semibold text-[#0C74C9]">
          Version de l’application : 3.2
        </div>
      </div>
    </div>
  );
};
