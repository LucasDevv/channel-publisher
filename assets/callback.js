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
    const attempt = kept.get("attempt");
    kept.drop("attempt");
    const r = await fetch(BACKEND + "/api/callback", { method: "POST", headers: { "Content-Type": "application/json", ...sessionHeaders() }, body: JSON.stringify({ code: q.get("code"), state: q.get("state"), attempt }) });
    const d = await r.json();
    if (!r.ok) return fail(d.error?.message || "Please try again.");
    if (d.session) kept.set("session", d.session);
    location.replace("../post.html");       // relative: the site may live under a folder, as on GitHub Pages
  } catch {
    fail("We could not reach the server. Check your connection and try again.");
  }
})();
