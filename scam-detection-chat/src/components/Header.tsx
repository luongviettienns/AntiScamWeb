import React, { useEffect, useState } from 'react';
import { ShieldAlert, Sun, Moon, LockKeyhole, UserCircle2 } from 'lucide-react';
import clsx from 'clsx';
import { useNavigate } from 'react-router-dom';

const getPreferredDarkMode = () => {
  if (typeof window === 'undefined') {
    return false;
  }

  const storedTheme = localStorage.getItem('theme');
  if (storedTheme === 'dark') {
    return true;
  }

  if (storedTheme === 'light') {
    return false;
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const Header = ({ activeView, onChangeView, isAdmin, currentUser }) => {
  const [isDark, setIsDark] = useState(getPreferredDarkMode);
  const navigate = useNavigate();

  const toggleDarkMode = () => {
    setIsDark((currentValue) => {
      const nextValue = !currentValue;
      document.documentElement.classList.toggle('dark', nextValue);
      localStorage.setItem('theme', nextValue ? 'dark' : 'light');
      return nextValue;
    });
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const navOptions = [
    { id: 'chat', label: 'Chat', path: '/chat' },
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', path: '/admin/dashboard' }] : []),
  ];

  return (
    <header className="h-16 flex items-center justify-between px-6 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shadow-sm z-10 transition-colors duration-300">
      <div className="flex items-center space-x-3">
        <div className="bg-red-500/10 p-2 rounded-xl">
          <ShieldAlert className="w-6 h-6 text-red-500" />
        </div>
        <div>
          <h1 className="text-xl font-bold bg-gradient-to-r from-red-600 to-red-400 bg-clip-text text-transparent">
            Hệ Thống Phân Tích Lừa Đảo
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Bảo vệ vững chắc an toàn số của bạn</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-300 md:flex">
          {isAdmin ? <LockKeyhole className="h-4 w-4 text-red-500" /> : <UserCircle2 className="h-4 w-4 text-blue-500" />}
          <span className="font-semibold">{currentUser?.name || 'Frontend Demo User'}</span>
          <span className={clsx(
            'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
            isAdmin
              ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-200'
              : 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-200',
          )}>
            {currentUser?.role || 'USER'}
          </span>
        </div>

        <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
          {navOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                onChangeView?.(option.id);
                navigate(option.path);
              }}
              className={clsx(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                activeView === option.id
                  ? 'bg-red-600 text-white'
                  : 'text-gray-600 dark:text-gray-300',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <button
          onClick={toggleDarkMode}
          className="p-2.5 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-gray-600 dark:text-gray-300"
          aria-label="Chuyển chế độ"
        >
          {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>
    </header>
  );
};

export default Header;
