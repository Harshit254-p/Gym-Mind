const TOKEN_KEY = 'gymmind_token';
const USER_KEY = 'gymmind_user';

export function getApiBase() {
  return import.meta.env.VITE_API_BASE_URL || '';
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(tokenOut) {
  if (tokenOut?.access_token) {
    localStorage.setItem(TOKEN_KEY, tokenOut.access_token);
  }
  if (tokenOut?.user) {
    localStorage.setItem(USER_KEY, JSON.stringify(tokenOut.user));
  }
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function extractError(data, status) {
  if (!data) {
    if (status >= 500) {
      return `Server error (${status}). Make sure the backend (uvicorn) is running on port 8000 and check its terminal logs.`;
    }
    return `Request failed (${status})`;
  }
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail
      .map((err) => {
        const loc = Array.isArray(err.loc) ? err.loc[err.loc.length - 1] : '';
        return loc ? `${loc}: ${err.msg}` : err.msg;
      })
      .join('; ');
  }
  if (typeof data.message === 'string') return data.message;
  return `Request failed (${status})`;
}

export async function apiRequest(path, options = {}) {
  const url = `${getApiBase()}${path}`;
  const headers = new Headers(options.headers || {});
  const token = getToken();

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : await res.text().then((t) => (t ? { detail: t } : null)).catch(() => null);

  if (!res.ok) {
    if (res.status === 401) {
      clearSession();
    }
    const err = new Error(extractError(data, res.status));
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function pollJob(jobId, onUpdate, intervalMs = 1000, timeoutMs = 300000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const job = await api.getJob(jobId);
    if (onUpdate) onUpdate(job);
    if (job.status === 'completed' || job.status === 'failed') {
      return job;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error('AI job timed out while waiting for result.');
}

export const api = {
  health: () => apiRequest('/health'),
  login: async (email, password) => {
    const data = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    saveSession(data);
    return data;
  },
  register: async (full_name, email, password) => {
    const data = await apiRequest('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ full_name, email, password }),
    });
    saveSession(data);
    return data;
  },
  me: () => apiRequest('/api/v1/auth/me'),

  // Profile
  getProfile: () => apiRequest('/api/v1/profile'),
  updateProfile: (payload) =>
    apiRequest('/api/v1/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Consent & Health Assessments
  getConsent: () => apiRequest('/api/v1/consent'),
  saveConsent: (payload) =>
    apiRequest('/api/v1/consent', { method: 'POST', body: JSON.stringify(payload) }),
  withdrawConsent: () =>
    apiRequest('/api/v1/consent/withdraw', { method: 'POST' }),
  getHealthAssessments: () => apiRequest('/api/v1/health-assessments'),
  addHealthAssessment: (payload) =>
    apiRequest('/api/v1/health-assessments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Goals
  getGoals: (status) =>
    apiRequest(`/api/v1/goals${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  createGoal: (payload) =>
    apiRequest('/api/v1/goals', { method: 'POST', body: JSON.stringify(payload) }),
  patchGoal: (id, payload) =>
    apiRequest(`/api/v1/goals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  archiveGoal: (id) =>
    apiRequest(`/api/v1/goals/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getGoalPlan: (id) =>
    apiRequest(`/api/v1/goals/${encodeURIComponent(id)}/plan`),
  generateGoalPlan: (id) =>
    apiRequest(`/api/v1/goals/${encodeURIComponent(id)}/plan/generate`, {
      method: 'POST',
    }),

  // Tracking
  getTracking: (kind, limit = 30) =>
    apiRequest(`/api/v1/tracking/${encodeURIComponent(kind)}?limit=${limit}`),
  createTracking: (kind, payload) =>
    apiRequest(`/api/v1/tracking/${encodeURIComponent(kind)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // AI
  sendChat: (message, conversation_id = null) =>
    apiRequest('/api/v1/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message, conversation_id }),
    }),
  getConversations: () => apiRequest('/api/v1/ai/conversations'),
  uploadFoodImage: (file, contextObj = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('context', JSON.stringify(contextObj));
    return apiRequest('/api/v1/ai/food-image', { method: 'POST', body: fd });
  },
  getExercises: () => apiRequest('/api/v1/ai/exercises'),
  getVideoAnalyses: () => apiRequest('/api/v1/ai/video-analyses'),
  uploadExerciseVideo: (file, contextObj = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('exercise', contextObj.exercise || '');
    fd.append('context', JSON.stringify(contextObj));
    return apiRequest('/api/v1/ai/exercise-video', { method: 'POST', body: fd });
  },
  getProcessedVideoUrl: (jobId) =>
    `${getApiBase()}/api/v1/ai/jobs/${encodeURIComponent(jobId)}/processed-video?token=${encodeURIComponent(getToken())}`,
  getJob: (jobId) => apiRequest(`/api/v1/ai/jobs/${encodeURIComponent(jobId)}`),
  getRecommendations: () => apiRequest('/api/v1/ai/recommendations'),
  saveRecommendation: (payload) =>
    apiRequest('/api/v1/ai/recommendations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Analytics
  getDashboard: () => apiRequest('/api/v1/analytics/dashboard'),
};
