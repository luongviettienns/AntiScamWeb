import { create } from 'zustand';

interface User {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt?: string;
  status?: string;
}

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: User | null;
  setAuth: (token: string, refreshToken: string, user: User) => void;
  setUser: (user: User) => void;
  clearAuth: () => void;
  isHydrated: boolean;
  setHydrated: (state: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('auth_token'),
  refreshToken: localStorage.getItem('refresh_token'),
  user: null,
  isHydrated: false,
  setAuth: (token, refreshToken, user) => {
    localStorage.setItem('auth_token', token);
    localStorage.setItem('refresh_token', refreshToken);
    set({ token, refreshToken, user });
  },
  setUser: (user) => set({ user }),
  clearAuth: () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('refresh_token');
    set({ token: null, refreshToken: null, user: null });
  },
  setHydrated: (isHydrated) => set({ isHydrated }),
}));
