export function getToken() {
  return localStorage.getItem("token") || "";
}
export function setAuth(token, user) {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
}
export function clearAuth() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}
export function getUser() {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
}

async function apiFetch(path, opts = {}) {
  const token = getToken();
  const headers = { ...(opts.headers || {}) };

  const isForm = opts.body instanceof FormData;
  if (!isForm) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(path, { ...opts, headers });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(json?.error || json?.raw || "Request failed");
  return json;
}

export const api = {
  register: (payload) => apiFetch("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) => apiFetch("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  me: () => apiFetch("/api/user/me"),
  startDownload: (payload) => apiFetch("/api/youtube/start_download", { method: "POST", body: JSON.stringify(payload) }),
  progress: (jobId) => apiFetch(`/api/youtube/progress/${jobId}`),
  downloadFileUrl: (jobId) => `/api/youtube/download/${jobId}`,
  uploadChannelJson: async (file) => {
    const fd = new FormData();
    fd.append("file", file);
    const token = getToken();
    const res = await fetch("/api/channel/upload", { method: "POST", headers: { Authorization: token ? `Bearer ${token}` : "" }, body: fd });
    const j = await res.json();
    if (!res.ok) throw new Error(j?.error || "Upload failed");
    return j;
  },
  setAnchorImage: (data_url) => apiFetch("/api/chat/anchor_image", { method: "POST", body: JSON.stringify({ data_url }) }),
  chat: (payload) => apiFetch("/api/chat", { method: "POST", body: JSON.stringify(payload) }),
};
