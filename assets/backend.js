// Address of the Channel Publisher server. While it is empty, the posting page is only a preview (or uses the server that delivered this page).
const PUBLIC_BACKEND = "";
// ?backend=local, opened once, makes this tab use a server on this same computer. No other address is accepted here.
const LOCAL_BACKEND = "http://127.0.0.1:8787";
(() => {
  const q = new URLSearchParams(location.search);
  if (!q.has("backend")) return;
  if (q.get("backend") === "local") sessionStorage.setItem("backend", "local"); else sessionStorage.removeItem("backend");
  history.replaceState(null, "", location.pathname);
})();
// The server lives at another address, so cookies are not available. localStorage, because on a phone TikTok may come back in a new tab.
const kept = { get: (k) => localStorage.getItem("cp-" + k), set: (k, v) => localStorage.setItem("cp-" + k, v), drop: (k) => localStorage.removeItem("cp-" + k) };
// During the TikTok sandbox tests the server has a temporary address. Only setup.js saves it, after checking the owner's signature,
// so a link can never point the page to someone else's server.
const TEMPORARY = /^https:\/\/[a-z0-9-]+\.run\.pinggy-free\.link$/;
const temporary = () => {
  try { const s = JSON.parse(kept.get("server")); if (s.e * 1000 > Date.now() && TEMPORARY.test(s.u)) return s.u; } catch {}
  kept.drop("server");
  return "";
};
const BACKEND = sessionStorage.getItem("backend") === "local" && location.origin !== LOCAL_BACKEND ? LOCAL_BACKEND : temporary() || PUBLIC_BACKEND;
const sessionHeaders = () => ({ ...(BACKEND && kept.get("session") ? { "X-Session": kept.get("session") } : {}), ...(TEMPORARY.test(BACKEND) ? { "X-Pinggy-No-Screen": "1" } : {}) });
