import React from 'react';
import { Outlet, Navigate, Link, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import Header from '../components/Header';

export default function AdminLayout() {
  const { user } = useAuthStore();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== 'ADMIN') {
    return <Navigate to="/" replace />;
  }

  const NavLink = ({ to, children }: { to: string, children: React.ReactNode }) => {
    const isActive = location.pathname.startsWith(to);
    return (
      <Link 
        to={to} 
        className={`block px-4 py-2 rounded-md text-sm font-medium transition-colors ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-muted-foreground'}`}
      >
        {children}
      </Link>
    );
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground transition-colors duration-300">
      <Header activeView="admin" onChangeView={() => {}} isAdmin={true} currentUser={user} />
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar Admin Layout */}
        <aside className="w-64 border-r bg-muted/20 p-4 hidden md:block shrink-0">
          <nav className="space-y-2">
            <div className="font-semibold px-4 py-2 text-sm text-muted-foreground uppercase tracking-wider mb-2">
              Quản trị viên
            </div>
            <NavLink to="/admin/dashboard">Tổng quan</NavLink>
            <NavLink to="/admin/reports">Báo cáo Mới</NavLink>
            <NavLink to="/admin/knowledge">Knowledge Base</NavLink>
            <NavLink to="/admin/benchmark">Hiệu suất Mô hình</NavLink>
            <NavLink to="/admin/settings">Cấu hình AI</NavLink>
          </nav>
        </aside>
        <main className="flex-1 overflow-auto bg-gray-50/50 dark:bg-gray-950/20 w-full relative">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
