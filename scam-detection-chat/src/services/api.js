const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:4000';
const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL || 'user@antiscam.local';
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || 'StrongPass123!';

let authToken = null;

async function tryLogin() {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
    }),
  });

  const payload = await response.json();

  if (!response.ok || !payload.success) {
    throw new Error(payload?.error?.message || 'Không thể đăng nhập frontend demo');
  }

  return payload.data.tokens.accessToken;
}

async function ensureDemoAccount() {
  const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Frontend Demo User',
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
    }),
  });

  const payload = await response.json();

  if (response.ok && payload.success) {
    return payload.data.tokens.accessToken;
  }

  if (payload?.error?.code === 'CONFLICT') {
    return tryLogin();
  }

  throw new Error(payload?.error?.message || 'Không thể tạo tài khoản frontend demo');
}

async function ensureAuthToken() {
  if (authToken) {
    return authToken;
  }

  try {
    authToken = await tryLogin();
    return authToken;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (!message.toLowerCase().includes('invalid')) {
      throw error;
    }
  }

  authToken = await ensureDemoAccount();
  return authToken;
}

async function apiFetch(path, options = {}) {
  const token = await ensureAuthToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json();

  if (!response.ok || !payload.success) {
    throw new Error(payload?.error?.message || 'Backend request failed');
  }

  return payload.data;
}

export async function createConversation(title = 'Hoi thoai test frontend') {
  return apiFetch('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export async function sendMessage(conversationId, content, mode = 'rag') {
  return apiFetch(`/api/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      content,
      mode,
      attachments: [],
    }),
  });
}

export async function getMessages(conversationId) {
  return apiFetch(`/api/conversations/${conversationId}/messages`);
}

export async function runBenchmark(mode) {
  return apiFetch('/api/benchmark/run', {
    method: 'POST',
    body: JSON.stringify(mode ? { mode } : {}),
  });
}
