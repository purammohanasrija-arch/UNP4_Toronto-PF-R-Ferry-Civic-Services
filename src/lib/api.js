const rawApiUrl = (import.meta.env.VITE_API_URL || "").trim();
const API_BASE_URL = rawApiUrl.replace(/\/+$/, "");
function apiUrl(path) {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}
function wsUrl(path = "/ws") {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (API_BASE_URL) {
    const parsed = new URL(API_BASE_URL);
    const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
    const basePath = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "");
    return `${wsProtocol}//${parsed.host}${basePath}${normalized}`;
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${normalized}`;
}
function apiFetch(path, init) {
  return fetch(apiUrl(path), init);
}
export {
  API_BASE_URL,
  apiFetch,
  apiUrl,
  wsUrl
};
