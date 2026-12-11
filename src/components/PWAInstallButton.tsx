import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ variant?: 'light' | 'header' }> = ({
  variant = 'light',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={async () => {
          if (isInstallable) {
            await install();
          } else {
            setShowModal(true);
          }
        }}
        title="Installer l’application"
        aria-label="Installer l’application"
        className={
          variant === 'header'
            ? 'min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer'
            : 'min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 rounded-xl hover:bg-[#F2F6FA] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download
          className={`w-3.5 h-3.5 shrink-0 ${
            variant === 'header' ? 'text-white' : 'text-[#0C74C9]'
          }`}
        />
        <span className={variant === 'header' ? 'hidden xl:inline' : ''}>
          Installer l’application
        </span>
      </button>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 border border-slate-200 shadow-xl text-[#1E293B]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#0C74C9]" />
                <h3 className="font-display text-base font-bold text-[#1E293B]">
                  Installer MS-Bukata
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-[#64748B] leading-relaxed">
              <p>
                MS-Bukata est une <strong className="text-[#1E293B]">Progressive Web App (PWA)</strong> optimisée pour les réseaux de Niamey.
              </p>
              {isIOS ? (
                <div className="p-3.5 rounded-xl bg-[#F2F6FA] border border-slate-200/70 space-y-1.5">
                  <p className="font-semibold text-[#1E293B]">Sur iPhone / Safari :</p>
                  <p>1. Appuyez sur l’icône <strong>Partager</strong>.</p>
                  <p>2. Choisissez <strong>Sur l’écran d’accueil</strong>.</p>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#F2F6FA] border border-slate-200/70 space-y-1.5">
                  <p className="font-semibold text-[#1E293B]">Sur Android / Chrome :</p>
                  <p>1. Ouvrez le menu (<strong>⋮</strong>).</p>
                  <p>2. Appuyez sur <strong>Installer l’application</strong>.</p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[44px] px-5 py-2 text-xs font-bold text-white bg-[#0C74C9] hover:bg-[#0072CE] rounded-xl transition-colors cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode hors-ligne actif — Données en cache</span>
    </div>
  );
};
