/* One-time export of every post to Blogger's import format, for moving the log to Blogger.

   Run the normal build first, then this:
     node build/build.js
     node build/blogger-export.js
   It writes blogger/blogger-import.xml, which Blogger reads at Settings → Manage blog → Import content.

   Posts are written as plain HTML, the way Blogger's own editor writes them, so imported and new posts look and work the
   same. All styling, and turning links into players, is done once for the whole blog by blogger/theme-gadget.html:
   - Photos: one after another, each centered (no grids), as Blogger's "Insert image" does. Photos in the repo are linked
     at PHOTO_BASE (below), since Blogger's import doesn't upload them.
   - YouTube and audio (Dropbox or anything else): a link on its own line. The gadget turns it into a player, so a new
     post only needs the link pasted on its own line, the same as before.
   - Hashtags become Blogger labels, and each #tag in the text links to that label's page.
   - The post's # Heading becomes the Blogger title, so it's taken out of the body. */
const fs = require("fs"), path = require("path");
const { esc, qa, entities } = require("./shared.js");

const ROOT = path.join(__dirname, ".."), SITE = path.join(ROOT, "_site"), OUT = path.join(ROOT, "blogger");
// Where the photos are served from once the site is off GitHub Pages: the repo's own files, which stay up as long as
// the repo is public. Change it to wherever the photos end up, e.g. "https://loganchungr.github.io/" while Pages is still on.
const PHOTO_BASE = process.env.PHOTO_BASE || "https://raw.githubusercontent.com/loganchungr/loganchungr.github.io/update-2/";
const AUTHOR = "Logan Chung", BLOG = "Loggin’ Chung";

if(!fs.existsSync(path.join(SITE, "posts.json"))){ console.error("Run node build/build.js first."); process.exit(1); }
const { posts } = JSON.parse(fs.readFileSync(path.join(SITE, "posts.json"), "utf8"));

const abs = src => /^entries\//.test(src) ? PHOTO_BASE + encodeURI(src) : src;
const attr = (tag, name) => entities((tag.match(new RegExp(`\\b${name}="([^"]*)"`)) || [, ""])[1]);
const line = (href, text) => `<p><a href="${qa(href)}">${esc(text || href)}</a></p>`;

function convert(html){
  let body = html.match(/<article>([\s\S]*)<\/article>/)[1];
  body = body.replace(/<h1>[\s\S]*?<\/h1>\s*/, "");  // the title is Blogger's
  body = body.replace(/<div class="photos(?: two)?">([\s\S]*?)<\/div>/g, "$1");  // grids become photos one after another
  body = body.replace(/<img\b[^>]*>/g, t => { const src = qa(abs(attr(t, "src")));  // linked to itself, as Blogger's editor does
    return `<div class="separator" style="clear: both; text-align: center;"><a href="${src}"><img alt="${qa(attr(t, "alt"))}" border="0" src="${src}" /></a></div>`; });
  body = body.replace(/<video\b[^>]*><\/video>/g, t => `<video controls="" playsinline="" preload="metadata" src="${qa(abs(attr(t, "src")))}"></video>`);
  body = body.replace(/<div class="video"><iframe\b[^>]*><\/iframe><\/div>/g, t => {
    const u = new URL(attr(t, "src")), id = u.pathname.split("/").pop(), start = u.searchParams.get("start");
    return line(`https://www.youtube.com/watch?v=${id}${start ? "&t=" + start : ""}`);
  });
  body = body.replace(/<figure class="track"><figcaption>([\s\S]*?)<\/figcaption>(<audio\b[^>]*>)<\/audio><\/figure>/g, (m, cap, a) => {
    const src = abs(attr(a, "src")), name = decodeURIComponent(new URL(src).pathname.split("/").pop()).replace(/\.[^.]+$/, "");
    return line(src, entities(cap) === name.replace(/[_+]/g, " ") ? "" : entities(cap));  // no caption written: just the link
  });
  // #tags link to the label's page on the new blog
  body = body.replace(/<a href="#" class="tag" data-tag="([^"]+)">/g, (m, t) => `<a href="/search/label/${encodeURIComponent(t)}">`);
  body = body.replace(/ target="_blank" rel="noopener"/g, "");
  return body.trim();
}

// Times: Blogger needs one, the site only has a day. Noon in New York, a minute apart in the order posted that day.
const perDay = {};
const entries = posts.map((p, i) => {
  const n = perDay[p.date] = (perDay[p.date] || 0) + 1;
  const when = new Date(`${p.date}T17:${String(n - 1).padStart(2, "0")}:00Z`).toISOString();
  const html = convert(fs.readFileSync(path.join(SITE, p.url), "utf8"));
  const tags = (p.tags || []).map(t => `<category scheme='http://www.blogger.com/atom/ns#' term='${esc(t)}'/>`).join("");
  return `<entry><id>tag:blogger.com,1999:blog-1.post-${i + 1}</id><published>${when}</published><updated>${when}</updated>` +
    `<category scheme='http://schemas.google.com/g/2005#kind' term='http://schemas.google.com/blogger/2008/kind#post'/>${tags}` +
    `<title type='text'>${p.untitled ? "" : esc(p.title)}</title><content type='html'>${esc(html)}</content>` +
    `<author><name>${esc(AUTHOR)}</name></author></entry>`;
});

const xml = `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom'><id>tag:blogger.com,1999:blog-1</id><updated>${new Date().toISOString()}</updated>` +
  `<title type='text'>${esc(BLOG)}</title><generator version='7.00' uri='http://www.blogger.com'>Blogger</generator>\n` +
  entries.join("\n") + "\n</feed>\n";
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "blogger-import.xml"), xml);
console.log(`blogger/blogger-import.xml: ${entries.length} posts, ${(xml.length / 1024).toFixed(0)} KB, photos from ${PHOTO_BASE}`);
