/* One-time export of every post to Blogger's import format, for moving the log to Blogger.

   Run the normal build first, then this:
     node build/build.js
     node build/blogger-export.js
   It writes blogger/blogger-import.xml, which Blogger reads at Settings → Manage blog → Import content.

   It takes the posts exactly as the site shows them (_site/posts/*.html and _site/posts.json), so every site rule
   (photo grids, YouTube lines, audio players, quotes) carries over. What changes for Blogger:
   - Photos, videos and audio files in the repo are linked at PHOTO_BASE (below), since Blogger's import doesn't upload them.
   - Hashtags become Blogger labels, and each #tag in the text links to that label's page.
   - The styles the site kept in site.css are written onto the tags themselves, so posts look right in any Blogger theme.
   - The post's # Heading becomes the Blogger title, so it's taken out of the body. */
const fs = require("fs"), path = require("path");
const { esc } = require("./shared.js");

const ROOT = path.join(__dirname, ".."), SITE = path.join(ROOT, "_site"), OUT = path.join(ROOT, "blogger");
// Where the photos are served from once the site is off GitHub Pages: the repo's own files, which stay up as long as
// the repo is public. Change it to wherever the photos end up, e.g. "https://loganchungr.github.io/" while Pages is still on.
const PHOTO_BASE = process.env.PHOTO_BASE || "https://raw.githubusercontent.com/loganchungr/loganchungr.github.io/update-2/";
const AUTHOR = "Logan Chung", BLOG = "Loggin’ Chung";

if(!fs.existsSync(path.join(SITE, "posts.json"))){ console.error("Run node build/build.js first."); process.exit(1); }
const { posts } = JSON.parse(fs.readFileSync(path.join(SITE, "posts.json"), "utf8"));

const S = {  // site.css and index.html's post styles, inline
  img: "display:block;max-width:100%;height:auto;margin:0 auto 1em",
  grid: n => `display:grid;grid-template-columns:repeat(${n},minmax(0,1fr));gap:.35rem;margin:0 0 1em`,
  cell: "display:block;width:100%;aspect-ratio:1;object-fit:cover;margin:0",
  video: "position:relative;aspect-ratio:16/9;margin:0 0 1em;background:#000",
  frame: "display:block;width:100%;height:100%;border:0",
  track: "margin:0 0 1em;padding:.75em .9em .8em;border:1px dotted #999",
  cap: "font-size:.8em;margin:0 0 .5em",
  audio: "display:block;width:100%",
};
const abs = src => /^entries\//.test(src) ? PHOTO_BASE + encodeURI(src) : src;

function convert(html){
  let body = html.match(/<article>([\s\S]*)<\/article>/)[1];
  body = body.replace(/<h1>[\s\S]*?<\/h1>\s*/, "");  // the title is Blogger's
  body = body.replace(/(<(?:img|video|audio)\b[^>]*?\bsrc=")([^"]*)"/g, (m, a, src) => a + abs(src.replace(/&amp;/g, "&")).replace(/&/g, "&amp;") + '"');
  // Photo grids: each square cropped like the site's
  body = body.replace(/<div class="photos( two)?">([\s\S]*?)<\/div>/g, (m, two, inner) =>
    `<div style="${S.grid(two ? 2 : 3)}">${inner.replace(/<(img|video)\b/g, `<$1 style="${S.cell}"`)}</div>`);
  body = body.replace(/<(img|video)\b(?![^>]*style=)/g, `<$1 style="${S.img}"`);  // lone photos and videos
  body = body.replace(/<div class="video">/g, `<div style="${S.video}">`).replace(/<iframe\b/g, `<iframe style="${S.frame}"`);
  body = body.replace(/<figure class="track"><figcaption>/g, `<figure style="${S.track}"><figcaption style="${S.cap}">♪ `)
    .replace(/<audio\b/g, `<audio style="${S.audio}"`);
  // #tags link to the label's page on the new blog
  body = body.replace(/<a href="#" class="tag" data-tag="([^"]+)">/g, (m, t) => `<a href="/search/label/${encodeURIComponent(t)}">`);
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
