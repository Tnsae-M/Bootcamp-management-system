import * as React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { getDashboardRoot } from '@/config/navigation';

export interface ProtectedRouteProps {
  children: React.ReactNode;
  /** If set, activeRole must match one of these roles (or be SUPER_ADMIN) */
  requiredRole?: string | string[];
}

const normalizeRole = (role?: string | null): string =>
  String(role || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');

export function hasRequiredRole(
  activeRole: string | null | undefined,
  requiredRole?: string | string[]
): boolean {
  if (!requiredRole) return true;
  const role = normalizeRole(activeRole);
  if (!role) return false;
  if (role === 'SUPER_ADMIN') return true;
  const allowed = (Array.isArray(requiredRole) ? requiredRole : [requiredRole]).map(normalizeRole);
  return allowed.includes(role);
}

function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const location = useLocation();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const activeRole = useAppSelector((s) => s.auth.activeRole);

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!hasRequiredRole(activeRole, requiredRole)) {
    return <Navigate to={getDashboardRoot(activeRole)} replace />;
  }

  return <>{children}</>;
}

export { ProtectedRoute };

