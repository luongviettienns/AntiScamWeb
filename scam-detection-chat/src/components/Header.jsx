import React, { useEffect, useState } from 'react';
import { ShieldAlert, Sun, Moon } from 'lucide-react';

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

const Header = ({ activeView, onChangeView }) => {
  const [isDark, setIsDark] = useState(getPreferredDarkMode);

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
        <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
          {[
            { id: 'chat', label: 'Chat' },
            { id: 'benchmark', label: 'Benchmark' },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => onChangeView(option.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeView === option.id
                  ? 'bg-red-600 text-white'
                  : 'text-gray-600 dark:text-gray-300'
              }`}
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
