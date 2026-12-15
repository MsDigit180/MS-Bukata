import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Home, RotateCcw, Search } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-4 py-12 text-center space-y-6">
      <div className="w-20 h-20 rounded-3xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-900 text-[#0C74C9] flex items-center justify-center shadow-sm">
        <AlertTriangle className="w-10 h-10" />
      </div>

      <div className="space-y-2 max-w-md">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Oups ! Page introuvable (404)
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          La page que vous recherchez sur MS-Bukata n’existe pas, a été déplacée ou l’adresse est incorrecte.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full max-w-xs">
        <button
          type="button"
          onClick={() => navigate('/', { replace: true })}
          className="w-full min-h-[44px] px-5 py-2.5 bg-[#0C74C9] hover:bg-[#0072CE] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
        >
          <Home className="w-4 h-4" />
          <span>Retour à l’accueil</span>
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="w-full min-h-[44px] px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-900 dark:text-slate-100 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Actualiser</span>
        </button>
      </div>
    </div>
  );
};
