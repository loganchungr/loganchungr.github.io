/* Markdown in Blogger posts, turned into formatting in the reader's browser.

   The blog's theme loads this file (see "Markdown on the blog" in README.md). It looks through each post for Markdown
   typed as plain text, in Blogger's editor or its HTML view, and formats it. Formatting, photos, links and embeds already
   in the post are moved as they are, never rewritten, and a paragraph with no Markdown in it isn't touched.

   It's a little stricter than standard Markdown, so ordinary writing isn't mistaken for it:
     - a list needs at least two items, so a lone line like "- San Francisco" stays as typed
     - *emphasis* starts and ends within one line, and not in the middle of a word
   Put a backslash before a character (\*) to show it as typed. Nothing inside <pre>, <code> or class="no-md" changes. */
(() => {
"use strict";
const POSTS = ".post-body";
const BLOCK = "p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,dl,table,blockquote,pre,hr,figure,section,article,center,form,video,audio,iframe,object,embed,script,style,noscript";
const SKIP = "pre,code,kbd,samp,script,style,noscript,textarea,svg,math,iframe,object,video,audio,.no-md";
// Things that show without any text, or that links and "Read more" point to
const SOLID = "img,video,audio,iframe,embed,object,svg,hr,input,button,a[name],[id]";

const HEADING = /^\s*(#{1,6})\s+(?=\S)/, QUOTE = /^\s*>\s?/, FENCE = /^\s*```\s*[\w+#-]*\s*$/;
const RULE = /^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/, ITEM = /^(\s*)(?:([-*+])|(\d{1,3})[.)])\s+(?=\S)/;
// A long dash (phones make them from hyphens) counts as an item only between two others, so "— Author" stays as typed
const DASHED = /^(\s*)(?:([-*+—–])|(\d{1,3})[.)])\s+(?=\S)/;

const isEl = n => n.nodeType === 1, isText = n => n.nodeType === 3;
const make = (tag, ...kids) => { const e = document.createElement(tag); e.append(...kids); return e; };
const blank = l => !l.text.trim() && !l.nodes.some(n => isEl(n) && (n.matches(SOLID) || n.querySelector(SOLID)));

/* ---- Lines ---- */
// No-break spaces (Blogger's editor adds them) count as spaces, and the invisible line separators phones paste are ignored
const clean = s => s.replace(/\u00a0/g, " ").replace(/[\u2028\u2029\u200b\ufeff]/g, m => m === "\u2028" || m === "\u2029" ? " " : "");
const line = (nodes, soft = false) => ({nodes, soft, text: clean(nodes.map(n => isEl(n) || isText(n) ? n.textContent : "").join(""))});

/* Splits nodes into lines at each <br>, even one inside a <span> or <b> (which is split in two). With raw, a line break
   in the HTML itself counts too, for Markdown pasted into the HTML view; those lines are marked soft. */
function split(nodes, raw){
  const out = [[]], soft = [false];
  const next = s => { out.push([]); soft.push(s); };
  for(const n of nodes){
    if(n.nodeName === "BR") next(false);
    else if(raw && isText(n) && n.data.includes("\n"))
      n.data.split("\n").forEach((t, i) => { if(i) next(true); if(t) out[out.length-1].push(document.createTextNode(t)); });
    else if(isEl(n) && !n.matches(SKIP) && n.querySelector("br")){
      split([...n.childNodes]).forEach((l, i) => {
        if(i) next(false);
        const part = i ? n.cloneNode(false) : n;
        if(i) part.removeAttribute("id");
        part.replaceChildren(...l.nodes);
        out[out.length-1].push(part);
      });
    }
    else out[out.length-1].push(n);
  }
  return out.map((l, i) => line(l, soft[i]));
}

// Takes the first n characters (a "# " or "- ") off a line
function strip(l, n){
  const cut = nodes => { for(const x of nodes){
    if(!n) return;
    if(isText(x)){ const k = Math.min(n, x.data.length); n -= k; x.data = x.data.slice(k); }
    else if(isEl(x)) cut([...x.childNodes]);
  } };
  cut(l.nodes);
  return line(l.nodes, l.soft);
}

/* ---- Blocks: headings, quotes, lists, dividers and code ---- */
// Groups lines into blocks: {type, from, to} (to isn't included). Reads only their text.
function structure(L){
  const out = [];
  const nextFull = i => { while(i < L.length && blank(L[i])) i++; return i; };
  for(let i = 0; i < L.length;){
    const t = L[i].text, from = i;
    let type = "text";
    if(FENCE.test(t)){
      let j = i + 1;
      while(j < L.length && !/^\s*```\s*$/.test(L[j].text)) j++;
      if(j < L.length){ type = "code"; i = j + 1; }
    }
    else if(RULE.test(t)){ type = "rule"; i++; }
    else if(HEADING.test(t)){ type = "heading"; i++; }
    else if(QUOTE.test(t)){
      type = "quote";
      do i++; while(i < L.length && (QUOTE.test(L[i].text) || L[i].soft && !blank(L[i]) && !starts(L[i].text) || blank(L[i]) && QUOTE.test(L[nextFull(i)]?.text || "")));
    }
    else if(ITEM.test(t)){
      const first = t.match(ITEM), kind = !!first[3];
      let items = 1, num = +first[3], j = i + 1;
      while(j < L.length){
        const k = nextFull(j), m = k < L.length && !RULE.test(L[k].text) && L[k].text.match(ITEM);
        if(m){
          const nested = m[1].length >= first[1].length + 2;
          if(!nested && (!!m[3] !== kind || kind && +m[3] !== num + 1 && +m[3] !== num)) break;
          if(!nested && kind) num = +m[3];
          items++; j = k + 1;
        }
        else if(!kind && k < L.length && DASHED.test(L[k].text) && first[2] === "-" && /^\s*-\s+\S/.test(L[nextFull(k + 1)]?.text || "")) j = k + 1;
        else if(k === j && L[j].soft && !starts(L[j].text)) j++;  // the rest of an item, wrapped in the HTML
        else break;
      }
      if(items > 1){ type = "list"; i = j; }
    }
    if(type === "text") i++;
    out.push({type, from, to: i});
  }
  return out;
}
const starts = t => HEADING.test(t) || QUOTE.test(t) || FENCE.test(t) || RULE.test(t) || ITEM.test(t);

// Lines of text back to back, with <br> between them (or a space, where the HTML only wrapped)
function flow(L){
  const out = [];
  L.forEach((l, i) => { if(i) out.push(l.soft ? document.createTextNode(" ") : document.createElement("br")); out.push(...inline(l.nodes)); });
  return out;
}

// Paragraphs: blank lines separate them. shell is the element the lines came from, whose style they keep.
function paragraphs(L, shell){
  const out = [];
  let run = [];
  const end = () => {
    if(!run.length) return;
    const p = shell ? shell.cloneNode(false) : make("p");
    p.removeAttribute("id");
    p.append(...flow(run)); out.push(p); run = [];
  };
  for(const l of L) if(blank(l)) end(); else run.push(l);
  end();
  return out;
}

function list(L){
  const root = {indent: 0, el: null}, stack = [];
  let li;
  for(const l of L){
    if(blank(l)) continue;
    const m = l.text.match(DASHED);
    if(!m){ li.append(" ", ...inline(l.nodes)); continue; }
    const indent = m[1].length;
    while(stack.length > 1 && indent < stack[stack.length-1].indent) stack.pop();
    if(!stack.length || indent >= stack[stack.length-1].indent + 2){
      const el = make(m[3] ? "ol" : "ul");
      if(m[3] && +m[3] !== 1) el.start = +m[3];
      if(li) li.append(el); else root.el = el;
      stack.push({indent, el});
    }
    li = make("li", ...inline(strip(l, m[0].length).nodes));
    stack[stack.length-1].el.append(li);
  }
  return root.el;
}

function block({type, from, to}, L){
  const part = L.slice(from, to);
  if(type === "rule") return make("hr");
  if(type === "code") return make("pre", make("code", part.slice(1, -1).map(l => l.text).join("\n")));
  if(type === "list") return list(part);
  if(type === "heading"){
    const m = part[0].text.match(HEADING);
    return make("h" + m[1].length, ...inline(strip(part[0], m[0].length).nodes));
  }
  const inner = part.map(l => { const m = l.text.match(QUOTE); return m ? strip(l, m[0].length) : l; });
  return make("blockquote", ...blocks(inner));
}

// Lines to finished elements. shellOf says which element a line of plain text came from.
function blocks(L, shellOf = () => null){
  const out = [];
  let text = [], shell = null;
  const end = () => { out.push(...paragraphs(text, shell)); text = []; };
  for(const b of structure(L)){
    if(b.type !== "text"){ end(); out.push(block(b, L)); continue; }
    const s = shellOf(L[b.from]);
    if(s !== shell) end();
    shell = s; text.push(L[b.from]);
  }
  end();
  return out;
}

/* ---- Inline: bold, italic, strikethrough, code, links and photos ---- */
const HOLD = 0xE000, held = c => c >= "\uE000" && c <= "\uF8FF";  // characters that stand for elements while text is read
const word = c => !!c && /[\p{L}\p{N}]/u.test(c), space = c => !c || /\s/.test(c);
const TAGS = {"*": [, "em", "strong"], "_": [, "em", "strong"], "~": [, , "s"]};

/* Formats a line's nodes and returns what should replace them. The line is read as one string in which each element is a
   single stand-in character, so Markdown can wrap around formatting that's already there: **see <i>this</i>**. */
function inline(nodes){
  const els = [];
  let s = "";
  for(const n of nodes){
    if(isText(n)) s += n.data.replace(/[\uE000-\uF8FF]/g, "\ufffd");
    else { s += String.fromCharCode(HOLD + els.length); els.push(n); }
  }
  for(const n of els) if(isEl(n) && !n.matches(SKIP) && !n.querySelector(BLOCK)) inside(n);
  return /[*_~`\\[]/.test(s) ? parse(s, els) : nodes;
}
// Formats an element's own text in place, a line at a time, if there's anything to format
function inside(el){
  if(el.nodeName === "A" && /^(https?:\/\/|www\.)\S+$/.test(el.textContent.trim())) return;  // a bare address
  inPlace([...el.childNodes]);
}
function inPlace(nodes){
  let run = [];
  const end = () => {
    if(!run.length) return;
    const parent = run[0].parentNode, at = document.createTextNode("");
    run[0].before(at);
    const now = inline(run);  // may move some of these nodes into new elements, so only the ones left behind are removed
    if(now === run) at.remove();
    else { for(const n of run) if(n.parentNode === parent) n.remove(); at.replaceWith(...now); }
    run = [];
  };
  for(const n of nodes) if(n.nodeName === "BR") end(); else run.push(n);
  end();
}

function parse(s, els){
  const out = [];
  let text = "";
  const flush = () => { if(text) out.push(document.createTextNode(text)); text = ""; };
  const add = n => { flush(); out.push(n); };
  for(let i = 0; i < s.length;){
    const c = s[i], rest = s.slice(i);
    let m;
    if(held(c)){ add(els[c.charCodeAt(0) - HOLD]); i++; continue; }
    if(m = rest.match(/^(?:https?:\/\/[^\s\uE000-\uF8FF]*[^\s\uE000-\uF8FF*_~.,;:!?)]|¯\\_\(ツ\)_\/¯)/)){ text += m[0]; i += m[0].length; continue; }
    if(m = rest.match(/^\\([\\`*_~[\]()#>+.!-])/)){ text += m[1]; i += 2; continue; }
    if(m = rest.match(/^(`+)([^`]|[^`].*?[^`])\1(?!`)/)){
      const code = make("code");
      for(const ch of m[2]) code.append(held(ch) ? els[ch.charCodeAt(0) - HOLD] : ch);
      code.normalize(); add(code); i += m[0].length; continue;
    }
    if(m = link(rest, els)){ add(m.node); i += m.length; continue; }
    if(TAGS[c]){
      const run = rest.match(/^([*_~])\1*/)[0].length, end = close(s, i, c, run);
      if(end){
        const kids = parse(s.slice(i + run, end - run), els);
        add(run === 3 ? make("strong", make("em", ...kids)) : make(TAGS[c][run], ...kids));
        i = end; continue;
      }
      text += s.slice(i, i + run); i += run; continue;
    }
    text += c; i++;
  }
  flush();
  return out;
}

// Where the emphasis that opens at i ends, just past its closing marks, or 0 if this isn't emphasis
function close(s, i, c, run){
  if(run > 3 || run === 3 && c === "~" || run < 3 && !TAGS[c][run]) return 0;
  if(word(s[i-1]) || space(s[i+run])) return 0;
  for(let j = i + run; j < s.length;){
    if(s[j] === "\\"){ j += 2; continue; }
    if(s[j] !== c){ j++; continue; }
    let n = 1; while(s[j+n] === c) n++;
    if((n === run || n === 3) && !space(s[j-1]) && !word(s[j+n])) return j + n;
    j += n;
  }
  return 0;
}

/* [text](address) and ![alt](address). Blogger's editor may have turned the address into a link already; then its address
   is used. Only web, mail and phone addresses and links within the blog are allowed. */
function link(s, els){
  const m = s.match(/^(!?)\[((?:\\.|[^\[\]\\]|\[[^\[\]]*\])*)\]\(\s*(?:<([^<>]*)>|((?:[^\s()]|\([^\s()]*\))+))(?:\s+["“]([^"”]*)["”])?\s*\)/);
  if(!m || !m[1] && !m[2].trim()) return null;
  let to = m[3] ?? m[4];
  if([...to].some(held)){
    const a = to.length === 1 && els[to.charCodeAt(0) - HOLD];
    if(!a || a.nodeName !== "A") return null;
    to = a.getAttribute("href") || "";
  }
  if(!/^(https?:|mailto:|tel:|\/|#)/i.test(to)) return null;
  let node;
  if(m[1]){
    node = make("img"); node.alt = [...m[2]].filter(c => !held(c)).join(""); node.loading = "lazy"; node.src = to;
  } else {
    node = make("a", ...parse(m[2], els)); node.href = to;
  }
  if(m[5]) node.title = m[5];
  return {node, length: m[0].length};
}

/* ---- Posts ---- */
const MARK = /[*_~`]\S|\[[^\]]+\]\(/;  // something that may be inline Markdown

/* Goes through an element's children. Text, and paragraphs holding only text, are read together, since a list or quote is
   often typed as one paragraph per line. Anything else ends the run, and is gone through on its own. */
function render(root){
  let run = [];
  const end = () => { if(run.length) convert(run); run = []; };
  for(const n of [...root.childNodes]){
    if(!isEl(n)){ loose(run, n); continue; }
    if(n.matches(SKIP)){ end(); continue; }
    const holds = n.querySelector(BLOCK);
    if(!n.matches(BLOCK)){ if(holds){ end(); render(n); } else loose(run, n); }
    else if(!holds && n.matches("p,div:not(.separator)")) run.push({el: n, nodes: [...n.childNodes]});
    else { end(); if(holds || n.matches("blockquote,center,td,section,article")) render(n); else inside(n); }
  }
  end();
}
// Text that isn't in a paragraph joins the text next to it
function loose(run, n){
  const last = run[run.length-1];
  if(last && !last.el) last.nodes.push(n); else run.push({el: null, nodes: [n]});
}

// A run's text as lines. A <br> that ends a paragraph doesn't show, so it isn't a line of its own.
function linesOf(u, nodes){
  const L = split(nodes, !u.el);
  if(u.el && L.length > 1 && !L[L.length-1].nodes.length) L.pop();
  return L;
}

function convert(run){
  // Read copies first (in a document of their own, so nothing loads twice), to leave alone whatever has no Markdown blocks
  const spare = document.implementation.createHTMLDocument("");
  let lines = [];
  for(const u of run) for(const l of linesOf(u, u.nodes.map(n => spare.importNode(n, true)))) lines.push(Object.assign(l, {unit: u}));
  for(const b of structure(lines)) if(b.type !== "text") for(const l of lines.slice(b.from, b.to)) l.unit.change = true;
  // An empty line typed beside a heading, list or quote goes, since those come with their own space
  const empty = u => u.el && lines.every(l => l.unit !== u || blank(l));
  run.filter((u, i) => empty(u) && (run[i-1]?.change || run[i+1]?.change)).forEach(u => { u.change = true; });
  // Markdown pasted into the HTML view also needs its paragraphs
  for(const u of run) if(!u.el){
    const own = lines.filter(l => l.unit === u), gap = own.findIndex((l, i) => i && l.soft && blank(l) && own.slice(0, i).some(x => !blank(x)));
    if(gap > 0 && own.slice(gap).some(l => !blank(l)) && own.some(l => MARK.test(l.text))) u.change = true;
  }

  // Then rebuild each stretch that has some, and format the rest in place
  for(let i = 0; i < run.length;){
    if(!run[i].change){
      const u = run[i++];
      if(u.el) inside(u.el); else inPlace(u.nodes);
      continue;
    }
    const units = [];
    while(i < run.length && run[i].change) units.push(run[i++]);
    const at = document.createTextNode("");
    (units[0].el || units[0].nodes[0]).before(at);
    const from = new Map();
    lines = [];
    for(const u of units){
      for(const n of u.el ? [u.el] : u.nodes) n.remove();
      for(const l of linesOf(u, u.nodes)){ from.set(l, u.el); lines.push(l); }
    }
    at.replaceWith(...blocks(lines, l => from.get(l)));
  }
}

function start(){
  for(const post of document.querySelectorAll(POSTS)){
    if(post.dataset.md || post.closest(".no-md")) continue;
    post.dataset.md = "done";
    try { render(post); } catch(err) { console.error("Markdown:", err); }  // one odd post doesn't stop the others
  }
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
