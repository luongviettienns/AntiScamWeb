import React from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';

export default function AuthLayout() {
  const { token } = useAuthStore();

  // Nếu đã đăng nhập, redirect về Chat
  if (token) {
    return <Navigate to="/chat" replace />;
  }

  return <Outlet />;
}
