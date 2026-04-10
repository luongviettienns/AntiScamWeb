import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ShieldAlert, Menu, X, Moon, Sun, LogOut, User, ChevronDown } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from 'sonner';
import { Outlet } from 'react-router-dom';
import { logout } from '../services/api';

function getPreferredDark() {
  const stored = localStorage.getItem('theme');
  if (stored === 'dark') return true;
  if (stored === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function PublicLayout() {
  const { token, user } = useAuthStore();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(getPreferredDark);
  const [scrolled, setScrolled] = useState(false);
  const [userDropdown, setUserDropdown] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
      navigate('/');
      setUserDropdown(false);
    }
  };

  // App page links (always shown)
  const appLinks = [
    { to: '/chat', label: 'Phân tích AI' },
    { to: '/reports', label: 'Gửi báo cáo' },
  ];

  const headerStyles = 'bg-white dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800/80 shadow-sm';

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* ── Navbar ── */}
      <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${headerStyles}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center gap-6">

          {/* Brand */}
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-8 h-8 rounded-xl bg-rose-600 flex items-center justify-center shadow-md shadow-rose-600/30 group-hover:shadow-rose-600/50 group-hover:scale-105 transition-all">
              <ShieldAlert className="w-4.5 h-4.5 text-white" />
            </div>
            <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
              AntiScam<span className="text-rose-600"> AI</span>
            </span>
          </Link>

          {/* Desktop nav — center */}
          <nav className="hidden md:flex items-center gap-0.5 flex-1">
            {/* App links */}
            {appLinks.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Right controls */}
          <div className="flex items-center gap-1.5 shrink-0 ml-auto md:ml-0">
            {/* Dark mode toggle */}
            <button
              onClick={toggleDark}
              aria-label="Chuyển theme"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Divider */}
            <div className="hidden md:block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

            {token ? (
              /* Logged-in: avatar dropdown */
              <div className="relative hidden md:block">
                <button
                  onClick={() => setUserDropdown(v => !v)}
                  className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
                >
                  <div className="w-6 h-6 rounded-full bg-rose-600 flex items-center justify-center">
                    <User className="w-3.5 h-3.5 text-white" />
                  </div>
                  <span className="text-xs font-semibold max-w-[110px] truncate text-slate-700 dark:text-slate-200">{user?.name || 'Tài khoản'}</span>
                  <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${userDropdown ? 'rotate-180' : ''}`} />
                </button>
                {userDropdown && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setUserDropdown(false)} />
                    <div className="absolute right-0 top-full mt-2 z-20 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
                        <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">{user?.name}</p>
                        <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                        {user?.role === 'ADMIN' && (
                          <span className="mt-1 inline-block text-[10px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 rounded">Quản trị viên</span>
                        )}
                      </div>
                      <div className="p-1.5 space-y-0.5">
                        <Link to="/chat" onClick={() => setUserDropdown(false)} className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors">
                          <ShieldAlert className="w-4 h-4 text-rose-500" /> Phân tích AI
                        </Link>
                        <Link to="/profile" onClick={() => setUserDropdown(false)} className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors">
                          <User className="w-4 h-4 text-slate-400" /> Hồ sơ cá nhân
                        </Link>
                        {user?.role === 'ADMIN' && (
                          <Link to="/admin" onClick={() => setUserDropdown(false)} className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-700 dark:text-amber-400 transition-colors">
                            <ShieldAlert className="w-4 h-4" /> Trang quản trị
                          </Link>
                        )}
                        <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />
                        <button onClick={handleLogout} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 transition-colors">
                          <LogOut className="w-4 h-4" /> Đăng xuất
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* Guest: auth buttons */
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-rose-600 text-white hover:bg-rose-700 shadow-sm hover:shadow-md hover:shadow-rose-600/25 transition-all"
                >
                  Bắt đầu miễn phí
                </Link>
              </div>
            )}

            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileMenuOpen(v => !v)}
              className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm px-4 py-3 space-y-1 shadow-lg">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 px-3 pt-1 pb-0.5">Ứng dụng</p>
            {appLinks.map(({ to, label }) => (
              <Link key={to} to={to} onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                {label}
              </Link>
            ))}
            <div className="h-px bg-slate-100 dark:bg-slate-800 my-1.5" />
            {token ? (
              <>
                <Link to="/profile" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Hồ sơ cá nhân</Link>
                <button onClick={handleLogout} className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors">Đăng xuất</button>
              </>
            ) : (
              <div className="flex flex-col gap-2 pt-1">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2.5 rounded-xl text-sm font-medium text-center border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">Đăng nhập</Link>
                <Link to="/register" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-center bg-rose-600 text-white hover:bg-rose-700 transition-colors">Bắt đầu miễn phí</Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* ── Page content ── */}
      <main className="flex-1 pt-16">
        <Outlet />
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">AntiScam AI</span>
          </div>
          <p className="text-xs text-slate-400 text-center">
            © 2026 AntiScam AI — Hệ thống phân tích & cảnh báo lừa đảo tích hợp AI
          </p>
          <div className="flex gap-4 text-xs text-slate-400">
            <span>Nghiên cứu khoa học sinh viên</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
