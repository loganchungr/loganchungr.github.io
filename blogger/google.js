/* Google for Dispatch: signing in, Blogger (posts) and Drive (photos).
   Sign-in is Google's OAuth for browser apps: the page goes to Google and comes back with an access token in its
   address (#access_token=…). The token lasts an hour and is kept on the device; after that, signing in again is one
   tap (Google remembers the permission, so it comes straight back). Nothing here is secret: the client ID only works
   for the addresses listed with it in Google Cloud. */
const BLOGGER = "https://www.googleapis.com/blogger/v3";
const DRIVE = "https://www.googleapis.com/drive/v3", UPLOAD = "https://www.googleapis.com/upload/drive/v3";
// Blogger, the app's own files in Drive (photos), and your email address (so Google can sign you back in without asking which account)
export const SCOPES = ["https://www.googleapis.com/auth/blogger", "https://www.googleapis.com/auth/drive.file", "email"];
const TKEY = "dispatch.token", AKEY = "dispatch.auth";

export class GoogleError extends Error {
  constructor(status, message){ super(message); this.status = status; }
}

/* ---- Signing in ---- */
export function signIn(clientId, back, hint){
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(AKEY, JSON.stringify({state, back}));
  location.href = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
    client_id: clientId, redirect_uri: back, response_type: "token", scope: SCOPES.join(" "),
    include_granted_scopes: "true", state, ...(hint ? {login_hint: hint} : {}),
  });
}
// On the way back from Google. Returns true when a token arrived, false when the page wasn't opened by Google.
export function finishSignIn(){
  if(!/^#(access_token|error)=|[#&](access_token|error)=/.test(location.hash)) return false;
  const q = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname + location.search);
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(AKEY) || "{}"); localStorage.removeItem(AKEY); } catch(err) {}
  if(q.has("error")) throw new GoogleError(0, q.get("error") === "access_denied" ? "Google wasn’t connected." : `Google said: ${q.get("error")}`);
  if(!saved.state || q.get("state") !== saved.state) throw new GoogleError(0, "That sign-in didn’t match this device. Try signing in again.");
  const granted = (q.get("scope") || "").split(" ");
  const token = {value: q.get("access_token"), until: Date.now() + (Number(q.get("expires_in")) || 3600) * 1000 - 60000,
    drive: granted.includes(SCOPES[1])};
  localStorage.setItem(TKEY, JSON.stringify(token));
  return true;
}
export function token(){
  try { const t = JSON.parse(localStorage.getItem(TKEY) || "null"); return t && t.until > Date.now() ? t : null; } catch(err) { return null; }
}
export function signedInOnce(){ return !!localStorage.getItem(TKEY); }
export function signOut(){
  const t = token();
  if(t) fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(t.value), {method: "POST"}).catch(() => {});
  localStorage.removeItem(TKEY);
}

/* ---- Requests ---- */
async function call(url, opts = {}){
  const t = token();
  if(!t) throw new GoogleError(401, "Signed out.");
  let r;
  try {
    r = await fetch(url, {...opts, headers: {Authorization: "Bearer " + t.value, ...(opts.json ? {"Content-Type": "application/json"} : {}), ...opts.headers},
      body: opts.json ? JSON.stringify(opts.json) : opts.body});
  } catch(err) { throw new GoogleError(0, "Google can’t be reached. You may be offline."); }
  if(r.status === 401){ localStorage.removeItem(TKEY); throw new GoogleError(401, "Signed out."); }
  if(r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if(!r.ok) throw new GoogleError(r.status, j.error?.message || `Google answered ${r.status}.`);
  return j;
}
const qs = o => { const p = new URLSearchParams(); for(const [k, v] of Object.entries(o)) for(const x of [].concat(v)) if(x != null && x !== "") p.append(k, x); return p.toString(); };

export const me = () => call("https://www.googleapis.com/oauth2/v3/userinfo");

/* ---- Blogger ---- */
export const Blogger = {
  blogs: () => call(`${BLOGGER}/users/self/blogs?` + qs({fields: "items(id,name,url)"})).then(j => j.items || []),
  // status: "draft", "scheduled" or "live" (or several)
  list: (blog, status, pageToken) => call(`${BLOGGER}/blogs/${blog}/posts?` + qs({status, view: "ADMIN", fetchBodies: false, fetchImages: true,
    maxResults: 25, orderBy: status === "live" ? "published" : "updated", pageToken})),
  search: (blog, q) => call(`${BLOGGER}/blogs/${blog}/posts/search?` + qs({q, fetchBodies: false})),
  get: (blog, id) => call(`${BLOGGER}/blogs/${blog}/posts/${id}?` + qs({view: "ADMIN"})),
  insert: (blog, post, isDraft) => call(`${BLOGGER}/blogs/${blog}/posts?` + qs({isDraft}), {method: "POST", json: post}),
  patch: (blog, id, post) => call(`${BLOGGER}/blogs/${blog}/posts/${id}`, {method: "PATCH", json: post}),
  publish: (blog, id, publishDate) => call(`${BLOGGER}/blogs/${blog}/posts/${id}/publish?` + qs({publishDate}), {method: "POST"}),
  revert: (blog, id) => call(`${BLOGGER}/blogs/${blog}/posts/${id}/revert`, {method: "POST"}),
  remove: (blog, id) => call(`${BLOGGER}/blogs/${blog}/posts/${id}?useTrash=true`, {method: "DELETE"}),
};

/* ---- Drive: photos ----
   Blogger's API can't take photos, so they go to a "Dispatch photos" folder in your Google Drive, shared as "anyone
   with the link", and the post shows them from Google's image server. The app can only see files it made itself. */
const FOLDER = "Dispatch photos", FKEY = "dispatch.folder";
async function folder(){
  const known = localStorage.getItem(FKEY);
  if(known) return known;
  const found = await call(`${DRIVE}/files?` + qs({q: `name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`, fields: "files(id)", spaces: "drive"}));
  const id = found.files?.[0]?.id || (await call(`${DRIVE}/files?fields=id`, {method: "POST", json: {name: FOLDER, mimeType: "application/vnd.google-apps.folder"}})).id;
  localStorage.setItem(FKEY, id);
  return id;
}
export async function uploadPhoto(blob, name){
  const parent = await folder().catch(err => { localStorage.removeItem(FKEY); throw err; });
  const boundary = "dispatch" + Math.random().toString(36).slice(2);
  const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`, JSON.stringify({name, parents: [parent]}),
    `\r\n--${boundary}\r\nContent-Type: ${blob.type || "image/jpeg"}\r\n\r\n`, blob, `\r\n--${boundary}--`]);
  let file;
  try {
    file = await call(`${UPLOAD}/files?uploadType=multipart&fields=id`, {method: "POST", body, headers: {"Content-Type": `multipart/related; boundary=${boundary}`}});
  } catch(err) {
    if(err.status === 404){ localStorage.removeItem(FKEY); }  // the folder was deleted: make a new one next time
    throw err;
  }
  await call(`${DRIVE}/files/${file.id}/permissions`, {method: "POST", json: {role: "reader", type: "anyone"}});
  return `https://lh3.googleusercontent.com/d/${file.id}`;
}
