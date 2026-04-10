import React, { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';

interface Props {
  children: ReactNode;
  requireAdmin?: boolean;
}

export default function AuthGuard({ children, requireAdmin = false }: Props) {
  const { token, user, isHydrated } = useAuthStore();
  const location = useLocation();

  if (!isHydrated) {
    return null;
  }

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireAdmin && user && user.role !== 'ADMIN') {
    return <Navigate to="/chat" replace />;
  }

  return <>{children}</>;
}
