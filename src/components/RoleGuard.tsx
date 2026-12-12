import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/models';
import { ForcePasswordChangeGate } from './ForcePasswordChangeGate';

interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles: UserRole[];
}

/**
 * RoleGuard : protège les espaces client, partenaire et admin.
 * Attend la restauration de la session Firebase avant de décider d'une redirection,
 * évitant toute éjection prématurée au rechargement de page.
 */
export const RoleGuard: React.FC<RoleGuardProps> = ({ children, allowedRoles }) => {
  const { currentUser, pendingTempReset, isAuthReady } = useAuth();
  const location = useLocation();

  // Attendre la fin de l'initialisation de la session Firebase
  if (!isAuthReady) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3 px-4">
        <div className="w-8 h-8 rounded-full border-2 border-[#0C74C9] border-t-transparent animate-spin"></div>
        <p className="text-xs text-[#64748B] font-medium">
          Restauration sécurisée de votre session...
        </p>
      </div>
    );
  }

  if (currentUser?.mustChangePassword === true || pendingTempReset !== null) {
    return <ForcePasswordChangeGate />;
  }

  if (!currentUser) {
    // Non authentifié : redirection vers la page de connexion avec préservation de l'intention
    return (
      <Navigate
        to="/connexion"
        state={{ from: location.pathname + location.search }}
        replace
      />
    );
  }

  if (!allowedRoles.includes(currentUser.role)) {
    // Rôle non autorisé : redirection appropriée
    if (currentUser.role === 'client') return <Navigate to="/client" replace />;
    if (currentUser.role === 'partner') return <Navigate to="/partenaire" replace />;
    if (currentUser.role === 'admin') return <Navigate to="/admin" replace />;
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
