const API_BASE = import.meta.env.VITE_API_URL || '';

export function getWsUrl(matchId, since = 0) {
  const configured = import.meta.env.VITE_WS_URL;
  if (configured) {
    return `${configured.replace(/\/$/, '')}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.details = data.details;
    throw err;
  }

  return data;
}

export const api = {
  health: () => apiRequest('/api/health'),
  signup: (payload) => apiRequest('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  me: (token) => apiRequest('/api/auth/me', { token }),
  getMatches: () => apiRequest('/api/matches'),
  getBalls: (matchId, since) =>
    apiRequest(`/api/matches/${encodeURIComponent(matchId)}/balls${since !== undefined ? `?since=${since}` : ''}`),
  submitPrediction: (matchId, payload, token) =>
    apiRequest(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: payload,
      token,
    }),
  getMyPredictions: (matchId, token) =>
    apiRequest(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`, { token }),
  getLeaderboard: (matchId) =>
    apiRequest(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),
  getChat: (matchId) => apiRequest(`/api/matches/${encodeURIComponent(matchId)}/chat`),
  sendChat: (matchId, message, token) =>
    apiRequest(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: { message },
      token,
    }),
  askMatch: (matchId, question) =>
    apiRequest(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: { question },
    }),
  simulate: (matchId, payload, token) =>
    apiRequest(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: 'POST',
      body: payload,
      token,
    }),
};
