import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/models';

interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles: UserRole[];
}

/**
 * RoleGuard : protège les espaces client, partenaire et admin.
 * Si l'utilisateur n'est pas connecté ou ne possède pas le rôle requis,
 * il est silencieusement redirigé sans révéler l'existence ou la structure interne.
 */
export const RoleGuard: React.FC<RoleGuardProps> = ({ children, allowedRoles }) => {
  const { currentUser } = useAuth();
  const location = useLocation();

  if (!currentUser) {
    // Non authentifié : redirection vers la page de connexion unique en préservant l'intention
    return (
      <Navigate
        to="/connexion"
        state={{ from: location.pathname + location.search }}
        replace
      />
    );
  }

  if (!allowedRoles.includes(currentUser.role)) {
    // Rôle non autorisé : redirection furtive sans message révélateur
    if (currentUser.role === 'client') return <Navigate to="/client" replace />;
    if (currentUser.role === 'partner') return <Navigate to="/partenaire" replace />;
    if (currentUser.role === 'admin') return <Navigate to="/admin" replace />;
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
