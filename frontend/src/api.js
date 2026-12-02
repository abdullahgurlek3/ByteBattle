const API_BASE = '/api/v1';

export function getToken() {
  return localStorage.getItem('bb_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('bb_token', token);
  else localStorage.removeItem('bb_token');
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request('/auth/me'),
  listProblems: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v != null)
    ).toString();
    return request(`/problems${qs ? `?${qs}` : ''}`);
  },
  getProblem: (slug) => request(`/problems/${slug}`),
  runCode: (slug, body) =>
    request(`/problems/${slug}/run`, { method: 'POST', body: JSON.stringify(body) }),
  getRun: (runId) => request(`/runs/${runId}`),
  submitCode: (slug, body) =>
    request(`/problems/${slug}/submit`, { method: 'POST', body: JSON.stringify(body) }),
  listProblemSubmissions: (slug) => request(`/problems/${slug}/submissions`),
  sendHeartbeat: (slug, seconds = 30) =>
    request(`/problems/${slug}/session/heartbeat`, {
      method: 'POST',
      body: JSON.stringify({ seconds })
    }),
  getProfile: (username) => request(`/users/${username}`),
  getAnalytics: (username, range = '365d') =>
    request(`/users/${username}/analytics?range=${encodeURIComponent(range)}`)
};
