/**
 * API interaction module for the SaaS frontend.
 */

/**
 * LeadHunter API Configuration
 * ----------------------------
 */
// ── PRODUCTION URL ──────────────────────────────────────────────────────────
// Change this to your public domain (e.g., https://api.leadhunter.com)
// to make the APK work for everyone automatically.
const PRODUCTION_URL = "https://leadhunter.uk"; 

export const isMobile = () => {
  if (typeof window !== 'undefined' && window.isMobile) return window.isMobile();
  return typeof window !== 'undefined' && (
    window.location.origin.includes('capacitor://') || 
    (window.location.origin.includes('http://localhost') && !!window.Capacitor) ||
    !!window.Capacitor ||
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
  );
};

export const getServerUrl = () => {
  // Use global utility if available (provided by apk-bridge.js)
  if (typeof window !== 'undefined' && window.getServerBase) {
    return window.getServerBase();
  }

  // Fallback / Server-side logic
  if (!isMobile() || (!window.Capacitor && !window.location.origin.includes('capacitor://'))) {
    return window.location.origin;
  }
  
  let storedIp = localStorage.getItem('server_ip');
  if (storedIp) {
    storedIp = storedIp.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
    return storedIp.includes(':') ? `http://${storedIp}` : `http://${storedIp}:3000`;
  }

  return PRODUCTION_URL;
};

const BASE_URL = getServerUrl();

export const getFullUrl = (url) => {
  return url.startsWith('http') ? url : `${BASE_URL}${url}`;
};

export async function fetchJson(url, options = {}) {
  const sessionId = localStorage.getItem('session_id');

  const finalUrl = getFullUrl(url);

  const headers = {
    "Content-Type": "application/json",
    ...options.headers
  };

  if (sessionId && isMobile()) {
    headers['x-session-id'] = sessionId;
  }

  const res = await fetch(finalUrl, {
    headers,
    credentials: "include",
    ...options
  });
  if (!res.ok) {
    let msg = "API Request Failed";
    try {
      const data = await res.json();
      msg = data.error || msg;
    } catch { }
    throw new Error(msg);
  }
  return res.json();
}

export async function getMe() {
  return fetchJson("/api/me");
}

export async function getMetadata() {
  return fetchJson("/api/metadata");
}

export async function getLocationDetails(country) {
  return fetchJson(`/api/location?country=${encodeURIComponent(country)}`);
}

export async function getCitiesForState(country, state) {
  return fetchJson(`/api/location?country=${encodeURIComponent(country)}&state=${encodeURIComponent(state)}`);
}

export async function getCategories() {
  return fetchJson("/api/categories");
}

export async function deleteCategory(id) {
  return fetch(getFullUrl("/api/categories/" + id), { method: "DELETE" });
}

export async function createCategory(name) {
  return fetchJson("/api/categories", {
    method: "POST",
    body: JSON.stringify({ name })
  });
}

export async function stopJob(jobId) {
  return fetch(getFullUrl(`/api/jobs/${jobId}/stop`), { method: "POST" });
}

export async function deleteJob(jobId) {
  return fetch(getFullUrl(`/api/jobs/${jobId}`), { method: "DELETE" });
}

export async function getHistory() {
  return fetchJson("/api/history");
}

export async function getQueueStatus() {
  return fetchJson("/api/queue");
}

export async function getAdminUsers(query = '') {
  const url = query ? `/api/admin/users?q=${encodeURIComponent(query)}` : '/api/admin/users';
  return fetchJson(url);
}

export async function createAdminUser(data) {
  return fetchJson('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function updateAdminUserPlan(userId, plan) {
  return fetchJson(`/api/admin/users/${userId}/plan`, {
    method: 'PATCH',
    body: JSON.stringify({ plan })
  });
}

export async function toggleAdminRole(userId, isAdmin) {
  return fetchJson(`/api/admin/users/${userId}/admin`, {
    method: 'PATCH',
    body: JSON.stringify({ isAdmin })
  });
}

export async function toggleUserSuspension(userId, suspended) {
  return fetchJson(`/api/admin/users/${userId}/suspend`, {
    method: 'PATCH',
    body: JSON.stringify({ suspended })
  });
}

export async function resetUserPassword(userId, password) {
  return fetchJson(`/api/admin/users/${userId}/password`, {
    method: 'PATCH',
    body: JSON.stringify({ password })
  });
}

export async function deleteAdminUser(userId) {
  return fetch(getFullUrl(`/api/admin/users/${userId}`), { method: 'DELETE' });
}

export async function logout() {
  localStorage.removeItem('session_id');
  return fetch(getFullUrl('/api/logout'), {
    method: 'POST',
    credentials: "include"
  });
}
