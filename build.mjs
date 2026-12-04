// codexofanyed — a tiny, dependency-free static blog builder.
// Usage: node build.mjs            → builds into ./dist
//        BASE=/repo node build.mjs → builds for a sub-path (e.g. GitHub Pages project site)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');
const BASE = (process.env.BASE || '').replace(/\/$/, '');
const REPO = process.env.GITHUB_REPOSITORY; // "owner/name" on GitHub Actions
let cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'site.config.json'), 'utf8'));

// `kitSite` is only for Motiflog's own homepage (the guide site). Copies of the template never see it.
const merge = (a, b) => {
  if (Array.isArray(b) || typeof b !== 'object' || b === null) return b;
  const o = { ...a };
  for (const k in b) o[k] = merge(a?.[k], b[k]);
  return o;
};
if (cfg.kitSite && (REPO ? REPO.toLowerCase() === (cfg.kitRepo || '').toLowerCase() : process.env.MOTIFLOG_KIT)) cfg = merge(cfg, cfg.kitSite);

// {owner} / {repo} placeholders → your GitHub account and repository, so a fresh copy is already "yours"
const [OWNER, RNAME] = REPO ? REPO.split('/') : [process.env.USER || 'me', path.basename(ROOT)];
const NICE = RNAME.toLowerCase() === `${OWNER}.github.io`.toLowerCase() ? OWNER : RNAME;
const fill = (v) => typeof v === 'string' ? v.replaceAll('{owner}', OWNER).replaceAll('{repo}', NICE)
  : Array.isArray(v) ? v.map(fill) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v;
cfg = fill(cfg);
const HIDDEN = new Set(cfg.hidePages || []);
const LANGS = Object.keys(cfg.langs);
// zero-config on GitHub Actions: site URL and repo link fill themselves in
cfg.url = (process.env.SITE_URL || cfg.url || '').replace(/\/$/, '');
cfg.github = cfg.github || (REPO ? `https://github.com/${REPO}` : '');
cfg.kit ||= { name: 'Motiflog', url: 'https://github.com/AnYejun/motiflog' };
cfg.nav ||= ['blog', 'about'];
const external = (h) => /^https?:/.test(h);
const ctaHref = (lang) => { const h = cfg.cta || '/blog/#latest'; return external(h) ? h : url(`/${lang}${h}`); };

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const url = (p) => `${BASE}${p}`;

// ---------- content ----------
async function readPosts() {
  const dir = path.join(ROOT, 'content/posts');
  const slugs = (await fs.readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  const posts = [];
  for (const slug of slugs) {
    const meta = JSON.parse(await fs.readFile(path.join(dir, slug, 'meta.json'), 'utf8'));
    if (meta.draft) continue;
    const body = {};
    for (const l of LANGS) {
      body[l] = await fs.readFile(path.join(dir, slug, `${l}.html`), 'utf8').catch(() => null);
    }
    posts.push({ slug, ...meta, body });
  }
  return posts.sort((a, b) => b.date.localeCompare(a.date));
}

function fmtDate(iso, lang) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

// ---------- pieces ----------
const MARK = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27.5" fill="none" stroke="currentColor" stroke-width="5"/><path class="pg-l" d="M14 24.5c6-2.6 12-2.3 16.4 1.2v19.6c-4.4-3.2-10.4-3.5-16.4-1.1z" fill="currentColor"/><path class="pg-r" d="M50 24.5c-6-2.6-12-2.3-16.4 1.2v19.6c4.4-3.2 10.4-3.5 16.4-1.1z" fill="currentColor"/><rect x="29.6" y="15" width="4.8" height="6.5" rx="2.4" fill="currentColor"/></svg>`;

const SUN = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>`;

const GH = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>`;

// Motiflog mark: a folded gathering of pages
const MOTIFLOG = `<svg class="motiflog" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C9.5 4.8 6.6 4.4 3.5 5v12.5c3.1-.6 6-.2 8.5 1.5 2.5-1.7 5.4-2.1 8.5-1.5V5c-3.1-.6-6-.2-8.5 1.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 6.5V19" stroke="currentColor" stroke-width="1.7"/></svg>`;

function thumb(post, lang) {
  const tag = esc(post[lang]?.tag || '');
  const t = post.thumb;
  let art = '';
  if (t === 'mark') art = `<div class="th-mark">${MARK}</div>`;
  else if (t === 'prompt')
    art = `<div class="th-prompt"><div class="th-pill"><span>${esc(post[lang]?.thumbText || '')}</span>${MARK}</div><div class="th-blocks"><i style="--w:3"></i><i style="--w:1.5"></i><i style="--w:3.2"></i><i style="--w:2"></i><i style="--w:2.8"></i><i style="--w:1.6"></i></div></div>`;
  else if (t === 'curve')
    art = `<svg class="th-curve" viewBox="0 0 320 160"><path d="M40 130 L100 30 M280 130 L220 30" class="h"/><path d="M40 130 C100 30, 220 30, 280 130" class="c"/><circle cx="40" cy="130" r="6"/><circle cx="100" cy="30" r="5" class="o"/><circle cx="220" cy="30" r="5" class="o"/><circle cx="280" cy="130" r="6"/></svg>`;
  else if (t === 'graph') {
    let lines = '', dots = '';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, r = 64;
      const x = (160 + Math.cos(a) * r * 1.6).toFixed(1), y = (80 + Math.sin(a) * r).toFixed(1);
      lines += `<line x1="${x}" y1="${y}" x2="160" y2="80"/>`;
      dots += `<circle cx="${x}" cy="${y}" r="4"/>`;
    }
    art = `<svg class="th-graph" viewBox="0 0 320 160">${lines}${dots}<circle cx="160" cy="80" r="13" class="o"/></svg>`;
  }
  return `<div class="thumb thumb-${t}"><span class="thumb-tag">${tag}</span>${art}</div>`;
}

function card(post, lang) {
  const L = cfg.langs[lang];
  const m = post[lang] || {};
  return `<a class="card" href="${url(`/${lang}/blog/${post.slug}/`)}">
    ${thumb(post, lang)}
    <p class="meta mono">${fmtDate(post.date, lang)} · ${esc(L.kinds[post.kind] || post.kind)}</p>
    <h3>${esc(m.title)}</h3>
    <p class="desc">${esc(m.lede)}</p>
  </a>`;
}

function layout({ lang, title, desc, path: p, body, active = '', bodyClass = '', head = '' }) {
  const L = cfg.langs[lang];
  const alt = LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${cfg.url}/${l}${p}">`).join('');
  const langItems = LANGS.map(
    (l) => `<a href="${url(`/${l}${p}`)}" data-lang="${l}" ${l === lang ? 'aria-current="true"' : ''}>${cfg.langs[l].label}<span>${cfg.langs[l].name}</span></a>`
  ).join('');
  const fullTitle = title ? `${title} — ${cfg.name}` : cfg.name;
  return `<!DOCTYPE html>
<html lang="${lang}" data-theme="dark" data-accent="${cfg.accent || 'mono'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc || L.heroSub)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc || L.heroSub)}">
<meta name="theme-color" content="#000000">
<meta name="generator" content="${cfg.kit.name}">
${alt}
<link rel="icon" href="${url('/assets/favicon.svg')}" type="image/svg+xml">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${url('/assets/style.css')}">${head}
<script>(function(){var t=localStorage.getItem('theme');if(t)document.documentElement.dataset.theme=t;})();</script>
</head>
<body class="${bodyClass}">
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${url(`/${lang}/`)}">${MARK}<span>${cfg.name}</span></a>
    <nav class="nav">
      ${cfg.nav.map((k) => `<a href="${url(`/${lang}/${k}/`)}" ${active === k ? 'aria-current="page"' : ''}>${esc(L.nav[k] || k)}</a>`).join('\n      ')}
      ${cfg.github ? `<a class="gh-btn" href="${cfg.github}" target="_blank" rel="noopener" data-repo="${esc(cfg.github.replace(/^https:\/\/github\.com\//, ''))}" aria-label="GitHub">${GH}<span class="gh-stars">GitHub</span></a>` : ''}
      <a class="pill" href="${ctaHref(lang)}">${L.cta}</a>
      <details class="lang"><summary>${L.label}<svg viewBox="0 0 12 12" width="10" height="10"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></summary><div class="lang-menu">${langItems}</div></details>
      <button class="theme-toggle" type="button" aria-label="${L.theme}">${SUN}</button>
    </nav>
  </div>
</header>
<main>
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <a class="brand small" href="${url(`/${lang}/`)}">${MARK}<span>${cfg.name}</span></a>
    <p>${esc(L.footer)}</p>
    ${cfg.github ? `<a class="mono" href="${cfg.github}">${L.source} ↗</a>` : ''}
    <a class="powered mono" href="${cfg.kit.url}">${L.poweredBy} <b>${MOTIFLOG}${esc(cfg.kit.name)}</b></a>
  </div>
</footer>
<script type="module" src="${url('/assets/site.js')}"></script>
</body>
</html>`;
}

// ---------- pages ----------
function heroEditor(lang, posts) {
  const L = cfg.langs[lang];
  const code = [
    `<span class="cm">${esc(L.editorComment)}</span>`,
    `<span class="kw">const</span> words = prompt.<span class="fn">split</span>(<span class="st">' '</span>)`,
    `<span class="kw">for</span> (<span class="kw">const</span> w <span class="kw">of</span> words) {`,
    `  <span class="fn">block</span>(w, { warm: <span class="kw">true</span> })`,
    `}`,
    `<span class="fn">draw</span>(<span class="fn">attention</span>(words))`,
  ];
  // visual width in `ch` (CJK glyphs are ~1.7ch wide in a mono font fallback)
  const lens = code.map((c) =>
    Math.ceil([...c.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, 'x')].reduce((s, ch) => s + (/[ㄱ-힝]/.test(ch) ? 1.7 : 1), 0))
  );
  const lines = code
    .map((c, i) => `<div class="code-line"><span class="no">${i + 1}</span><span class="type" style="--n:${lens[i]};--d:${i}">${c}</span></div>`)
    .join('');
  const list = posts.slice(0, 4).map((p, i) => `<a href="${url(`/${lang}/blog/${p.slug}/`)}" class="${i === 0 ? 'on' : ''}">${esc(p[lang]?.title)}</a>`).join('');
  return `<div class="app-window" aria-hidden="false">
    <div class="aw-side">
      <div class="aw-dots"><i></i><i></i><i></i></div>
      <p class="aw-label">${L.editorPosts}</p>
      <nav class="aw-list">${list}</nav>
    </div>
    <div class="aw-main">
      <div class="aw-bar">${MARK}<b>${cfg.name}</b><span class="mono">words.js</span></div>
      <div class="aw-code mono">${lines}</div>
    </div>
    <div class="aw-prev">
      <div class="aw-bar"><b>${L.editorPreview}</b></div>
      <div class="aw-blocks"><i style="--w:3"></i><i style="--w:1.6"></i><i style="--w:2.6"></i><i style="--w:1.4"></i><i style="--w:3.2"></i><i style="--w:2"></i><i style="--w:1.4"></i><i style="--w:2.4"></i></div>
    </div>
  </div>`;
}

function homePage(lang, posts) {
  const L = cfg.langs[lang];
  const body = `
<section class="hero">
  <div class="hero-field" data-illus="field"></div>
  <div class="hero-content">
    <div class="hero-mark">${MARK}</div>
    <h1>${esc(L.heroTitle)}</h1>
    <p class="hero-sub">${esc(L.heroSub)}</p>
    <div class="hero-actions"><a class="pill big" href="${cfg.cta ? ctaHref(lang) : '#latest'}">${L.cta}</a><span>${L.heroNote}</span></div>
  </div>
  ${heroEditor(lang, posts)}
</section>
${posts.length ? `<section class="wrap narrow section" id="latest">
  <p class="eyebrow">${L.latest}</p>
  <div class="grid">${posts.map((p) => card(p, lang)).join('')}</div>
</section>` : ''}`;
  return layout({ lang, title: '', path: '/', body, bodyClass: 'home' });
}

// Optional landing page: content/landing/<lang>.html replaces the home page when `"landing": true`.
// Inside it, {{cta}} {{base}} {{lang}} {{posts}} are filled in.
async function landingPage(lang, posts) {
  const L = cfg.langs[lang];
  let html = await fs.readFile(path.join(ROOT, 'content/landing', `${lang}.html`), 'utf8').catch(() => null);
  if (html === null) return null;
  html = html
    .replaceAll('{{cta}}', ctaHref(lang))
    .replaceAll('{{base}}', url(`/${lang}`))
    .replaceAll('{{lang}}', lang)
    .replaceAll('{{mark}}', MARK)
    .replaceAll('{{github}}', cfg.github || '#')
    .replaceAll('{{gh}}', GH)
    .replaceAll('{{posts}}', `<div class="grid">${posts.slice(0, 3).map((p) => card(p, lang)).join('')}</div>`);
  return layout({ lang, title: '', desc: L.heroSub, path: '/', body: html, bodyClass: 'home landing',
    head: `<link rel="stylesheet" href="${url('/assets/landing.css')}">` });
}

function blogPage(lang, posts) {
  const L = cfg.langs[lang];
  const body = `
<section class="wrap narrow page-head">
  <h1>${L.nav.blog}</h1>
  <p class="lead">${esc(L.blogDesc)}</p>
</section>
<section class="wrap narrow section" id="latest">
  <p class="eyebrow">${L.latest}</p>
  <div class="grid">${posts.map((p) => card(p, lang)).join('')}</div>
</section>`;
  return layout({ lang, title: L.nav.blog, desc: L.blogDesc, path: '/blog/', body, active: 'blog' });
}

function postPage(lang, post, posts) {
  const L = cfg.langs[lang];
  const m = post[lang] || {};
  const others = posts.filter((p) => p.slug !== post.slug).slice(0, 2);
  const body = `
<article class="post">
  <div class="post-head">
    <a class="back" href="${url(`/${lang}/blog/`)}">← ${L.back}</a>
    <p class="meta mono">${fmtDate(post.date, lang)} · ${esc(L.kinds[post.kind] || post.kind)}</p>
    <h1>${esc(m.title)}</h1>
    <p class="lede">${esc(m.lede)}</p>
  </div>
  <div class="prose">${post.body[lang] || ''}</div>
</article>
${others.length ? `<section class="wrap narrow section more"><p class="eyebrow">${L.more}</p><div class="grid">${others.map((p) => card(p, lang)).join('')}</div></section>` : ''}`;
  return layout({ lang, title: m.title, desc: m.lede, path: `/blog/${post.slug}/`, body, active: 'blog' });
}

// every folder in content/pages/<name>/ becomes /<lang>/<name>/
async function pageFor(lang, name) {
  const L = cfg.langs[lang];
  const html = await fs.readFile(path.join(ROOT, 'content/pages', name, `${lang}.html`), 'utf8').catch(() => null);
  if (html === null) return null;
  const title = L.nav[name] || name;
  const body = `<article class="post page-${name}"><div class="post-head"><h1>${esc(title)}</h1></div><div class="prose">${html}</div></article>`;
  return layout({ lang, title, path: `/${name}/`, body, active: name });
}

function notFound(lang) {
  const L = cfg.langs[lang];
  const body = `<section class="wrap narrow page-head nf"><p class="mono meta">404</p><h1>${esc(L.notFound)}</h1><p><a class="pill big" href="${url(`/${lang}/`)}">${L.home}</a></p></section>`;
  return layout({ lang, title: '404', path: '/', body });
}

function rootRedirect() {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${cfg.name}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{background:#000;color:#f4efe6;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0}a{color:inherit;margin:0 .6em}</style>
<script>(function(){var s=localStorage.getItem('lang');var langs=${JSON.stringify(LANGS)};
var l=s&&langs.indexOf(s)>-1?s:(langs.filter(function(x){return (navigator.language||'').toLowerCase().indexOf(x)===0})[0]||'${cfg.defaultLang}');
location.replace('${BASE}/'+l+'/');})();</script></head>
<body><p>${LANGS.map((l) => `<a href="${url(`/${l}/`)}">${cfg.langs[l].name}</a>`).join('')}</p></body></html>`;
}

// ---------- write ----------
async function write(rel, content) {
  const f = path.join(OUT, rel);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, content);
}

const posts = await readPosts();
await fs.rm(OUT, { recursive: true, force: true });
await fs.cp(path.join(ROOT, 'static'), OUT, { recursive: true });
await write('index.html', rootRedirect());
await write('404.html', notFound(cfg.defaultLang));
await write('.nojekyll', '');
for (const lang of LANGS) {
  const ps = posts.filter((p) => p.body[lang]);
  await write(`${lang}/index.html`, (cfg.landing && (await landingPage(lang, ps))) || homePage(lang, ps));
  await write(`${lang}/blog/index.html`, blogPage(lang, ps));
  const pages = (await fs.readdir(path.join(ROOT, 'content/pages'), { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory());
  for (const d of pages) { if (HIDDEN.has(d.name)) continue; const html = await pageFor(lang, d.name); if (html) await write(`${lang}/${d.name}/index.html`, html); }
  for (const p of ps) await write(`${lang}/blog/${p.slug}/index.html`, postPage(lang, p, ps));
}
console.log(`built ${posts.length} posts × ${LANGS.length} langs → dist/ ${BASE ? `(base ${BASE})` : ''}`);
