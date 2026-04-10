import { useAuthStore } from '../store/useAuthStore';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:4000';
let refreshInFlight: Promise<string | null> | null = null;

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  error: {
    code: string;
    message: string;
    details?: unknown;
  } | null;
};

type AuthPayload = {
  user: {
    id: string;
    name: string;
    email: string;
    role: 'USER' | 'ADMIN';
    status?: string;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
  };
};

async function parseEnvelope<T>(response: Response, fallbackMessage: string): Promise<T> {
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !payload.success) {
    throw new Error(payload?.error?.message || fallbackMessage);
  }
  return payload.data;
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const { refreshToken, clearAuth, setAuth, user } = useAuthStore.getState();
    if (!refreshToken) {
      clearAuth();
      return null;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const data = await parseEnvelope<AuthPayload>(response, 'Phiên đăng nhập đã hết hạn');
      setAuth(data.tokens.accessToken, data.tokens.refreshToken, data.user ?? user!);
      return data.tokens.accessToken;
    } catch {
      clearAuth();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

// ─── Core fetch wrapper ────────────────────────────────────────────────────
function shouldRetryOnAuth(method?: string) {
  const normalizedMethod = (method || 'GET').toUpperCase();
  return normalizedMethod === 'GET' || normalizedMethod === 'HEAD' || normalizedMethod === 'OPTIONS';
}

async function apiFetch(path: string, options: RequestInit = {}, retryOnAuth = shouldRetryOnAuth(options.method)) {
  const { token } = useAuthStore.getState();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json();

  if (!response.ok || !payload.success) {
    if (response.status === 401 && retryOnAuth) {
      const nextAccessToken = await refreshAccessToken();
      if (nextAccessToken) {
        return apiFetch(path, options, false);
      }
    }

    if (response.status === 401) {
      useAuthStore.getState().clearAuth();
    }

    throw new Error(payload?.error?.message || 'Backend request failed');
  }

  return payload.data;
}

// ─── Auth ──────────────────────────────────────────────────────────────────
export async function login(email: string, password: string) {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseEnvelope<AuthPayload>(response, 'Đăng nhập thất bại');
}

export async function register(name: string, email: string, password: string) {
  const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  return parseEnvelope<AuthPayload>(response, 'Đăng ký thất bại');
}

export async function logout() {
  const { refreshToken, clearAuth } = useAuthStore.getState();
  if (!refreshToken) {
    clearAuth();
    return { loggedOut: true };
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    const data = await parseEnvelope<{ loggedOut: boolean }>(response, 'Đăng xuất thất bại');
    clearAuth();
    return data;
  } catch (error) {
    clearAuth();
    throw error;
  }
}

export async function getMe() {
  const user = await apiFetch('/api/auth/me');
  useAuthStore.getState().setUser(user);
  return user;
}

export async function previewAnalysis(content: string, mode = 'auto') {
  const response = await fetch(`${API_BASE_URL}/api/analysis/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, mode }),
  });
  return parseEnvelope<any>(response, 'Không thể phân tích ở chế độ khách');
}

// ─── Conversations ─────────────────────────────────────────────────────────
export async function createConversation(title = 'Hội thoại mới') {
  return apiFetch('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export async function getConversations() {
  return apiFetch('/api/conversations');
}

export async function deleteConversation(conversationId: string) {
  return apiFetch(`/api/conversations/${conversationId}`, { method: 'DELETE' });
}

// ─── Messages ──────────────────────────────────────────────────────────────
export async function sendMessage(conversationId: string, content: string, mode = 'rag') {
  return apiFetch(`/api/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content, mode, attachments: [] }),
  });
}

export async function getMessages(conversationId: string) {
  return apiFetch(`/api/conversations/${conversationId}/messages`);
}

// ─── Scam Reports ─────────────────────────────────────────────────────────
export async function createScamReport(payload: { phoneNumber: string; scamTactic: string; details?: string }) {
  return apiFetch('/api/scam-reports', { method: 'POST', body: JSON.stringify(payload) });
}

export async function getMyScamReports(params: { limit?: number; cursor?: string } = {}) {
  const q = new URLSearchParams();
  if (params.limit) q.set('limit', String(params.limit));
  if (params.cursor) q.set('cursor', params.cursor);
  const query = q.toString();
  return apiFetch(`/api/scam-reports/mine${query ? `?${query}` : ''}`);
}

// ─── Admin: Scam Reports ───────────────────────────────────────────────────
export async function getAdminScamReports(params: { limit?: number; cursor?: string; status?: string; phoneNumber?: string } = {}) {
  const q = new URLSearchParams();
  if (params.limit) q.set('limit', String(params.limit));
  if (params.cursor) q.set('cursor', params.cursor);
  if (params.status) q.set('status', params.status);
  if (params.phoneNumber) q.set('phoneNumber', params.phoneNumber);
  const query = q.toString();
  return apiFetch(`/api/scam-reports/admin${query ? `?${query}` : ''}`);
}

export async function getAdminScamReport(reportId: string) {
  return apiFetch(`/api/scam-reports/admin/${reportId}`);
}

export async function approveScamReport(reportId: string, payload = {}) {
  return apiFetch(`/api/scam-reports/admin/${reportId}/approve`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function rejectScamReport(reportId: string, payload: { reviewNote: string }) {
  return apiFetch(`/api/scam-reports/admin/${reportId}/reject`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ─── Benchmark ────────────────────────────────────────────────────────────
export async function runBenchmark(mode?: string) {
  return apiFetch('/api/benchmark/run', {
    method: 'POST',
    body: JSON.stringify(mode ? { mode } : {}),
  });
}

// ─── Admin: AI Settings ────────────────────────────────────────────────────
export async function getAdminAiSettings() {
  return apiFetch('/api/admin/settings/ai');
}

export async function testAdminGeminiApiKey(apiKey: string) {
  return apiFetch('/api/admin/settings/ai/test', {
    method: 'POST',
    body: JSON.stringify({ apiKey }),
  }, false);
}

export async function updateAdminGeminiApiKey(apiKey: string, applyImmediately = false) {
  return apiFetch('/api/admin/settings/ai', {
    method: 'PATCH',
    body: JSON.stringify({ apiKey, applyImmediately }),
  }, false);
}
