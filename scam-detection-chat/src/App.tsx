import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Toaster } from './components/ui/sonner';
import { getMe } from './services/api';
import { useAuthStore } from './store/useAuthStore';

// Layouts
import PublicLayout from './layouts/PublicLayout';
import UserLayout from './layouts/UserLayout';
import AdminLayout from './layouts/AdminLayout';
import AuthGuard from './components/AuthGuard';

// Public pages
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/user/LoginPage';
import RegisterPage from './pages/user/RegisterPage';

// Semi-public pages (accessible as guest, enhanced when logged in)
import ChatPage from './pages/user/ChatPage';
import MyReportsPage from './pages/user/MyReportsPage';

// Protected user pages
import ProfilePage from './pages/user/ProfilePage';

// Admin Pages
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminReportsPage from './pages/admin/AdminReportsPage';
import AdminKnowledgePage from './pages/admin/AdminKnowledgePage';
import AdminBenchmarkPage from './pages/admin/AdminBenchmarkPage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AuthBootstrap() {
  const { token, user, isHydrated, setHydrated, clearAuth } = useAuthStore();

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      if (!token) {
        if (!cancelled) setHydrated(true);
        return;
      }

      try {
        if (!user) {
          await getMe();
        }
      } catch {
        clearAuth();
      } finally {
        if (!cancelled) {
          setHydrated(true);
        }
      }
    }

    if (!isHydrated) {
      void hydrate();
    }

    return () => {
      cancelled = true;
    };
  }, [token, user, isHydrated, setHydrated, clearAuth]);

  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthBootstrap />
      <BrowserRouter>
        <Routes>
          {/* ── Public website routes (PublicLayout with website nav) ── */}
          <Route element={<PublicLayout />}>
            {/* Landing page */}
            <Route path="/" element={<LandingPage />} />

            {/* Auth pages */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Semi-public: accessible without login, prompt to save when guest */}
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/:id" element={<ChatPage />} />
            <Route path="/reports" element={<MyReportsPage />} />
          </Route>

          {/* ── Protected user-only pages (UserLayout with app nav) ── */}
          <Route
            element={
              <AuthGuard>
                <UserLayout />
              </AuthGuard>
            }
          >
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          {/* ── Protected Admin Routes ──────────────────────────────── */}
          <Route
            element={
              <AuthGuard requireAdmin>
                <AdminLayout />
              </AuthGuard>
            }
          >
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/reports" element={<AdminReportsPage />} />
            <Route path="/admin/knowledge" element={<AdminKnowledgePage />} />
            <Route path="/admin/benchmark" element={<AdminBenchmarkPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
          </Route>

          {/* ── Fallback ─────────────────────────────────────────────── */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors />
    </QueryClientProvider>
  );
}
