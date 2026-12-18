/* Dispatch: write and post to Blogger from the phone. Posts are read from and saved to Blogger (google.js); whatever
   is being written is also kept on the device as you type, so nothing is lost offline or when Google asks you to sign in
   again. Drafts save to Blogger by themselves; a post that's already up changes only when you tap Update. */
import { Blogger, signIn, finishSignIn, token, signOut, uploadPhoto, me } from "./google.js";

// Paste the client ID here (it isn't secret) and no device has to type it into Settings
const CLIENT_ID = "";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, attrs = {}, ...kids){
  const el = document.createElement(tag);
  for(const [k, v] of Object.entries(attrs)){
    if(k === "class") el.className = v;
    else if(k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if(v != null && v !== false) el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}
const svg = (id, cls) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#" + id); if(cls) s.setAttribute("class", cls); s.append(u); return s; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch(err) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(err) { return false; } };

/* ---------------- Settings ---------------- */
const SKEY = "dispatch.settings";
const S = Object.assign({clientId: "", blogId: "", blogs: [], email: "", photoSize: "1600"}, read(SKEY, {}));
const saveSettings = () => write(SKEY, S);
const clientId = () => (CLIENT_ID || S.clientId).trim();
const HOME = location.origin + location.pathname.replace(/index\.html$/, "");
const blog = () => S.blogs.find(b => b.id === S.blogId);
const ready = () => !!(token() && S.blogId);

/* ---------------- Posts kept on the device ----------------
   local[key] is a post being written: key is the post's id, or "new-…" until Blogger gives it one. It stays until
   Blogger has the same words. */
const LKEY = "dispatch.local";
const local = read(LKEY, {});
function saveLocal(){ if(!write(LKEY, local)) toast("This iPhone is out of room to keep the post. Save it to Blogger soon."); }

/* ---------------- Lists ---------------- */
const KINDS = ["draft", "scheduled", "live"];
const lists = {};
function resetLists(){
  const cache = read("dispatch.cache", {});
  for(const k of KINDS) lists[k] = {items: cache.blogId === S.blogId ? cache[k] || [] : [], next: null, loading: false, loaded: false};
}
resetLists();
const cacheLists = () => write("dispatch.cache", {blogId: S.blogId, ...Object.fromEntries(KINDS.map(k => [k, lists[k].items.slice(0, 50)]))});
const slim = p => ({id: p.id, title: p.title || "", status: p.status || "LIVE", updated: p.updated, published: p.published, url: p.url,
  labels: p.labels || [], thumb: p.images?.[0]?.url || ""});
const kindOf = status => ({DRAFT: "draft", SCHEDULED: "scheduled", LIVE: "live"})[status] || "draft";
function place(p){  // puts a post in the list it now belongs to, at the top
  const it = slim(p);
  for(const k of KINDS) lists[k].items = lists[k].items.filter(x => x.id !== it.id);
  lists[kindOf(it.status)].items.unshift(it);
  cacheLists(); render();
}
function unplace(id){ for(const k of KINDS) lists[k].items = lists[k].items.filter(x => x.id !== id); cacheLists(); render(); }

async function load(kind, more){
  const L = lists[kind];
  if(L.loading || !ready()) return;
  L.loading = true; render();
  try {
    const j = await Blogger.list(S.blogId, kind, more ? L.next : undefined);
    const items = (j.items || []).map(slim);
    L.items = more ? L.items.concat(items.filter(x => !L.items.some(y => y.id === x.id))) : items;
    L.next = j.nextPageToken || null; L.loaded = true;
    cacheLists();
  } catch(err) { trouble(err); }
  L.loading = false; render();
}
const refresh = () => { for(const k of KINDS) load(k); };

let searchQ = "", searchRes = null, searchTimer = 0;
function search(q){
  searchQ = q.trim(); clearTimeout(searchTimer);
  if(!searchQ){ searchRes = null; render(); return; }
  searchTimer = setTimeout(async () => {
    const q0 = searchQ;
    searchRes = "loading"; render();
    try { const j = await Blogger.search(S.blogId, q0); if(q0 === searchQ) searchRes = (j.items || []).map(slim); }
    catch(err) { if(q0 === searchQ) searchRes = []; trouble(err); }
    render();
  }, 450);
}

/* ---------------- Dates ---------------- */
const fmt = (d, o) => new Date(d).toLocaleString(undefined, o);
function when(iso){
  if(!iso) return "";
  const d = new Date(iso), now = new Date();
  if(d.toDateString() === now.toDateString()) return fmt(d, {hour: "numeric", minute: "2-digit"});
  return fmt(d, d.getFullYear() === now.getFullYear() ? {month: "short", day: "numeric"} : {month: "short", day: "numeric", year: "numeric"});
}
const longWhen = iso => fmt(iso, {weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
const textOf = html => { const t = document.createElement("template"); t.innerHTML = html || ""; return t.content.textContent.replace(/\s+/g, " ").trim(); };

/* ---------------- Drawing the lists ---------------- */
function row(it, sub){
  const l = local[it.id];
  return h("button", {class: "row", onclick: () => openPost(it)},
    l?.dirty ? h("span", {class: "unsynced", "aria-label": "Changes not on Blogger yet"}) : null,
    it.thumb ? h("span", {class: "thumb", style: `background-image:url("${it.thumb.replace(/"/g, "%22")}")`}) : null,
    h("div", {class: "row-main"},
      h("div", {class: "row-title"}, (l?.dirty ? l.title : it.title) || "Untitled"),
      h("div", {class: "row-sub"}, h("span", {class: "when"}, sub), it.labels.join(", "))),
    svg("i-next"));
}
function section(title, items, subOf, L){
  if(!items.length && !(L && (L.loading || L.next))) return null;
  return [title ? h("h2", {class: "section-head"}, title) : null,
    items.length ? h("div", {class: "group"}, items.map(it => row(it, subOf(it)))) : null,
    L?.loading ? h("span", {class: "spinner"}) : L?.next ? h("button", {class: "list-more", onclick: () => load(L === lists.live ? "live" : L === lists.draft ? "draft" : "scheduled", true)}, "More") : null];
}
function setupCard(){
  if(!clientId()) return h("div", {class: "card"}, h("strong", {}, "Connect your blog"),
    "Dispatch needs a Google client ID once, so it can sign in to Blogger for you. Settings has the steps.", h("br"), h("button", {onclick: openSettings}, "Open Settings"));
  if(!token()) return h("div", {class: "card"}, h("strong", {}, S.email ? "Signed out" : "Sign in"),
    S.email ? "Google signs you out after an hour. Your posts are safe here and on Blogger." : "Sign in with the Google account your blog belongs to.",
    h("br"), h("button", {onclick: startSignIn}, "Sign In With Google"));
  if(!S.blogId) return h("div", {class: "card"}, h("strong", {}, "Pick a blog"),
    S.blogs.length ? "Choose which blog to post to." : "This Google account doesn’t have a blog yet. Make one at blogger.com, then come back.",
    h("br"), h("button", {onclick: openSettings}, "Open Settings"));
  return null;
}
function render(){
  for(const el of $$("[data-blog-name]")) el.textContent = blog() ? blog().name : "";
  const card = setupCard();
  // Drafts: posts only on this iPhone, scheduled ones, then drafts
  const here = Object.values(local).filter(l => !l.id && (l.title || textOf(l.html))).sort((a, b) => b.at - a.at)
    .map(l => ({id: l.key, title: l.title, labels: l.labels || [], thumb: "", local: true}));
  const d = $("#drafts-body");
  d.replaceChildren(...[card,
    section("On This iPhone", here, it => "Not on Blogger yet"),
    section("Scheduled", lists.scheduled.items, it => longWhen(it.published), lists.scheduled),
    section(lists.scheduled.items.length || here.length ? "Drafts" : null, lists.draft.items, it => when(it.updated), lists.draft),
    !card && !here.length && !lists.draft.items.length && !lists.scheduled.items.length && !lists.draft.loading
      ? h("p", {class: "empty"}, lists.draft.loaded ? "No drafts. Tap New Post to start one." : "") : null,
  ].flat().filter(Boolean));
  // Posted
  const lv = $("#live-body");
  if(searchRes){
    lv.replaceChildren(...(searchRes === "loading" ? [h("span", {class: "spinner"})]
      : searchRes.length ? [h("div", {class: "group"}, searchRes.map(it => row(it, when(it.published))))] : [h("p", {class: "empty"}, `No posts match “${searchQ}”.`)]));
  } else {
    lv.replaceChildren(...[card && setupCard(), section(null, lists.live.items, it => when(it.published), lists.live),
      !card && !lists.live.items.length && lists.live.loaded ? h("p", {class: "empty"}, "Nothing posted yet.") : null].flat().filter(Boolean));
  }
}

/* ---------------- Navigation ---------------- */
const stack = [];
let tab = "drafts";
const screenOf = i => i < 0 ? $("#tabs") : $("#" + stack[i]);
function push(id){
  const el = $("#" + id), under = screenOf(stack.length - 1);
  el.hidden = false; el.getBoundingClientRect();
  el.classList.add("in"); under.classList.add("under");
  stack.push(id);
}
function pop(){
  const id = stack.pop();
  if(!id) return;
  const el = $("#" + id), under = screenOf(stack.length - 1);
  el.classList.remove("in"); under.classList.remove("under");
  setTimeout(() => { if(!el.classList.contains("in")) el.hidden = true; }, 450);
}
function showTab(name){
  tab = name;
  $("#drafts").hidden = name !== "drafts";
  $("#live").hidden = name !== "live";
  for(const b of $$(".tabbar [data-tab]")) b.classList.toggle("on", b.dataset.tab === name);
}

/* ---------------- Sheets, dialogs and toasts ---------------- */
function overlay(el, onClose){
  const back = h("div", {class: "backdrop"});
  const close = () => { el.classList.remove("in"); back.classList.remove("in"); setTimeout(() => { back.remove(); el.remove(); }, 350); onClose?.(); };
  back.onclick = close;
  $("#overlays").append(back, el);
  el.getBoundingClientRect();
  back.classList.add("in"); el.classList.add("in");
  return close;
}
function sheet(title, items){
  doc.blur(); $("#ed-title").blur();
  return new Promise(resolve => {
    let picked = null;
    const el = h("div", {class: "sheet"},
      h("div", {class: "as-group"}, title ? h("div", {class: "as-title"}, title) : null,
        items.filter(Boolean).map(it => h("button", {class: "as-btn" + (it.destructive ? " destructive" : ""), onclick: () => { picked = it; close(); }}, it.label))),
      h("div", {class: "as-group"}, h("button", {class: "as-btn cancel", onclick: () => close()}, "Cancel")));
    const close = overlay(el, () => setTimeout(() => { resolve(picked); picked?.run?.(); }, 10));
  });
}
// A small panel with fields. Resolves with the fields' values, or null on Cancel.
function ask({title, note, fields, ok = "Done", extra}){
  return new Promise(resolve => {
    let result = null;
    const inputs = fields.map(f => h("input", {type: f.type || "text", value: f.value ?? "", placeholder: f.placeholder || "", autocapitalize: f.caps || "off",
      autocorrect: "off", spellcheck: "false", enterkeyhint: "done", onkeydown: ev => { if(ev.key === "Enter"){ ev.preventDefault(); done(); } }}));
    const done = () => { result = inputs.map(i => i.value); close(); };
    const el = h("div", {class: "sheet"}, h("div", {class: "panel ask"}, h("h3", {}, title), note ? h("p", {}, note) : null, inputs, extra?.(inputs) || null,
      h("div", {class: "ask-btns"}, h("button", {onclick: () => close()}, "Cancel"), h("button", {class: "ok", onclick: done}, ok))));
    const close = overlay(el, () => resolve(result));
    setTimeout(() => inputs[0]?.focus(), 60);
  });
}
let toastTimer = 0;
function toast(msg, ms = 3400, action){
  const t = $("#toast");
  t.replaceChildren(h("span", {}, msg));
  t.classList.toggle("act", !!action);
  if(action) t.append(h("button", {class: "toast-btn", onclick: () => { t.classList.remove("in"); action.run(); }}, action.label));
  t.classList.add("in");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("in"), action ? Math.max(ms, 6000) : ms);
}
function trouble(err){
  if(err?.status === 401){ render(); toast("Google signed you out.", 6000, {label: "Sign In", run: startSignIn}); }
  else toast(err?.message || String(err));
}

/* ---------------- Signing in ---------------- */
function startSignIn(){
  if(!clientId()){ openSettings(); toast("Paste your Google client ID first."); return; }
  if(cur){ persistNow(); write("dispatch.resume", cur.key); }
  signIn(clientId(), HOME, S.email);
}
async function afterSignIn(){
  try {
    const [who, blogs] = await Promise.all([me().catch(() => ({})), Blogger.blogs()]);
    if(who.email) S.email = who.email;
    S.blogs = blogs;
    if(!blogs.some(b => b.id === S.blogId)){ S.blogId = blogs[0]?.id || ""; resetLists(); }
    saveSettings();
  } catch(err) { trouble(err); }
}

/* ---------------- The editor ---------------- */
const doc = $("#doc");
let cur = null, htmlMode = false;

// Blogger HTML → the editor. Scripts, frames and the like can't be edited by hand on a phone, so each shows as a grey
// line and goes back exactly as written; on… attributes are set aside the same way, so nothing runs while editing.
const RAW = "script,style,iframe,object,embed,form,noscript,link,meta";
function rawLabel(el){
  const tag = el.tagName.toLowerCase(), src = el.getAttribute("src") || el.getAttribute("data") || "";
  if(/youtube|youtu\.be/.test(src)) return "▶ YouTube video";
  let host = ""; try { host = src ? new URL(src, location.href).hostname : ""; } catch(err) {}
  return `‹${tag}›${host ? " " + host : ""}`;
}
function toEditor(html){
  const t = document.createElement("template");
  t.innerHTML = html || "";
  for(const el of t.content.querySelectorAll("*")) for(const a of [...el.attributes])
    if(/^on/i.test(a.name) || (/^(href|src|action|formaction|xlink:href)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))){
      el.setAttribute("data-x-" + a.name, a.value); el.removeAttribute(a.name);
    }
  for(const el of t.content.querySelectorAll(RAW)){
    if(!el.isConnected && !t.content.contains(el)) continue;
    const ph = h("div", {contenteditable: "false", "data-x-raw": el.outerHTML.replace(/data-x-(on\w+|href|src|action|formaction|xlink:href)=/gi, "$1=")}, rawLabel(el));
    el.replaceWith(ph);
  }
  return t.content;
}
function fromEditor(){
  if(htmlMode) return $("#html").value.trim();
  const c = doc.cloneNode(true);
  for(const el of c.querySelectorAll("*")) for(const a of [...el.attributes])
    if(a.name.startsWith("data-x-") && a.name !== "data-x-raw"){ el.setAttribute(a.name.slice(7), a.value); el.removeAttribute(a.name); }
  for(const el of c.querySelectorAll("[data-x-raw]")){ const t = document.createElement("template"); t.innerHTML = el.getAttribute("data-x-raw"); el.replaceWith(t.content); }
  return c.innerHTML.replace(/^(\s|<br>|<p><br><\/p>)+|(\s|<br>|<p><br><\/p>)+$/g, "");
}
const busyPhotos = () => doc.querySelector("img[data-up]") && !htmlMode;
const wordCount = () => (textOf(cur.html).match(/[\p{L}\p{N}’']+/gu) || []).length;

function startEditor(e){
  cur = e;
  htmlMode = false;
  $("#html").hidden = true; doc.hidden = false; $("#t-html").classList.remove("on");
  $("#ed-title").value = e.title || "";
  doc.replaceChildren(e.html == null ? h("span", {class: "spinner"}) : toEditor(e.html));
  for(const img of doc.querySelectorAll('img[src^="blob:"]')) img.closest(".separator")?.remove() ?? img.remove();  // photos that never finished uploading
  doc.contentEditable = e.html == null ? "false" : "true";
  $("#formats").hidden = true; $("#t-format").classList.remove("on");
  $("#ed-scroll").scrollTop = 0;
  paintEditor(); sizeTitle();
  if(!stack.includes("editor")) push("editor");
}
function paintEditor(){
  if(!cur) return;
  const e = cur, st = e.status;
  $("#ed-state").replaceChildren(...(
    st === "LIVE" ? [h("span", {class: "live"}, "Posted"), " " + longWhen(e.published)]
    : st === "SCHEDULED" ? [h("span", {class: "live"}, "Scheduled"), " for " + longWhen(e.published)]
    : st === "DRAFT" ? ["Draft" + (blog() && e.blogId === S.blogId ? ` · ${blog().name}` : "")]
    : ["New post" + (blog() ? ` · ${blog().name}` : "")]));
  $("#ed-go").textContent = st === "LIVE" || st === "SCHEDULED" ? "Update" : "Publish";
  $("#ed-go").disabled = e.html == null;
  const lab = $("#ed-labels");
  lab.classList.toggle("empty", !e.labels?.length);
  $("#ed-labels-text").textContent = e.labels?.length ? e.labels.join(", ") : "Add labels";
  status();
}
function status(text){
  if(!cur) return;
  $("#ed-status").textContent = text ?? (cur.html == null ? "Loading…" : cur.saving ? "Saving…" : busyPhotos() ? "Uploading photos…"
    : cur.dirty ? (cur.status === "LIVE" || cur.status === "SCHEDULED" ? "Not on the blog yet" : "On this iPhone") : cur.id ? "Saved to Blogger" : "");
}
function sizeTitle(){ const t = $("#ed-title"); t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }

function newPost(){
  startEditor({key: "new-" + Date.now(), id: null, blogId: S.blogId, status: "NEW", title: "", html: "", labels: [], dirty: false});
  setTimeout(() => $("#ed-title").focus(), 350);
}
async function openPost(it){
  const l = local[it.id];
  if(l && (l.dirty || !l.id)){ startEditor({...l}); return; }
  const blogId = S.blogId;
  startEditor({key: it.id, id: it.id, blogId, status: it.status, title: it.title, html: null, labels: it.labels, published: it.published, url: it.url, dirty: false});
  try {
    const p = await Blogger.get(blogId, it.id);
    if(cur?.key === it.id && cur.html == null) startEditor(fromPost(p, blogId));
  } catch(err) {
    trouble(err);
    if(cur?.key === it.id && cur.html == null){ doc.replaceChildren(h("p", {class: "empty"}, "This post couldn’t be opened. Go back and try again.")); status(""); }
  }
}
const fromPost = (p, blogId) => ({key: p.id, id: p.id, blogId, status: p.status || "LIVE", title: p.title || "", html: p.content || "", labels: p.labels || [],
  published: p.published, url: p.url, dirty: false});

// Everything typed is kept on the device right away, and drafts go to Blogger after a quiet moment
let persistTimer = 0, autoTimer = 0;
function changed(){
  if(!cur || cur.html == null) return;
  cur.dirty = true;
  clearTimeout(persistTimer); persistTimer = setTimeout(persistNow, 400);
  clearTimeout(autoTimer);
  if(cur.status === "NEW" || cur.status === "DRAFT") autoTimer = setTimeout(() => cur && saveRemote(cur), 15000);
  status();
}
function persistNow(){
  clearTimeout(persistTimer);
  if(!cur || cur.html == null) return;
  cur.title = $("#ed-title").value.trim();
  cur.html = fromEditor();
  if(cur.dirty){
    const {saving, ...keep} = cur;
    local[cur.key] = {...keep, at: Date.now()};
    saveLocal();
  }
}
const snap = e => JSON.stringify([e.title, e.html, e.labels]);
// Sends the post's words to Blogger. A new post becomes a draft there. Returns true when Blogger has them.
async function saveRemote(e, quiet){
  if(e === cur){ persistNow(); clearTimeout(autoTimer); }
  while(e.saving) await e.saving;
  if(!e.dirty && e.id) return true;
  if(e === cur && busyPhotos()){ if(!quiet) toast("Wait for the photos to finish uploading."); return false; }
  if(e === cur && doc.querySelector("img.failed")){ if(!quiet) toast("A photo didn’t upload. Tap it to try again or remove it."); return false; }
  if(!e.id && !e.title && !textOf(e.html) && !/<img/i.test(e.html)) return true;  // nothing to save yet
  if(!e.id && !e.blogId) e.blogId = S.blogId;  // written before a blog was picked
  if(!token() || !e.blogId){ status(); return false; }
  const before = snap(e), post = {title: e.title, content: e.html || "<p></p>", labels: e.labels};
  let done;
  e.saving = new Promise(r => done = r);
  status();
  try {
    let p;
    if(!e.id){
      p = await Blogger.insert(e.blogId, post, true);
      delete local[e.key]; e.key = e.id = p.id;
    } else p = await Blogger.patch(e.blogId, e.id, post);
    e.status = p.status || e.status; e.url = p.url; e.published = p.published;
    if(snap(e) === before && !(e === cur && $("#ed-title").value.trim() !== e.title)){ e.dirty = false; delete local[e.key]; }
    else local[e.key] = {...e, saving: undefined, at: Date.now()};
    saveLocal();
    if(e.blogId === S.blogId) place(p);
    return true;
  } catch(err) {
    if(!quiet || err.status !== 0) trouble(err);
    return false;
  } finally {
    e.saving = null; done();
    if(e === cur) paintEditor();
    render();
  }
}

async function go(){
  if(!cur || cur.html == null) return;
  persistNow();
  if(!cur.title && !textOf(cur.html) && !/<img/i.test(cur.html)){ toast("Write something first."); return; }
  if(!token()){ toast("Sign in to post.", 6000, {label: "Sign In", run: startSignIn}); return; }
  if(cur.status === "LIVE" || cur.status === "SCHEDULED"){
    if(await saveRemote(cur)) toast(cur.status === "LIVE" ? "Updated on the blog." : "Updated.");
    return;
  }
  const name = blog()?.name || "your blog";
  await sheet(`Post “${cur.title || "Untitled"}” to ${name}?`, [
    {label: "Publish Now", run: () => publish()},
    {label: "Choose Date…", run: chooseDate},
  ]);
}
async function chooseDate(){
  const d = new Date(cur.status === "SCHEDULED" ? cur.published : Date.now() + 3600e3);
  if(cur.status !== "SCHEDULED") d.setMinutes(0, 0, 0);
  const pad = n => String(n).padStart(2, "0");
  const v = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const r = await ask({title: "Publish On", note: "A later time schedules the post. An earlier one posts it now, dated then.", fields: [{type: "datetime-local", value: v}], ok: "Publish"});
  if(!r || !r[0]) return;
  const at = new Date(r[0]);
  if(isNaN(at)) return toast("That date didn’t work.");
  publish(at);
}
async function publish(at){
  const e = cur;
  if(!await saveRemote(e)) return;
  status("Publishing…");
  try {
    if(e.status === "SCHEDULED") await Blogger.revert(e.blogId, e.id);  // a new time for a scheduled post
    const p = await Blogger.publish(e.blogId, e.id, at ? at.toISOString() : undefined);
    Object.assign(e, {status: p.status || "LIVE", url: p.url, published: p.published});
    if(e.blogId === S.blogId) place(p);
    if(e === cur){
      pop(); cur = null;
      const url = p.url;
      if(e.status === "SCHEDULED") toast(`Scheduled for ${longWhen(p.published)}.`);
      else toast("Posted.", 6000, url ? {label: "View", run: () => open(url, "_blank")} : null);
    }
  } catch(err) { trouble(err); }
  finally { if(e === cur) paintEditor(); }
}
async function leave(){
  if(!cur) return pop();
  persistNow();
  const e = cur;
  if(e.dirty && (e.status === "LIVE" || e.status === "SCHEDULED")){
    const pick = await sheet(e.status === "LIVE" ? "This post is up. Your changes aren’t on the blog yet." : "Your changes aren’t saved to the scheduled post yet.", [
      {label: e.status === "LIVE" ? "Update on Blog" : "Update", key: "up"},
      {label: "Keep Them on This iPhone", key: "keep"},
      {label: "Discard Changes", key: "drop", destructive: true}]);
    if(!pick) return;
    if(pick.key === "up" && !await saveRemote(e)) return;
    if(pick.key === "drop"){ delete local[e.key]; saveLocal(); }
  } else if(e.dirty) saveRemote(e, true);
  else if(!e.id) { delete local[e.key]; saveLocal(); }
  cur = null;
  clearTimeout(autoTimer);
  pop(); render();
}
async function postMenu(){
  if(!cur || cur.html == null) return;
  persistNow();
  const e = cur, words = wordCount(), photos = doc.querySelectorAll("img").length;
  const info = [`${words} ${words === 1 ? "word" : "words"}`, photos ? `${photos} ${photos === 1 ? "photo" : "photos"}` : null].filter(Boolean).join(" · ");
  const live = e.status === "LIVE", sched = e.status === "SCHEDULED", draft = !live && !sched;
  sheet(info, [
    draft && e.dirty ? {label: "Save Draft Now", run: () => saveRemote(e).then(ok => ok && toast("Saved to Blogger."))} : null,
    live && e.url ? {label: "View on Blog", run: () => open(e.url, "_blank")} : null,
    live && e.url && navigator.share ? {label: "Share Link", run: () => navigator.share({title: e.title, url: e.url}).catch(() => {})} : null,
    sched ? {label: "Publish Now", run: () => publish(new Date())} : null,
    sched ? {label: "Change Date…", run: chooseDate} : null,
    (live || sched) ? {label: "Revert to Draft", run: () => revert(e)} : null,
    e.id ? {label: "Open in Blogger", run: () => open(`https://www.blogger.com/blog/post/edit/${e.blogId}/${e.id}`, "_blank")} : null,
    e.id && e.dirty ? {label: "Discard Changes", destructive: true, run: () => discard(e)} : null,
    {label: live ? "Delete Post" : "Delete Draft", destructive: true, run: () => remove(e)},
  ]);
}
async function revert(e){
  const ok = await sheet(e.status === "LIVE" ? "Take this post off the blog and keep it as a draft?" : "Unschedule this post and keep it as a draft?", [{label: "Revert to Draft", destructive: true}]);
  if(!ok) return;
  try {
    if(e.dirty && !await saveRemote(e)) return;
    const p = await Blogger.revert(e.blogId, e.id);
    e.status = p.status || "DRAFT";
    if(e.blogId === S.blogId) place(p);
    paintEditor(); toast("It’s a draft again.");
  } catch(err) { trouble(err); }
}
async function discard(e){
  const ok = await sheet("Go back to the copy on Blogger?", [{label: "Discard Changes", destructive: true}]);
  if(!ok) return;
  delete local[e.key]; saveLocal();
  e.dirty = false; render();
  openPost({id: e.id, title: e.title, status: e.status, labels: e.labels, published: e.published, url: e.url});
}
async function remove(e){
  const ok = await sheet(e.id ? (e.status === "LIVE" ? "Delete this post? It goes to Blogger’s trash, where you can get it back for a while." : "Delete this draft? It goes to Blogger’s trash.") : "Delete this post?", [{label: "Delete", destructive: true}]);
  if(!ok) return;
  if(e.id){
    try { await Blogger.remove(e.blogId, e.id); } catch(err) { if(err.status !== 404) return trouble(err); }
    unplace(e.id);
  }
  delete local[e.key]; saveLocal();
  e.dirty = false;
  if(e === cur){ cur = null; pop(); }
  render(); toast("Deleted.");
}

/* ---- Labels and links ---- */
async function editLabels(){
  const known = [...new Set(KINDS.flatMap(k => lists[k].items.flatMap(it => it.labels)))].sort((a, b) => a.localeCompare(b));
  const split = v => v.split(",").map(s => s.trim()).filter(Boolean);
  const r = await ask({title: "Labels", note: "Separate them with commas.", fields: [{value: (cur.labels || []).join(", "), placeholder: "music, new york", caps: "none"}],
    extra: ([input]) => known.length ? h("div", {class: "chips"}, known.map(l => {
      const b = h("button", {class: split(input.value).includes(l) ? "on" : "", onclick: () => {
        const have = split(input.value);
        input.value = (have.includes(l) ? have.filter(x => x !== l) : have.concat(l)).join(", ");
        b.classList.toggle("on", !have.includes(l));
      }}, l);
      return b;
    })) : null});
  if(!r) return;
  cur.labels = [...new Set(split(r[0]))];
  paintEditor(); changed();
}
let savedRange = null;
const keepRange = () => { const s = getSelection(); if(s.rangeCount && doc.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); };
function restoreRange(){
  doc.focus({preventScroll: true});
  const s = getSelection();
  s.removeAllRanges();
  if(savedRange && doc.contains(savedRange.startContainer)) s.addRange(savedRange);
  else { const r = document.createRange(); r.selectNodeContents(doc); r.collapse(false); s.addRange(r); }
}
async function addLink(){
  if(htmlMode) return;
  keepRange();
  const text = savedRange && !savedRange.collapsed ? savedRange.toString() : "";
  const existing = savedRange && (savedRange.startContainer.parentElement?.closest("a"));
  const r = await ask({title: existing ? "Edit Link" : "Add Link", fields: [{type: "url", value: existing?.getAttribute("href") || "", placeholder: "https://"},
    ...(text || existing ? [] : [{value: "", placeholder: "Text (optional)", caps: "sentences"}])], ok: existing ? "Save" : "Add"});
  if(!r) return;
  let url = r[0].trim();
  if(existing && !url){ existing.replaceWith(...existing.childNodes); changed(); return; }
  if(!url) return;
  if(!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = "https://" + url;
  restoreRange();
  if(existing) existing.setAttribute("href", url);
  else if(text) document.execCommand("createLink", false, url);
  else document.execCommand("insertHTML", false, h("a", {href: url}, r[1]?.trim() || url).outerHTML);
  changed();
}

/* ---- Photos ---- */
const pending = new Map();  // upload id → the photo, so a failed one can be tried again
async function shrink(file){
  const max = Number(S.photoSize);
  if(!max) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if(!bmp) return file;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = h("canvas", {width: Math.round(bmp.width * k), height: Math.round(bmp.height * k)});
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return await new Promise(r => c.toBlob(r, "image/jpeg", .86)) || file;
}
async function addPhotos(files){
  if(!files.length) return;
  if(!token()){ toast("Sign in to add photos.", 6000, {label: "Sign In", run: startSignIn}); return; }
  restoreRange();
  const ids = [];
  const html = files.map(f => {
    const id = Math.random().toString(36).slice(2);
    pending.set(id, f); ids.push(id);
    return `<div class="separator" style="clear: both; text-align: center;"><img data-up="${id}" class="uploading" src="${URL.createObjectURL(f)}" alt="" style="max-width: 100%; height: auto;"></div>`;
  }).join("") + "<p><br></p>";
  document.execCommand("insertHTML", false, html);
  changed();
  for(const id of ids) await upload(id);
}
async function upload(id){
  const img = () => doc.querySelector(`img[data-up="${id}"]`);
  const file = pending.get(id);
  if(!img() || !file) return;
  img().classList.replace("failed", "uploading");
  status();
  try {
    const blob = await shrink(file);
    const url = await uploadPhoto(blob, `${new Date().toISOString().slice(0, 10)} ${(file.name || "photo").replace(/\.\w+$/, "")}.${blob.type === "image/jpeg" ? "jpg" : (file.name.split(".").pop() || "jpg")}`);
    const el = img();
    if(el){ URL.revokeObjectURL(el.src); el.src = url; el.removeAttribute("data-up"); el.removeAttribute("class"); }
    pending.delete(id);
    changed();
  } catch(err) {
    img()?.classList.replace("uploading", "failed");
    trouble(err.status === 403 ? new Error("Google Drive refused the photo. Is the Drive API turned on, and did you allow Drive when signing in?") : err);
  }
  status();
}
async function photoMenu(img){
  const failed = img.classList.contains("failed");
  const pick = await sheet(null, [
    failed ? {label: "Try Upload Again", key: "retry"} : null,
    {label: "Remove Photo", key: "remove", destructive: true}]);
  if(!pick) return;
  if(pick.key === "retry") return upload(img.dataset.up);
  const wrap = img.closest(".separator") || img.closest("a") || img;
  (wrap.closest(".separator") || wrap).remove();
  changed();
}

/* ---- HTML ---- */
function toggleHTML(){
  if(!cur || cur.html == null) return;
  if(!htmlMode && busyPhotos()) return toast("Wait for the photos to finish uploading.");
  if(htmlMode){ doc.replaceChildren(toEditor($("#html").value)); htmlMode = false; }
  else { $("#html").value = fromEditor(); htmlMode = true; }
  doc.hidden = htmlMode; $("#html").hidden = !htmlMode;
  $("#t-html").classList.toggle("on", htmlMode);
  for(const b of ["#t-format", "#t-photo", "#t-link"]) $(b).disabled = htmlMode;
  $("#formats").hidden = true; $("#t-format").classList.remove("on");
  if(htmlMode){ const t = $("#html"); t.style.height = "auto"; t.style.height = Math.max(t.scrollHeight, innerHeight * .6) + "px"; }
}

/* ---------------- Settings ---------------- */
function openSettings(){ paintSettings(); push("settings"); }
function paintSettings(){
  $("#client-cell").hidden = $("#client-help").hidden = !!CLIENT_ID;
  $("[data-set=clientId]").value = S.clientId;
  $("#origin").textContent = location.origin;
  $("#redirect").textContent = HOME;
  const t = token();
  $("#sign-in").textContent = t ? "Sign In Again" : "Sign In With Google";
  $("#sign-out").hidden = !t && !S.email;
  $("#account-status").textContent = t ? `Signed in${S.email ? " as " + S.email : ""}.${t.drive ? "" : " Photos are off: sign in again and allow Google Drive."}`
    : S.email ? `Signed out (${S.email}). Google asks again every hour; Dispatch does it for you when it can.` : "";
  $("#blog-list").replaceChildren(...(S.blogs.length ? S.blogs.map(b => h("button", {class: "cell action blog-row" + (b.id === S.blogId ? " on" : ""), onclick: () => pickBlog(b.id)},
    h("span", {}, b.name, h("small", {}, b.url.replace(/^https?:\/\/|\/$/g, ""))), svg("i-check", "tick")))
    : [h("div", {class: "cell"}, h("span", {style: "color:var(--label2)"}, t ? "No blogs on this account yet." : "Sign in to see your blogs."))]),
    ...(t ? [h("button", {class: "cell action", onclick: async () => { await afterSignIn(); paintSettings(); render(); }}, "Reload Blogs")] : []));
  for(const g of $$("[data-seg]")) for(const b of g.children) b.classList.toggle("on", b.value === String(S[g.dataset.seg]));
}
function pickBlog(id){
  if(id === S.blogId) return;
  S.blogId = id; saveSettings();
  resetLists(); searchQ = ""; searchRes = null; $("#search").value = "";
  paintSettings(); render(); refresh();
}

/* ---------------- Keyboard: the toolbar rides on top of it ---------------- */
function placeTools(){
  const vv = window.visualViewport, ed = $("#editor");
  const open = !!vv && innerHeight - vv.height > 80;
  if(open){ ed.style.top = vv.offsetTop + "px"; ed.style.height = vv.height + "px"; ed.style.bottom = "auto"; }
  else { ed.style.top = ed.style.height = ed.style.bottom = ""; }
  $("#ed-tools").classList.toggle("kb", open);
  $("#formats").style.bottom = ($("#ed-tools").offsetHeight + 8) + "px";
  const typing = open || [doc, $("#ed-title"), $("#html")].includes(document.activeElement);
  $("#ed-done").hidden = !typing; $("#ed-go").hidden = typing;
}

/* ---------------- Start ---------------- */
function bind(){
  for(const b of $$(".tabbar [data-tab]")) b.onclick = () => { if(tab === b.dataset.tab) $(".scroll", $("#" + tab)).scrollTo({top: 0, behavior: "smooth"}); showTab(b.dataset.tab); };
  $("#tab-new").onclick = newPost;
  for(const b of $$("[data-open=settings]")) b.onclick = openSettings;
  for(const b of $$("[data-back]")) b.onclick = () => pop();
  for(const b of $$("[data-refresh]")) b.onclick = () => { if(ready()) refresh(); else if(clientId() && !token()) startSignIn(); else openSettings(); };
  $("#search").oninput = ev => search(ev.target.value);
  for(const s of $$(".scroll")) s.addEventListener("scroll", () => s.parentNode.querySelector(".bar")?.classList.toggle("scrolled", s.scrollTop > 8), {passive: true});

  // Settings
  $("[data-set=clientId]").oninput = ev => { S.clientId = ev.target.value.trim(); saveSettings(); render(); };
  $("#sign-in").onclick = startSignIn;
  $("#sign-out").onclick = async () => {
    const ok = await sheet("Sign out of Google on this iPhone? Posts kept here stay.", [{label: "Sign Out", destructive: true}]);
    if(!ok) return;
    signOut(); S.email = ""; saveSettings(); paintSettings(); render();
  };
  for(const g of $$("[data-seg]")) for(const b of g.children) b.onclick = () => { S[g.dataset.seg] = b.value; saveSettings(); paintSettings(); };

  // Editor
  $("#ed-back").onclick = leave;
  $("#ed-go").onclick = go;
  $("#ed-more").onclick = postMenu;
  $("#ed-done").onclick = () => { document.activeElement?.blur(); persistNow(); placeTools(); };
  $("#ed-labels").onclick = editLabels;
  const title = $("#ed-title");
  title.oninput = () => { title.value = title.value.replace(/\n/g, " "); sizeTitle(); changed(); };
  title.onkeydown = ev => { if(ev.key === "Enter"){ ev.preventDefault(); const s = getSelection(), r = document.createRange(); r.setStart(doc, 0); r.collapse(true); doc.focus(); s.removeAllRanges(); s.addRange(r); } };
  doc.addEventListener("input", changed);
  $("#html").addEventListener("input", changed);
  doc.addEventListener("click", ev => { const img = ev.target.closest("img"); if(img){ ev.preventDefault(); photoMenu(img); } else if(ev.target.closest("[data-x-raw]")) toast("Embedded code. Tap </> to edit it."); });
  doc.addEventListener("paste", ev => {  // pasted text comes in plain, so styles from other apps don't follow it
    const files = [...(ev.clipboardData?.files || [])].filter(f => f.type.startsWith("image/"));
    if(files.length){ ev.preventDefault(); keepRange(); addPhotos(files); return; }
    const text = ev.clipboardData?.getData("text/plain");
    if(text != null && !ev.clipboardData.types.includes("text/html")) return;
    ev.preventDefault();
    document.execCommand("insertText", false, text || "");
  });
  document.execCommand("defaultParagraphSeparator", false, "p");
  for(const f of [doc, title, $("#html")]){ f.addEventListener("focus", placeTools); f.addEventListener("blur", () => setTimeout(placeTools, 50)); }
  document.addEventListener("selectionchange", keepRange);

  $("#t-format").onclick = () => { const f = $("#formats"); f.hidden = !f.hidden; $("#t-format").classList.toggle("on", !f.hidden); placeTools(); };
  for(const b of $$("#formats button")){
    b.addEventListener("mousedown", ev => ev.preventDefault());
    b.addEventListener("touchstart", ev => ev.preventDefault(), {passive: false});
    const run = () => {
      restoreRange();
      if(b.dataset.block) document.execCommand("formatBlock", false, `<${b.dataset.block}>`);
      else document.execCommand(b.dataset.cmd, false, null);
      changed();
    };
    b.addEventListener("touchend", ev => { ev.preventDefault(); run(); });
    b.addEventListener("click", run);
  }
  $("#t-photo").onclick = () => { keepRange(); $("#file").click(); };
  $("#file").onchange = ev => { const files = [...ev.target.files]; ev.target.value = ""; addPhotos(files); };
  $("#t-link").onclick = addLink;
  $("#t-html").onclick = toggleHTML;
  if(window.visualViewport){ visualViewport.addEventListener("resize", placeTools); visualViewport.addEventListener("scroll", placeTools); }

  // Coming back to the app: save what's open; after Google's hour is up, sign in again (it comes straight back here)
  document.addEventListener("visibilitychange", () => {
    if(document.hidden){ persistNow(); if(cur?.dirty && (cur.status === "NEW" || cur.status === "DRAFT")) saveRemote(cur, true); return; }
    if(!token() && S.email && clientId() && navigator.onLine) startSignIn();
    else if(ready() && !cur) refresh();
  });
  addEventListener("online", () => { if(cur?.dirty && (cur.status === "NEW" || cur.status === "DRAFT")) saveRemote(cur, true); });
}

async function start(){
  bind();
  let returned = false;
  try { returned = finishSignIn(); } catch(err) { toast(err.message); returned = "failed"; }
  if(returned === true) await afterSignIn();
  render();
  // Back from Google with a post open: open it again
  const resume = read("dispatch.resume", null);
  localStorage.removeItem("dispatch.resume");
  if(resume && local[resume]) startEditor({...local[resume]});
  if(!returned && !token() && S.email && clientId() && navigator.onLine){ startSignIn(); return; }
  if(ready()) refresh();
  // Anything written while signed out or offline goes up now
  if(token()) for(const l of Object.values(local)) if(l.dirty && (l.status === "NEW" || l.status === "DRAFT") && (!cur || cur.key !== l.key)) saveRemote({...l}, true);
  if("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
