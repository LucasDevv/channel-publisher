// Owner only. The link carries the temporary server address, its validity and a digest of the server's public key, signed by the owner.
// The credentials are encrypted here with that key, so nothing between this page and the server can read them. They are never saved in the browser.
const LINK_KEY = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE8tNQ+wvu/GJ9LUctFSG2JMj5qVaGQgC6jUQb/p+89EDWmRxzYEBDu19DYmgczP4Ug5H91PfdNqPsEV1XwZ8LZA==";
const el = (id) => document.getElementById(id);
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const base64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const say = (title, text, { form = false, action = false } = {}) => { el("title").textContent = title; el("text").textContent = text; el("form").hidden = !form; el("action").hidden = !action; };

async function open(link) {
  const [body, signature] = link.split(".");
  const key = await crypto.subtle.importKey("spki", bytes(LINK_KEY), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, bytes(signature), new TextEncoder().encode(body)))) throw 0;
  const d = JSON.parse(new TextDecoder().decode(bytes(body)));
  if (!TEMPORARY.test(d.u)) throw 0;
  return d;
}

async function call(server, options = {}) {
  const r = await fetch(server + "/api/setup", { ...options, headers: { "Content-Type": "application/json", "X-Pinggy-No-Screen": "1" } });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message);
  return d;
}

const done = (verified) => {
  history.replaceState(null, "", location.pathname);
  say("Tudo pronto", verified ? "O TikTok confirmou as credenciais. O site já está ligado ao servidor neste navegador."
    : "As credenciais foram guardadas, mas o TikTok não respondeu à conferência. Pode abrir o site e tentar.", { action: true });
};

(async () => {
  let link;
  try { link = await open(location.hash.slice(1)); } catch { return say("Link inválido", "Copie de novo o link inteiro e abra no Safari."); }
  if (link.e * 1000 < Date.now()) return say("Este link venceu", "Peça um link novo ao Muse.");
  let server;
  try { server = await call(link.u); } catch { return say("O servidor não respondeu", "Recarregue a página. Se continuar, peça um link novo ao Muse."); }
  kept.set("server", JSON.stringify({ u: link.u, e: link.e }));
  if (server.ready && server.verified !== false) return done(server.verified);
  const spki = bytes(server.key), digest = base64(await crypto.subtle.digest("SHA-256", spki)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  if (digest !== link.k) return say("Servidor não reconhecido", "Não digite nada. Peça um link novo ao Muse.");
  const lock = await crypto.subtle.importKey("spki", spki, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
  say("Credenciais do Sandbox", "Cole os dois valores do app em Sandbox, no portal do TikTok. Eles são cifrados neste aparelho e ficam só na memória do servidor.", { form: true });
  el("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    el("save").disabled = true; el("error").hidden = true;
    try {
      const plain = new TextEncoder().encode(JSON.stringify({ t: link.t, k: el("key").value.trim(), s: el("secret").value.trim() }));
      const r = await call(link.u, { method: "POST", body: JSON.stringify({ data: base64(await crypto.subtle.encrypt({ name: "RSA-OAEP" }, lock, plain)) }) });
      if (r.verified === false) throw new Error("O TikTok recusou esse par. Confira se o app está em Sandbox e copie os dois de novo.");
      el("form").reset();
      done(r.verified);
    } catch (err) { el("error").textContent = err.message || "Não deu certo. Tente de novo."; el("error").hidden = false; }
    el("save").disabled = false;
  });
})();
