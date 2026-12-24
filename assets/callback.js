// TikTok returns here with ?code and ?state. The server checks the state and exchanges the code; the browser never sees a token.
(async () => {
  const q = new URLSearchParams(location.search);
  history.replaceState(null, "", location.pathname);
  const fail = (text) => {
    document.getElementById("title").textContent = "Your account was not connected";
    document.getElementById("text").textContent = text;
    document.getElementById("action").hidden = false;
  };
  if (q.get("error")) return fail(q.get("error") === "access_denied" ? "You canceled the sign-in. Nothing was shared." : "TikTok could not finish the sign-in. Please try again.");
  if (!q.get("code") || !q.get("state")) return fail("Open the posting page and select Connect with TikTok.");
  try {
    const r = await fetch("/api/callback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: q.get("code"), state: q.get("state") }) });
    const d = await r.json();
    if (!r.ok) return fail(d.error?.message || "Please try again.");
    location.replace("/post");
  } catch {
    fail("We could not reach the server. Check your connection and try again.");
  }
})();
