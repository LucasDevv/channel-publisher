// "Post to TikTok" screen. Follows TikTok's Content Sharing Guidelines:
// creator info is read when the page opens, no audience is preselected, interactions start off,
// disclosure is explicit, and nothing is sent before the person selects the button.
const $ = (id) => document.getElementById(id);
const MAX_TITLE = 2200, TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const PRIVACY = { PUBLIC_TO_EVERYONE: "Everyone", MUTUAL_FOLLOW_FRIENDS: "Friends", FOLLOWER_OF_CREATOR: "Followers", SELF_ONLY: "Only me" };
const MUSIC = ["Music Usage Confirmation", "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"];
const BRANDED = ["Branded Content Policy", "https://www.tiktok.com/legal/page/global/bc-policy/en"];
const FAILS = {
  duration_check_failed: "The video length is not accepted for this account.",
  file_format_check_failed: "TikTok does not accept this file format. Export it as MP4 (H.264) and try again.",
  frame_rate_check_failed: "TikTok does not accept this frame rate. Export it at 30 or 60 fps and try again.",
  picture_size_check_failed: "TikTok does not accept this video size.",
  auth_removed: "Access was removed in TikTok during the upload. Connect again.",
  spam_risk_too_many_posts: "This account reached TikTok's daily posting limit. Please try again tomorrow.",
};
let creator = null, video = null, coverMs = null, preview = false, sending = false;

class ApiError extends Error { constructor(status, e = {}) { super(e.message || "Something went wrong. Please try again."); this.status = status; this.code = e.code; this.details = e.details; } }

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, options = {}) {
  let r;
  for (let left = !options.method || path === "/api/login" ? 2 : 0; !r; left--) {      // only calls that are safe to repeat
    try { r = await fetch(BACKEND + path, { ...options, headers: { ...options.headers, ...sessionHeaders() } }); }
    catch { if (left < 1) throw new ApiError(0, { message: "We could not reach the server. Check your connection and try again." }); await pause(1000); }
  }
  if (!(r.headers.get("Content-Type") || "").includes("application/json")) throw new ApiError(r.status, { code: "no_backend" });
  const d = await r.json();
  if (!r.ok) throw new ApiError(r.status, d.error);
  return d;
}

function show(id) { for (const s of ["loading", "signin", "blocked", "form", "result"]) $(s).hidden = s !== id; }
function text(id, t) { $(id).textContent = t || ""; $(id).hidden = !t; }
function banner(t) { $("banner-text").textContent = t; $("banner").hidden = false; }

// ---------------------------------------------------------------- opening

async function start() {
  show("loading");
  $("account").hidden = true;
  let s;
  try { s = await api("/api/session"); }
  catch (e) {
    if (e.code !== "no_backend") return block(e.message);
    preview = true;            // the site is open without its server: show the screen, never pretend to post
    banner("Preview with a sample account. Nothing is sent to TikTok.");
    return open({ creator_nickname: "Sample Creator", creator_username: "sample_creator", privacy_level_options: ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"], comment_disabled: false, duet_disabled: false, stitch_disabled: true, max_video_post_duration_sec: 600 });
  }
  if (s.mode === "rehearsal") banner("Rehearsal with a simulated TikTok. Nothing is sent to the real TikTok.");
  if (!s.connected) return show("signin");
  try { open(await api("/api/creator"), s.profile); }
  catch (e) { if (e.status === 401) { text("signin-error", e.message); show("signin"); } else block(e.message); }
}

function block(message) { $("blocked-text").textContent = message; show("blocked"); }

function open(c, profile) {
  creator = c;
  const name = c.creator_nickname || profile?.display_name || "";
  $("nickname").textContent = name;
  $("username").textContent = c.creator_username ? "@" + c.creator_username : "";
  $("avatar").replaceChildren();
  const src = c.creator_avatar_url || profile?.avatar_url;
  if (src) { const i = new Image(); i.alt = ""; i.referrerPolicy = "no-referrer"; i.src = src; $("avatar").append(i); } else $("avatar").textContent = [...name][0] || "";
  $("logout").hidden = preview;
  $("account").hidden = false;

  $("privacy").length = 1;
  for (const v of c.privacy_level_options || []) $("privacy").add(new Option(PRIVACY[v] || v, v));
  const off = [];
  for (const k of ["comment", "duet", "stitch"]) {
    const d = !!c[k + "_disabled"];
    $(k).disabled = d; $(k).closest("label").classList.toggle("off", d);
    if (d) off.push(k[0].toUpperCase() + k.slice(1));
  }
  $("interaction-note").textContent = off.length ? `${off.join(" and ")} ${off.length > 1 ? "are" : "is"} turned off in your TikTok settings.` : "";
  $("limit").textContent = c.max_video_post_duration_sec ? `, up to ${duration(c.max_video_post_duration_sec)}` : "";
  reset();
  show("form");
}

function reset() {
  $("title").value = ""; $("privacy").value = "";
  for (const k of ["comment", "duet", "stitch", "disclose", "your-brand", "branded", "ai"]) $(k).checked = false;
  clearVideo(); text("form-error", ""); refresh();
}

const duration = (s) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${Math.round(s % 60)} s` : ""}` : `${Math.round(s)} s`);

// ---------------------------------------------------------------- video

function clearVideo() {
  if ($("video").src) URL.revokeObjectURL($("video").src);
  $("video").removeAttribute("src"); $("video").load();
  $("video").hidden = true; $("pick").hidden = false; $("under").hidden = true; $("stage").classList.remove("full");
  $("file").value = ""; $("video-info").textContent = ""; video = null; coverMs = null;
}

function choose(file) {
  clearVideo(); text("video-error", "");
  const reject = (m) => { clearVideo(); text("video-error", m); refresh(); };
  if (!file) return refresh();
  if (!TYPES.includes(file.type)) return reject("Choose an MP4, MOV or WebM video.");
  const v = $("video");
  v.onerror = () => { if (v.getAttribute("src")) reject("This browser could not open the video. Try an MP4 (H.264) file."); };
  v.onloadedmetadata = () => {
    const max = creator.max_video_post_duration_sec;
    if (!isFinite(v.duration) || v.duration <= 0) return reject("We could not read the length of this video. Try an MP4 (H.264) file.");
    if (max && v.duration > max) return reject(`This video is ${duration(v.duration)} long. This account can post videos up to ${duration(max)}.`);
    video = { file, duration: v.duration };
    $("video-info").textContent = `${file.name}, ${duration(v.duration)}, ${(file.size / 1e6).toFixed(1)} MB. Cover: first frame.`;
    refresh();
  };
  v.src = URL.createObjectURL(file);
  v.hidden = false; $("pick").hidden = true; $("under").hidden = false; $("stage").classList.add("full");
}

// ---------------------------------------------------------------- rules of the form

function links(target, before, items) {
  target.replaceChildren(before);
  items.forEach(([label, href], i) => {
    if (i) target.append(" and ");
    const a = document.createElement("a");
    a.href = href; a.target = "_blank"; a.rel = "noopener"; a.textContent = label;
    target.append(a);
  });
  target.append(".");
}

function refresh() {
  const disclose = $("disclose").checked, brand = disclose && $("your-brand").checked, privacy = $("privacy");
  $("disclose-options").hidden = !disclose;
  if (!disclose) $("your-brand").checked = $("branded").checked = false;
  const branded = $("branded").checked;

  // branded content can't be private
  const selfOnly = [...privacy.options].find((o) => o.value === "SELF_ONLY");
  let note = "";
  if (selfOnly) { selfOnly.disabled = branded; selfOnly.title = branded ? "Branded content visibility cannot be set to private." : ""; }
  if (branded) {
    note = "Branded content visibility cannot be set to private.";
    if (privacy.value === "SELF_ONLY") { privacy.value = ""; note += " Choose another option."; }
  }
  $("privacy-note").textContent = note;

  const pickOne = "You need to indicate if your content promotes yourself, a third party, or both.";
  $("disclose-note").textContent = !disclose ? "" : branded ? "Your photo/video will be labeled as 'Paid partnership'" : brand ? "Your photo/video will be labeled as 'Promotional content'" : pickOne;
  links($("consent"), "By posting, you agree to TikTok's ", branded ? [BRANDED, MUSIC] : [MUSIC]);

  const n = $("title").value.length;
  $("count").textContent = `${n} / ${MAX_TITLE}`;

  const missing = [];
  if (!video) missing.push("choose a video");
  if (!privacy.value) missing.push("choose who can view it");
  if (n > MAX_TITLE) missing.push("shorten the caption");
  if (disclose && !brand && !branded) missing.push("complete the content disclosure");
  $("publish").disabled = missing.length > 0;
  $("publish-wrap").title = disclose && !brand && !branded ? pickOne : "";
  $("missing").textContent = missing.length ? `To post, ${missing.join(", ")}.` : "";
}

// ---------------------------------------------------------------- posting

function result(title, message, { percent = null, done = false, back = false, url = null } = {}) {
  $("result-title").textContent = title; $("result-text").textContent = message;
  $("bar").hidden = done;
  if (percent === null) $("bar").removeAttribute("value"); else $("bar").value = percent;
  $("result-actions").hidden = !done; $("back").hidden = !back; $("again").hidden = back;
  $("view").hidden = !url; if (url) $("view").href = url;
  if ($("result").hidden) { show("result"); $("result-title").focus(); }
}

function upload(id, file) {
  return new Promise((ok, fail) => {
    const x = new XMLHttpRequest();
    let left = false;                                  // did any byte of the video leave this device?
    x.open("PUT", `${BACKEND}/api/posts/${id}/video`);
    for (const [k, v] of Object.entries(sessionHeaders())) x.setRequestHeader(k, v);
    x.setRequestHeader("Content-Type", file.type);
    x.upload.onprogress = (e) => {
      if (e.loaded) left = true;
      if (!e.lengthComputable) return;
      const p = Math.round((e.loaded / e.total) * 100);
      result("Sending your video", p < 100 ? `${p}% sent. Keep this page open.` : "Finishing the transfer to TikTok. Keep this page open.", { percent: p });
    };
    x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch {} x.status < 300 ? ok() : fail(new ApiError(x.status, d.error)); };
    x.onerror = () => fail(new ApiError(0, { message: "The connection dropped during the upload. Check your TikTok profile before trying again.", code: left ? "dropped" : "not_started" }));
    x.send(file);
  });
}

// If the connection failed before the video started to leave, nothing reached TikTok and it is safe to try again.
async function send(id, file) {
  for (let i = 0; ; i++) {
    try { return await upload(id, file); } catch (e) { if (e.code !== "not_started" || i === 3) throw e; await pause(1500); }
  }
}

async function follow(id) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  result("TikTok is processing your video", "This can take a few minutes. You can close this page and check your profile later.");
  for (let i = 0; i < 200; i++) {                      // every 3 s for 10 min; TikTok allows 30 checks per minute
    let s;
    try { s = await api(`/api/posts/${id}`); } catch (e) { if (e.status === 401) break; await wait(6000); continue; }
    if (s.status === "PUBLISH_COMPLETE") {
      const url = s.post_ids?.length && creator.creator_username ? `https://www.tiktok.com/@${encodeURIComponent(creator.creator_username)}/video/${s.post_ids[0]}` : null;
      return result("Your video was posted", "It may take a few more minutes to appear on your TikTok profile.", { done: true, url });
    }
    if (s.status === "FAILED") return result("TikTok did not publish this video", FAILS[s.fail_reason] || "Check the file and the account in the TikTok app, then try again.", { done: true, back: true });
    await wait(3000);
  }
  result("TikTok is still processing", "Check your TikTok profile in a few minutes before posting this video again.", { done: true });
}

async function publish(event) {
  event.preventDefault();
  refresh();
  if ($("publish").disabled || sending) return;
  text("form-error", "");
  if (preview) return text("form-error", "This is a preview, so the video was not sent. Posting needs a connected TikTok account.");
  sending = true; $("settings").disabled = true;
  const body = {
    title: $("title").value, privacy_level: $("privacy").value,
    allow_comment: $("comment").checked, allow_duet: $("duet").checked, allow_stitch: $("stitch").checked,
    disclose: $("disclose").checked, your_brand: $("your-brand").checked, branded_content: $("branded").checked,
    ai_generated: $("ai").checked, consent: true, cover_ms: coverMs,
    video: { size: video.file.size, type: video.file.type, duration: video.duration },
  };
  let id = null;
  try {
    ({ id } = await api("/api/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    result("Sending your video", "Starting the upload. Keep this page open.", { percent: 0 });
    await send(id, video.file);
    sending = false;
    await follow(id);
  } catch (e) {
    if (e.status === 401) { text("signin-error", e.message); $("account").hidden = true; show("signin"); }
    else if (id) result("The video was not sent", e.message, { done: true, back: true });
    else text("form-error", (e.details || [e.message]).join(" "));
  } finally { sending = false; $("settings").disabled = false; }
}

// ---------------------------------------------------------------- events

$("file").addEventListener("change", (e) => choose(e.target.files[0]));
$("change").addEventListener("click", () => $("file").click());
$("cover").addEventListener("click", () => {
  coverMs = Math.round($("video").currentTime * 1000);
  $("video-info").textContent = $("video-info").textContent.replace(/Cover: .*$/, `Cover: frame at ${(coverMs / 1000).toFixed(1)} s.`);
});
for (const [ev, on] of [["dragover", true], ["dragleave", false], ["drop", false]]) $("stage").addEventListener(ev, (e) => {
  e.preventDefault(); $("stage").classList.toggle("over", on);
  if (ev === "drop" && e.dataTransfer.files[0]) choose(e.dataTransfer.files[0]);
});
$("form").addEventListener("submit", publish);
$("form").addEventListener("input", (e) => { if (e.target !== $("file")) refresh(); });
$("retry").addEventListener("click", start);
$("again").addEventListener("click", start);
$("back").addEventListener("click", () => { show("form"); refresh(); });
if (BACKEND) $("connect").addEventListener("click", async (e) => {
  e.preventDefault(); text("signin-error", "");
  try {
    const { url, attempt } = await api("/api/login", { method: "POST" });
    kept.set("attempt", attempt);
    location.assign(url);
  } catch (err) { text("signin-error", err.message); }
});
$("logout").addEventListener("click", async () => {
  try { await api("/api/logout", { method: "POST" }); } catch (e) { return block(e.message); }
  kept.drop("session");
  start();
});
window.addEventListener("beforeunload", (e) => { if (sending) e.preventDefault(); });
start();
