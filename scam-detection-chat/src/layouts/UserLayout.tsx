import React, { useEffect, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import {
  ShieldAlert, Moon, Sun, LogOut, User, ChevronDown,
  MessageSquare, FileWarning, LayoutDashboard
} from 'lucide-react';
import { getMe, logout } from '../services/api';
import { toast } from 'sonner';

function getPreferredDark() {
  const stored = localStorage.getItem('theme');
  if (stored === 'dark') return true;
  if (stored === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function UserLayout() {
  const { user, token } = useAuthStore();
  const navigate = useNavigate();
  const [isDark, setIsDark] = useState(getPreferredDark);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    if (token && !user) {
      getMe().catch(() => {});
    }
  }, [token, user]);

  const toggleDark = () => {
    setIsDark(v => {
      const next = !v;
      localStorage.setItem('theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Đã đăng xuất thành công');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Đăng xuất thất bại');
    } finally {
      navigate('/login');
    }
  };

  const navItems = [
    { to: '/chat', label: 'Phân tích Chat', icon: MessageSquare },
    { to: '/reports', label: 'Báo cáo của tôi', icon: FileWarning },
  ];

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* ── Header ── */}
      <header className="z-20 h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm flex items-center px-4 gap-4">
        {/* Brand */}
        <NavLink to="/chat" className="flex items-center gap-2 shrink-0 group">
          <div className="w-8 h-8 rounded-lg bg-rose-600 flex items-center justify-center shadow-inner shadow-rose-800/30 group-hover:scale-105 transition-transform">
            <ShieldAlert className="w-4.5 h-4.5 text-white" />
          </div>
          <div className="hidden sm:block">
            <p className="text-sm font-bold leading-none text-rose-600 dark:text-rose-500">AntiScam AI</p>
            <p className="text-[10px] text-slate-400 leading-none mt-0.5">Hệ thống phân tích lừa đảo</p>
          </div>
        </NavLink>

        {/* Nav */}
        <nav className="flex items-center gap-1 flex-1 overflow-x-auto">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline">{label}</span>
            </NavLink>
          ))}
          {user?.role === 'ADMIN' && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`
              }
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline">Admin</span>
            </NavLink>
          )}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={toggleDark}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500"
            aria-label="Chuyển chế độ sáng/tối"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* User dropdown */}
          <div className="relative">
            <button
              onClick={() => setDropdownOpen(v => !v)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <div className="w-6 h-6 rounded-full bg-rose-600 flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5 text-white" />
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold leading-none truncate max-w-[100px]">{user?.name || 'Người dùng'}</p>
                <span className={`text-[10px] font-bold uppercase tracking-wide ${user?.role === 'ADMIN' ? 'text-amber-600' : 'text-blue-600'}`}>
                  {user?.role || 'USER'}
                </span>
              </div>
              <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
            </button>

            {dropdownOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
                <div className="absolute right-0 top-full mt-1.5 z-20 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-semibold">{user?.name || 'Người dùng'}</p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                  </div>
                  <div className="p-1.5">
                    <NavLink
                      to="/profile"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      <User className="w-4 h-4" /> Hồ sơ cá nhân
                    </NavLink>
                    <NavLink
                      to="/reports"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      <FileWarning className="w-4 h-4" /> Báo cáo của tôi
                    </NavLink>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 transition-colors mt-0.5"
                    >
                      <LogOut className="w-4 h-4" /> Đăng xuất
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ── Main Content ── */}
      <main className="flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
