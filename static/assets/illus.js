// Interactive illustrations. Each one is a function (element, lang) => void.
// Put <figure class="illus" data-illus="NAME"><figcaption>…</figcaption></figure> in a post,
// and add NAME → function to the `illustrations` export at the bottom.

const NS = 'http://www.w3.org/2000/svg';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tr = (lang, ko, en) => (lang === 'ko' ? ko : en);
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const MARK = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27.5" fill="none" stroke="currentColor" stroke-width="5"/><path class="pg-l" d="M14 24.5c6-2.6 12-2.3 16.4 1.2v19.6c-4.4-3.2-10.4-3.5-16.4-1.1z" fill="currentColor"/><path class="pg-r" d="M50 24.5c-6-2.6-12-2.3-16.4 1.2v19.6c4.4-3.2 10.4-3.5 16.4-1.1z" fill="currentColor"/><rect x="29.6" y="15" width="4.8" height="6.5" rx="2.4" fill="currentColor"/></svg>`;

export function svgEl(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
export function stage(fig, badge) {
  const s = document.createElement('div');
  s.className = 'stage';
  if (badge) s.dataset.badge = badge;
  fig.insertBefore(s, fig.querySelector('figcaption'));
  return s;
}
export function onVisible(el, cb) {
  new IntersectionObserver(([e]) => cb(e.isIntersecting), { threshold: 0.05 }).observe(el);
}
// A critically-soft spring: feels like paper, not like a robot.
export class Spring {
  constructor(v = 0, stiffness = 170, damping = 16) { this.v = v; this.t = v; this.vel = 0; this.k = stiffness; this.c = damping; }
  step(dt = 1 / 60) {
    if (reduced) { this.v = this.t; this.vel = 0; return this.v; }
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = Math.min(dt, 1 / 20) / n;
    for (let i = 0; i < n; i++) { const a = -this.k * (this.v - this.t) - this.c * this.vel; this.vel += a * h; this.v += this.vel * h; }
    return this.v;
  }
  get settled() { return Math.abs(this.v - this.t) < 1e-3 && Math.abs(this.vel) < 1e-3; }
}
function toSvgPoint(svg, e) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX; pt.y = e.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

/* ------------------------------------------------------------------ */
/* field — hero dot field that leans away from the cursor              */
/* ------------------------------------------------------------------ */
function field(el) {
  const c = document.createElement('canvas');
  el.appendChild(c);
  const ctx = c.getContext('2d');
  let W = 0, H = 0, pts = [], fg, ac, running = false, raf, t0 = performance.now();
  const m = { x: -9999, y: -9999, sx: -9999, sy: -9999, v: 0 };   // raw + smoothed pointer, speed
  const ripples = [];
  const colors = () => { fg = css('--fg'); ac = css('--accent'); };
  colors();
  document.addEventListener('themechange', () => { colors(); if (!running) draw(0); });

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = el.clientWidth; H = el.clientHeight;
    c.width = W * dpr; c.height = H * dpr;
    c.style.width = W + 'px'; c.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pts = [];
    const s = W < 700 ? 22 : 26;
    for (let y = s; y < H; y += s) for (let x = s / 2; x < W; x += s)
      pts.push({ ox: x, oy: y, x, y, vx: 0, vy: 0, ph: Math.random() * 6.28, sz: 0.8 + Math.random() * 0.7 });
    draw(0);
  }
  new ResizeObserver(resize).observe(el);
  const host = el.parentElement;
  const local = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  host.addEventListener('pointermove', (e) => { [m.x, m.y] = local(e); if (m.sx < -999) { m.sx = m.x; m.sy = m.y; } });
  host.addEventListener('pointerleave', () => { m.x = m.y = -9999; });
  host.addEventListener('pointerdown', (e) => { const [x, y] = local(e); ripples.push({ x, y, r: 0, life: 1 }); });

  function step(time) {
    const T = time / 1000;
    // smooth the pointer so the field follows like water, not like a cursor
    const px = m.sx, py = m.sy;
    if (m.x < -999) { m.sx = m.sy = -9999; } else { m.sx = lerp(m.sx, m.x, 0.14); m.sy = lerp(m.sy, m.y, 0.14); }
    m.v = lerp(m.v, Math.min(1, Math.hypot(m.sx - px, m.sy - py) / 30), 0.1);
    for (const r of ripples) { r.r += 7; r.life *= 0.965; }
    while (ripples.length && ripples[0].life < 0.03) ripples.shift();
    const R = 140 + m.v * 80;
    for (const p of pts) {
      // idle: a slow wind drifting across the field
      const wx = Math.sin(T * 0.55 + p.oy * 0.012 + p.ox * 0.004) * 3.2;
      const wy = Math.cos(T * 0.45 + p.ox * 0.01 + p.ph) * 2.2;
      const dx = p.x - m.sx, dy = p.y - m.sy, d = Math.hypot(dx, dy) || 1;
      if (d < R) { const f = (1 - d / R) ** 2 * (1.6 + m.v * 2.6); p.vx += (dx / d) * f; p.vy += (dy / d) * f; }
      for (const r of ripples) {
        const rx = p.x - r.x, ry = p.y - r.y, rd = Math.hypot(rx, ry) || 1, band = Math.abs(rd - r.r);
        if (band < 40) { const f = (1 - band / 40) * r.life * 2.4; p.vx += (rx / rd) * f; p.vy += (ry / rd) * f; }
      }
      p.vx += (p.ox + wx - p.x) * 0.028; p.vy += (p.oy + wy - p.y) * 0.028;
      p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx; p.y += p.vy;
    }
  }
  function draw(time) {
    ctx.clearRect(0, 0, W, H);
    const T = time / 1000;
    for (const p of pts) {
      const d = Math.hypot(p.x - m.sx, p.y - m.sy);
      const k = Math.max(0, 1 - d / 240) ** 1.5;
      const disp = Math.min(1, Math.hypot(p.x - p.ox, p.y - p.oy) / 14);
      const fade = Math.min(1, (p.oy / H) * 1.3);
      const tw = 0.5 + 0.5 * Math.sin(T * 1.3 + p.ph);           // a faint twinkle
      ctx.globalAlpha = 0.06 + fade * 0.12 + tw * 0.04 + k * 0.55 + disp * 0.25;
      ctx.fillStyle = k + disp > 0.25 ? ac : fg;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.sz + k * 1.8 + disp * 0.8, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function loop(time) { step(time - t0); draw(time - t0); raf = requestAnimationFrame(loop); }
  if (!reduced) onVisible(el, (v) => {
    if (v && !running) { running = true; raf = requestAnimationFrame(loop); }
    else if (!v && running) { running = false; cancelAnimationFrame(raf); }
  });
}

/* ------------------------------------------------------------------ */
/* codex — a book whose pages you flip by dragging                     */
/* ------------------------------------------------------------------ */
function codex(fig, lang) {
  const st = stage(fig, tr(lang, '드래그 · 탭', 'drag · tap'));
  const words = tr(lang, ['생각', '선', '블록', '빛', '리듬', '시선'], ['idea', 'line', 'block', 'light', 'rhythm', 'gaze']);
  const backs = tr(lang, ['접어두기', '이어서', '다음 장', '천천히', '다시', '마지막'], ['fold', 'and then', 'next', 'slowly', 'again', 'last']);
  const N = words.length;
  const svg = svgEl('svg', { viewBox: '0 0 640 400', role: 'img', 'aria-label': tr(lang, '넘겨볼 수 있는 책', 'A book you can flip') }, st);
  svgEl('ellipse', { cx: 320, cy: 364, rx: 272, ry: 14, fill: '#000', opacity: 0.28 }, svg);
  const R = 'M320 62 Q445 44 572 54 L572 338 Q445 328 320 346 Z';
  const Lp = 'M320 62 Q195 44 68 54 L68 338 Q195 328 320 346 Z';
  const lines = (g, x0, x1, y0, n, seed = 1) => {
    for (let k = 0; k < n; k++) {
      const w = (x1 - x0) * (0.55 + (((k + 1) * 37 * seed) % 45) / 100);
      svgEl('rect', { x: x0, y: y0 + k * 16, width: Math.min(w, x1 - x0), height: 6, rx: 3, class: 'bk-line' }, g);
    }
  };
  // base pages
  const baseL = svgEl('g', {}, svg);
  svgEl('path', { d: Lp, class: 'bk-face' }, baseL);
  svgEl('text', { x: 104, y: 112, class: 'bk-word' }, baseL).textContent = 'codex';
  svgEl('text', { x: 104, y: 136, class: 'bk-no' }, baseL).textContent = 'of anyed';
  lines(baseL, 104, 284, 180, 7, 3);
  const baseR = svgEl('g', {}, svg);
  svgEl('path', { d: R, class: 'bk-face' }, baseR);
  svgEl('circle', { cx: 446, cy: 180, r: 34, class: 'bk-glyph-s' }, baseR);
  svgEl('text', { x: 446, y: 268, class: 'bk-no', 'text-anchor': 'middle' }, baseR).textContent = tr(lang, '끝 — 다음 글에서', 'fin — see you next post');

  const glyph = (g, i) => {
    const cx = 446, cy = 170;
    if (i === 0) svgEl('circle', { cx, cy, r: 40, class: 'bk-glyph' }, g);
    if (i === 1) svgEl('path', { d: `M${cx - 62} ${cy} q15.5 -34 31 0 t31 0 t31 0 t31 0`, class: 'bk-glyph-s' }, g);
    if (i === 2) [[-58, 34], [-18, 22], [10, 48]].forEach(([dx, w], k) => svgEl('rect', { x: cx + dx, y: cy - 22 + (k % 2) * 8, width: w, height: 40, rx: 7, class: 'bk-glyph' }, g));
    if (i === 3) {
      svgEl('circle', { cx, cy, r: 22, class: 'bk-glyph' }, g);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        svgEl('line', { x1: cx + Math.cos(a) * 34, y1: cy + Math.sin(a) * 34, x2: cx + Math.cos(a) * 46, y2: cy + Math.sin(a) * 46, class: 'bk-glyph-s' }, g);
      }
    }
    if (i === 4) [18, 44, 28, 60, 36, 22].forEach((h, k) => svgEl('rect', { x: cx - 55 + k * 19, y: cy - h / 2, width: 10, height: h, rx: 5, class: 'bk-glyph' }, g));
    if (i === 5) {
      svgEl('path', { d: `M${cx - 56} ${cy} Q${cx} ${cy - 44} ${cx + 56} ${cy} Q${cx} ${cy + 44} ${cx - 56} ${cy} Z`, class: 'bk-glyph-s' }, g);
      svgEl('circle', { cx, cy, r: 13, class: 'bk-glyph' }, g);
    }
  };

  const pages = [];
  for (let i = 0; i < N; i++) {
    const g = svgEl('g', { class: 'bk-page' }, svg);
    const front = svgEl('g', {}, g);
    svgEl('path', { d: R, class: 'bk-face' }, front);
    svgEl('text', { x: 548, y: 92, class: 'bk-no', 'text-anchor': 'end' }, front).textContent = String(i + 1).padStart(2, '0');
    glyph(front, i);
    svgEl('text', { x: 446, y: 262, class: 'bk-word', 'text-anchor': 'middle' }, front).textContent = words[i];
    lines(front, 360, 534, 284, 2, i + 2);
    const back = svgEl('g', { transform: 'translate(640 0) scale(-1 1)' }, g);
    svgEl('path', { d: Lp, class: 'bk-face' }, back);
    svgEl('text', { x: 104, y: 92, class: 'bk-no' }, back).textContent = backs[i];
    lines(back, 104, 284, 120, 11, i + 5);
    const shade = svgEl('path', { d: R, fill: '#000', opacity: 0, 'pointer-events': 'none' }, g);
    pages.push({ g, front, back, shade });
  }
  svgEl('line', { x1: 320, y1: 62, x2: 320, y2: 346, class: 'bk-spine' }, svg);

  // controls
  const ctr = document.createElement('div');
  ctr.className = 'controls';
  ctr.innerHTML = `<label>${tr(lang, '페이지', 'Page')}<input type="range" min="0" max="${N}" step="0.01" value="0"><output>0 / ${N}</output></label>`;
  st.appendChild(ctr);
  const range = ctr.querySelector('input'), out = ctr.querySelector('output');

  const sp = new Spring(0, 90, 11);   // a little floppy, like real paper
  let cur = 0, target = 0, drag = null, last = performance.now(), touched = 0;
  function render() {
    const right = [], left = [];
    pages.forEach((p, i) => {
      const a = clamp(cur - i, 0, 1) * Math.PI;
      const s = Math.cos(a), lift = Math.sin(a);
      const sk = (s >= 0 ? -1 : 1) * lift * 7;
      p.g.setAttribute('transform', `translate(320 ${-lift * 16}) skewY(${sk.toFixed(2)}) scale(${s.toFixed(4)} 1) translate(-320 0)`);
      p.front.style.display = s >= 0 ? '' : 'none';
      p.back.style.display = s < 0 ? '' : 'none';
      p.shade.setAttribute('opacity', (lift * 0.32).toFixed(3));
      (a <= Math.PI / 2 ? right : left).push(i);
    });
    right.sort((a, b) => b - a).forEach((i) => svg.insertBefore(pages[i].g, svg.lastChild));
    left.sort((a, b) => a - b).forEach((i) => svg.insertBefore(pages[i].g, svg.lastChild));
    range.value = cur;
    out.textContent = `${Math.round(cur)} / ${N}`;
  }
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (drag) { sp.v = sp.t = cur; sp.vel = 0; }
    else {
      // when nobody touches the book, the next page corner breathes a little
      const idle = Date.now() - touched > 3500 && target < N && !reduced;
      sp.t = clamp(target + (idle ? 0.06 + 0.05 * Math.sin(now / 700) : 0), 0, N);
      cur = clamp(sp.step(dt), -0.08, N + 0.08);
    }
    render();
    if (drag || !sp.settled || vis) requestAnimationFrame(tick); else ticking = false;
  }
  let vis = false;
  let ticking = false;
  const kick = () => { if (!ticking) { ticking = true; last = performance.now(); requestAnimationFrame(tick); } };

  svg.addEventListener('pointerdown', (e) => {
    svg.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, p: cur, moved: false }; touched = Date.now();
    kick();
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const w = svg.getBoundingClientRect().width;
    const dx = drag.x - e.clientX;
    if (Math.abs(dx) > 5) drag.moved = true;
    const next = clamp(drag.p + dx / (w * 0.32), 0, N);
    drag.vel = lerp(drag.vel || 0, (next - cur) * 60, 0.3);
    cur = target = next;
  });
  const end = (e) => {
    if (!drag) return;
    if (!drag.moved) {
      const r = svg.getBoundingClientRect();
      target = clamp(Math.round(cur) + (e.clientX - r.left > r.width / 2 ? 1 : -1), 0, N);
    } else {
      // fling: the release velocity decides which way the page falls
      target = clamp(Math.round(cur + (drag.vel || 0) * 0.25), 0, N);
    }
    touched = Date.now();
    drag = null;
    kick();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  range.addEventListener('input', () => { target = cur = sp.v = sp.t = +range.value; touched = Date.now(); render(); });
  range.addEventListener('change', () => { target = Math.round(+range.value); kick(); });
  render();
  let opened = false;
  onVisible(st, (v) => { vis = v; if (v) kick(); if (v && !opened) { opened = true; setTimeout(() => { target = 1; kick(); }, 600); } });
}

/* ------------------------------------------------------------------ */
/* tokens — a sentence becomes blocks; blocks look at each other       */
/* ------------------------------------------------------------------ */
function tokens(fig, lang) {
  const st = stage(fig, tr(lang, '입력 · 호버', 'type · hover'));
  st.innerHTML = `<div class="tk-wrap">
    <label class="tk-input"><input type="text" spellcheck="false" aria-label="${tr(lang, '문장 입력', 'Type a sentence')}">${MARK}</label>
    <div class="tk-stage"><svg class="tk-arcs"></svg><div class="tk-row"></div></div>
    <p class="tk-read mono" aria-live="polite"></p></div>`;
  const input = st.querySelector('input'), row = st.querySelector('.tk-row'), arcs = st.querySelector('.tk-arcs'),
    read = st.querySelector('.tk-read'), stg = st.querySelector('.tk-stage');
  input.value = tr(lang, '아침 산책을 영화처럼 만들어줘', 'make my morning walk feel like a film');

  const tokenize = (s) => {
    const out = [];
    s.trim().split(/\s+/).filter(Boolean).forEach((w) => {
      const ko = /[가-힣]/.test(w), chars = [...w], size = ko ? 2 : 4;
      if (chars.length <= (ko ? 2 : 5)) out.push(w);
      else for (let k = 0; k < chars.length; k += size) out.push(chars.slice(k, k + size).join(''));
    });
    return out.slice(0, 24);
  };
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0) % 50257; };
  const score = (a, b, i, j) => {
    const A = new Set([...a.toLowerCase()]), B = new Set([...b.toLowerCase()]);
    const shared = [...B].filter((c) => A.has(c)).length;
    return 0.6 * (shared / Math.max(A.size, B.size, 1)) + 0.4 * Math.exp(-Math.abs(i - j) / 2.2);
  };

  let toks = [], cur = 0, lastUser = 0;
  function build() {
    toks = tokenize(input.value);
    row.innerHTML = '';
    toks.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'tk'; b.type = 'button'; b.style.setProperty('--i', i);
      b.innerHTML = `${t.replace(/[<&]/g, '')}<small>${hash(t)}</small>`;
      const pick = () => { lastUser = Date.now(); focus(i); };
      b.addEventListener('pointerenter', pick);
      b.addEventListener('focus', pick);
      b.addEventListener('click', pick);
      row.appendChild(b);
    });
    focus(0);
  }
  function focus(i) {
    if (!toks.length) { arcs.innerHTML = ''; read.textContent = ''; return; }
    cur = i = clamp(i, 0, toks.length - 1);
    const sc = toks.map((t, j) => (j === i ? 0 : score(toks[i], t, i, j)));
    const max = Math.max(...sc, 0.001);
    const btns = [...row.children];
    const base = stg.getBoundingClientRect();
    arcs.setAttribute('viewBox', `0 0 ${base.width} ${base.height}`);
    arcs.innerHTML = '';
    const pos = btns.map((b) => { const r = b.getBoundingClientRect(); return { x: r.left - base.left + r.width / 2, y: r.top - base.top }; });
    let best = -1;
    btns.forEach((b, j) => {
      const s = j === i ? 1 : sc[j] / max;
      b.style.setProperty('--a', s.toFixed(3));
      b.classList.toggle('on', j === i);
      if (j === i || s < 0.12) return;
      if (best < 0 || sc[j] > sc[best]) best = j;
      const a = pos[i], c = pos[j];
      const h = 26 + Math.abs(c.x - a.x) * 0.3;
      const cy = Math.max(Math.min(a.y, c.y) - 2 * h, -40);
      const path = svgEl('path', {
        d: `M${a.x} ${a.y - 4} Q${(a.x + c.x) / 2} ${cy} ${c.x} ${c.y - 4}`,
        'stroke-width': (1 + 4 * s).toFixed(2), opacity: (0.12 + 0.88 * s * s).toFixed(3),
      }, arcs);
      const len = Math.ceil(path.getTotalLength()) + 2;
      path.style.setProperty('--len', len);
      path.style.setProperty('--i', Math.abs(j - i));
    });
    read.innerHTML = best < 0 ? '' :
      `<b>“${toks[i]}”</b> ${tr(lang, '이(가) 가장 많이 보는 블록', 'attends most to')} → <b>“${toks[best]}”</b> · ${(sc[best]).toFixed(2)}`;
  }
  input.addEventListener('input', () => { lastUser = Date.now(); build(); });
  new ResizeObserver(() => focus(cur)).observe(stg);
  let vis = false;
  onVisible(st, (v) => (vis = v));
  if (!reduced) setInterval(() => { if (vis && Date.now() - lastUser > 5000 && toks.length) focus((cur + 1) % toks.length); }, 1700);
  build();
}

/* ------------------------------------------------------------------ */
/* line — a cubic Bézier, with de Casteljau's construction             */
/* ------------------------------------------------------------------ */
function line(fig, lang) {
  const st = stage(fig, tr(lang, '점을 끌어보세요', 'drag the points'));
  const svg = svgEl('svg', { viewBox: '0 0 640 380' }, st);
  for (let x = 40; x < 640; x += 40) svgEl('line', { x1: x, y1: 0, x2: x, y2: 380, class: 'bz-grid' }, svg);
  for (let y = 40; y < 380; y += 40) svgEl('line', { x1: 0, y1: y, x2: 640, y2: y, class: 'bz-grid' }, svg);
  const P = [[90, 300], [170, 80], [470, 80], [550, 300]];      // where you put them
  const S = P.map((p) => [new Spring(p[0], 260, 20), new Spring(p[1], 260, 20)]);  // where they are
  const h1 = svgEl('line', { class: 'bz-handle' }, svg), h2 = svgEl('line', { class: 'bz-handle' }, svg);
  const curve = svgEl('path', { class: 'bz-curve' }, svg);
  const trace = svgEl('path', { class: 'bz-trace' }, svg);
  const l1 = [0, 1].map(() => svgEl('line', { class: 'bz-l1' }, svg));
  const l2 = [0, 1].map(() => svgEl('line', { class: 'bz-l2' }, svg));
  const m1 = [0, 1, 2].map(() => svgEl('circle', { r: 4, class: 'bz-m' }, svg));
  const m2 = [0, 1].map(() => svgEl('circle', { r: 5, class: 'bz-m2' }, svg));
  const dot = svgEl('circle', { r: 9, class: 'bz-dot' }, svg);
  const handles = P.map((_, k) => {
    const g = svgEl('g', {}, svg);
    const label = svgEl('text', { class: 'bz-label' }, g); label.textContent = 'P' + k;
    const c = svgEl('circle', { r: 10, class: 'bz-pt' + (k === 1 || k === 2 ? ' ctl' : '') }, g);
    const hit = svgEl('circle', { r: 26, class: 'bz-hit' }, g);
    hit.addEventListener('pointerenter', () => c.classList.add('drag'));
    hit.addEventListener('pointerleave', () => { if (!hit.hasPointerCapture?.(0)) c.classList.remove('drag'); });
    hit.addEventListener('pointerdown', (e) => {
      hit.setPointerCapture(e.pointerId);
      c.classList.add('drag');
      const move = (ev) => {
        const p = toSvgPoint(svg, ev);
        P[k] = [Math.round(clamp(p.x, 12, 628)), Math.round(clamp(p.y, 12, 368))];
        S[k][0].t = P[k][0]; S[k][1].t = P[k][1];
      };
      const up = () => { c.classList.remove('drag'); hit.removeEventListener('pointermove', move); hit.removeEventListener('pointerup', up); };
      hit.addEventListener('pointermove', move);
      hit.addEventListener('pointerup', up);
    });
    return { c, hit, label };
  });
  const ctr = document.createElement('div');
  ctr.className = 'controls';
  ctr.innerHTML = `<label>t<input type="range" min="0" max="1" step="0.001" value="0.5"><output>0.50</output></label><button class="btn-ghost" type="button"></button>`;
  st.appendChild(ctr);
  const code = document.createElement('pre');
  code.className = 'bz-code';
  st.appendChild(code);
  const spacer = document.createElement('div'); spacer.style.height = '24px'; st.appendChild(spacer);
  const range = ctr.querySelector('input'), out = ctr.querySelector('output'), btn = ctr.querySelector('button');
  let t = 0.5, playing = !reduced, ph = Math.PI / 2;
  const setBtn = () => (btn.textContent = playing ? tr(lang, '❚❚ 멈춤', '❚❚ Pause') : tr(lang, '▶ 재생', '▶ Play'));
  setBtn();

  const L = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const set = (el, a, b) => { el.setAttribute('x1', a[0]); el.setAttribute('y1', a[1]); el.setAttribute('x2', b[0]); el.setAttribute('y2', b[1]); };
  const at = (el, p) => { el.setAttribute('cx', p[0]); el.setAttribute('cy', p[1]); };
  const bez = (t) => { const a = L(P[0], P[1], t), b = L(P[1], P[2], t), c = L(P[2], P[3], t), d = L(a, b, t), e = L(b, c, t); return [L(d, e, t), [a, b, c], [d, e]]; };
  function update() {
    const Q = P; const P_ = S.map(([x, y]) => [x.v, y.v]);
    { const P = P_; draw(P, Q); }
  }
  function draw(P, Q) {
    set(h1, P[0], P[1]); set(h2, P[3], P[2]);
    curve.setAttribute('d', `M${P[0]} C${P[1]} ${P[2]} ${P[3]}`);
    let d = '';
    for (let k = 0; k <= 60; k++) { const [p] = bez((k / 60) * t); d += (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }
    trace.setAttribute('d', d);
    const [p, [a, b, c], [dd, e]] = bez(t);
    set(l1[0], a, b); set(l1[1], b, c); set(l2[0], dd, e);
    at(m1[0], a); at(m1[1], b); at(m1[2], c); at(m2[0], dd); at(m2[1], e); at(dot, p);
    handles.forEach((h, k) => {
      at(h.c, P[k]); at(h.hit, P[k]);
      h.label.setAttribute('x', P[k][0] + 16); h.label.setAttribute('y', P[k][1] - 14);
    });
    range.value = t; out.textContent = t.toFixed(2);
    const n = (q) => `<b>${q[0]} ${q[1]}</b>`;
    code.innerHTML = `&lt;path d="M ${n(Q[0])} C ${n(Q[1])}, ${n(Q[2])}, ${n(Q[3])}" /&gt;\nB(${t.toFixed(2)}) = (${p[0].toFixed(1)}, ${p[1].toFixed(1)})`;
  }
  range.addEventListener('input', () => { t = +range.value; playing = false; setBtn(); update(); });
  btn.addEventListener('click', () => { playing = !playing; if (playing) ph = Math.acos(clamp(1 - 2 * t, -1, 1)); setBtn(); });
  let vis = false;
  onVisible(st, (v) => (vis = v));
  let last = performance.now();
  (function loop(now = performance.now()) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (vis) {
      if (playing) {
        // ease in and out at the ends, like a pendulum
        ph += dt * 0.55; t = 0.5 - 0.5 * Math.cos(ph);
      }
      S.forEach(([x, y]) => { x.step(dt); y.step(dt); });
      update();
    }
    requestAnimationFrame(loop);
  })();
  update();
}

/* ------------------------------------------------------------------ */
/* topology — 1:1, 1:N, N:1, N:1+AI                                    */
/* ------------------------------------------------------------------ */
function topology(fig, lang) {
  const st = stage(fig, tr(lang, '모드를 바꿔보세요', 'switch the mode'));
  const svg = svgEl('svg', { viewBox: '0 0 640 400', role: 'img', 'aria-label': tr(lang, '관계의 위상 구조', 'Topology of relationships') }, st);
  const gE = svgEl('g', {}, svg), gN = svgEl('g', {}, svg);
  const NP = 15;
  let nid = 0;
  const mk = (cls, r) => ({ id: nid++, x: 320, y: 200, vx: 0, vy: 0, tx: 320, ty: 200, r, vr: 0, tr: r, ph: Math.random() * 6.28, el: svgEl('circle', { class: cls, r }, gN) });
  const people = Array.from({ length: NP }, () => mk('tp-node', 6));
  const hub = mk('tp-hub', 7);
  const aiG = svgEl('g', {}, gN);
  const aiRect = svgEl('rect', { width: 34, height: 34, rx: 9, class: 'tp-ai' }, aiG);
  const aiT = svgEl('text', { class: 'tp-ai-t', dy: 4 }, aiG); aiT.textContent = 'AI';
  const hubT = svgEl('text', { class: 'tp-hub-t', dy: 4 }, gN); hubT.textContent = tr(lang, '나', 'me');
  const ai = { x: 320, y: 200, vx: 0, vy: 0, tx: 320, ty: 200, o: 0, to: 0, ph: 0 };
  const humans = [hub, ...people];
  let edges = [];

  const ring = (k, n, rx = 240, ry = 150, cx = 320, cy = 200) => {
    const a = (k / n) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  };
  const MODES = {
    '1:1': {
      b: tr(lang, '1:1 — 개별적 노동', '1:1 — labour, one at a time'),
      s: tr(lang, '한 사람의 시간이 한 사람에게. 시간을 더 쓰는 것 말고는 늘릴 방법이 없다.', 'One person’s time, to one person. The only way to grow is to spend more hours.'),
      layout() {
        humans.forEach((h, k) => {
          const pair = k >> 1, side = k & 1, col = pair % 4, row = pair >> 2;
          h.tx = 110 + col * 140 + (side ? 30 : -30); h.ty = 130 + row * 150; h.tr = 6;
        });
        hub.tr = 8; ai.to = 0; ai.tx = 320; ai.ty = 200;
        edges = [];
        for (let k = 0; k < humans.length; k += 2) edges.push([humans[k], humans[k + 1], 'both']);
      },
    },
    '1:N': {
      b: tr(lang, '1:N — AI의 생산 구조', '1:N — how AI produces'),
      s: tr(lang, '하나의 시스템이 모두에게 개인화된 결과물을 공급한다. 공급은 사실상 무한해진다.', 'One system supplies a personalised result to everyone. Supply becomes nearly unlimited.'),
      layout() {
        humans.forEach((h, k) => { const [x, y] = ring(k, humans.length); h.tx = x; h.ty = y; h.tr = 6; });
        hub.tr = 8; ai.to = 1; ai.tx = 320; ai.ty = 200;
        edges = humans.map((h) => [ai, h, 'ai']);
      },
    },
    'N:1': {
      b: tr(lang, 'N:1 — 무대 위의 사람', 'N:1 — the person on stage'),
      s: tr(lang, '다수의 관심과 신뢰가 한 사람에게 모인다. 사람의 시간과 애착은 늘어나지 않는다.', 'Many people’s attention and trust flow to one person. Human time and affection do not scale.'),
      layout() {
        people.forEach((h, k) => { const [x, y] = ring(k, NP); h.tx = x; h.ty = y; h.tr = 6; });
        hub.tx = 320; hub.ty = 200; hub.tr = 20; ai.to = 0; ai.tx = 320; ai.ty = 200;
        edges = people.map((h) => [h, hub, '']);
      },
    },
    'N:1+AI': {
      b: tr(lang, 'N:1 + AI — 증폭된 인간', 'N:1 + AI — the amplified human'),
      s: tr(lang, '관계는 사람이 소유하고, 생산은 AI가 확장한다.', 'The human owns the relationships; AI extends what they can make.'),
      layout() {
        people.forEach((h, k) => { const [x, y] = ring(k, NP); h.tx = x; h.ty = y; h.tr = 6; });
        hub.tx = 280; hub.ty = 200; hub.tr = 22; ai.to = 1; ai.tx = 372; ai.ty = 200;
        edges = [...people.map((h) => [h, hub, '']), [hub, ai, 'ai'], ...people.map((h) => [ai, h, 'ai'])];
      },
    },
  };

  const cap = document.createElement('div'); cap.className = 'tp-caption';
  const ctr = document.createElement('div'); ctr.className = 'controls';
  ctr.innerHTML = `<div class="seg" role="group">${Object.keys(MODES).map((k) => `<button type="button" data-m="${k}">${k}</button>`).join('')}</div>`;
  st.append(cap, ctr);
  let mode = '1:1', auto = !reduced, lines = [];
  function setMode(m) {
    mode = m; changed = performance.now() / 1000;
    MODES[m].layout();
    cap.innerHTML = `<b>${MODES[m].b}</b><span>${MODES[m].s}</span>`;
    ctr.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
    gE.innerHTML = '';
    lines = edges.map(([a, b, cls]) => [a, b, svgEl('line', { class: 'tp-edge ' + cls }, gE)]);
  }
  ctr.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { auto = false; setMode(b.dataset.m); } });

  let changed = 0;
  // each node is its own little spring, released one after another
  const move = (n, T, dt, delay) => {
    if (reduced) { n.x = n.tx; n.y = n.ty; return; }
    if (T - changed < delay) return;
    const fx = Math.sin(T * 0.9 + n.ph) * 2.4, fy = Math.cos(T * 0.7 + n.ph * 1.3) * 2.4;  // idle float
    n.vx += ((n.tx + fx - n.x) * 120 - n.vx * 13) * dt; n.vy += ((n.ty + fy - n.y) * 120 - n.vy * 13) * dt;
    n.x += n.vx * dt; n.y += n.vy * dt;
  };
  let lastT = performance.now();
  function frame(now = performance.now()) {
    const dt = Math.min(0.04, (now - lastT) / 1000); lastT = now;
    const T = now / 1000;
    for (const h of humans) {
      move(h, T, dt, h.id * 0.025);
      if (reduced) h.r = h.tr; else { h.vr += ((h.tr - h.r) * 160 - h.vr * 12) * dt; h.r = Math.max(2, h.r + h.vr * dt); }
      h.el.setAttribute('cx', h.x.toFixed(1)); h.el.setAttribute('cy', h.y.toFixed(1)); h.el.setAttribute('r', h.r.toFixed(1));
    }
    move(ai, T, dt, 0.1); ai.o = lerp(ai.o, ai.to, reduced ? 1 : 0.08);
    aiG.setAttribute('transform', `translate(${ai.x.toFixed(1)} ${ai.y.toFixed(1)})`);
    aiG.setAttribute('opacity', ai.o.toFixed(2));
    aiRect.setAttribute('x', -17); aiRect.setAttribute('y', -17);
    hubT.setAttribute('x', hub.x.toFixed(1)); hubT.setAttribute('y', hub.y.toFixed(1));
    hubT.setAttribute('opacity', clamp((hub.r - 10) / 8, 0, 1).toFixed(2));
    for (const [a, b, el] of lines) {
      // trim the line so it starts/ends at the node's edge
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const ra = (a.r ?? 20) + 3, rb = (b.r ?? 20) + 3;
      el.setAttribute('x1', (a.x + (dx / d) * ra).toFixed(1)); el.setAttribute('y1', (a.y + (dy / d) * ra).toFixed(1));
      el.setAttribute('x2', (b.x - (dx / d) * rb).toFixed(1)); el.setAttribute('y2', (b.y - (dy / d) * rb).toFixed(1));
    }
  }
  let vis = false;
  onVisible(st, (v) => (vis = v));
  (function loop(now) { if (vis) frame(now); else lastT = now; requestAnimationFrame(loop); })(performance.now());
  const order = Object.keys(MODES);
  setInterval(() => { if (auto && vis) setMode(order[(order.indexOf(mode) + 1) % order.length]); }, 4200);
  setMode('1:1');
  frame();
}

/* ------------------------------------------------------------------ */
/* leverage — V = C · L · Q                                            */
/* ------------------------------------------------------------------ */
function leverage(fig, lang) {
  const st = stage(fig, tr(lang, '가설적 모형', 'toy model'));
  const nf = new Intl.NumberFormat(lang === 'ko' ? 'ko-KR' : 'en-US', { maximumFractionDigits: 0 });
  const cf = new Intl.NumberFormat(lang === 'ko' ? 'ko-KR' : 'en-US', { notation: 'compact', maximumFractionDigits: 1 });
  st.innerHTML = `<div class="lv">
    <div class="lv-big"><small>${tr(lang, '가상 가치 창출 지수 V', 'Hypothetical value index V')}</small><strong>0</strong></div>
    <div class="lv-row"><span>${tr(lang, 'AI 이전', 'Before AI')}</span><div class="lv-bar"><i></i></div><output></output></div>
    <div class="lv-row"><span>${tr(lang, 'AI 이후', 'With AI')}</span><div class="lv-bar after"><i></i></div><output></output></div>
    <p class="lv-formula">\\(V = C \\times L \\times Q\\)</p></div>
    <div class="controls">
      <label>${tr(lang, '관계 자본', 'Relational capital')} C<input type="range" data-k="c" min="2" max="6" step="0.01" value="4"><output></output></label>
      <label>${tr(lang, 'AI 레버리지', 'AI leverage')} L<input type="range" data-k="l" min="0" max="2" step="0.01" value="1"><output></output></label>
      <label>${tr(lang, '전환 계수', 'Conversion')} Q<input type="range" data-k="q" min="0.05" max="1" step="0.01" value="0.5"><output></output></label>
    </div>`;
  const big = st.querySelector('.lv-big strong');
  const [bBefore, bAfter] = st.querySelectorAll('.lv-bar i');
  const [oBefore, oAfter] = st.querySelectorAll('.lv-row output');
  const ins = [...st.querySelectorAll('.controls input')];
  let shown = { b: 0, a: 0 }, goal = { b: 0, a: 0 }, anim = 0;
  function roll() {
    shown.a = lerp(shown.a, goal.a, 0.12); shown.b = lerp(shown.b, goal.b, 0.12);
    if (Math.abs(shown.a - goal.a) < 0.5) shown = { ...goal };
    big.textContent = nf.format(shown.a);
    oBefore.textContent = cf.format(shown.b); oAfter.textContent = cf.format(shown.a);
    anim = shown.a !== goal.a ? requestAnimationFrame(roll) : 0;
  }
  function update() {
    const v = Object.fromEntries(ins.map((i) => [i.dataset.k, +i.value]));
    const C = Math.round(10 ** v.c), L = 10 ** v.l, Q = v.q;
    const before = C * Q, after = C * L * Q;
    ins[0].nextElementSibling.textContent = cf.format(C);
    ins[1].nextElementSibling.textContent = L.toFixed(L < 10 ? 1 : 0) + '×';
    ins[2].nextElementSibling.textContent = Q.toFixed(2);
    goal = { b: before, a: after };
    if (reduced) shown = { ...goal };
    if (!anim) anim = requestAnimationFrame(roll);
    const w = (x) => (Math.log10(x + 1) / 8) * 100 + '%';
    bBefore.style.width = w(before); bAfter.style.width = w(after);
  }
  ins.forEach((i) => i.addEventListener('input', update));
  update();
}


/* ------------------------------------------------------------------ */
/* deploy — template → Pages → Actions → live, with your own URL       */
/* ------------------------------------------------------------------ */
function deploy(fig, lang) {
  const st = stage(fig, tr(lang, '입력 · 재생', 'type · play'));
  const steps = tr(lang, ['템플릿 복사', 'Pages 켜기', '자동 빌드', '공개'], ['Use template', 'Enable Pages', 'Build', 'Live']);
  const X = [90, 240, 400, 550], Y = 118;
  const svg = svgEl('svg', { viewBox: '0 0 640 220', role: 'img', 'aria-label': tr(lang, '배포 과정', 'How deployment works') }, st);
  svgEl('line', { x1: X[0], y1: Y, x2: X[3], y2: Y, class: 'dp-rail' }, svg);
  const done = svgEl('line', { x1: X[0], y1: Y, x2: X[0], y2: Y, class: 'dp-done' }, svg);
  const icons = [
    'M-9 -11h12l6 6v16h-18z M3 -11v6h6',                       // file
    'M-10 -7h20v14h-20z M-10 -2h20',                            // window
    'M-6 -9l-6 9 6 9 M6 -9l6 9 -6 9',                           // code
    'M-10 0a10 10 0 1 0 20 0a10 10 0 1 0 -20 0 M-10 0h20 M0 -10c-5 6 -5 14 0 20 c5 -6 5 -14 0 -20', // globe
  ];
  const nodes = X.map((x, i) => {
    const g = svgEl('g', { transform: `translate(${x} ${Y})`, class: 'dp-node' }, svg);
    svgEl('circle', { r: 30, class: 'dp-bg' }, g);
    const ring = svgEl('circle', { r: 38, class: 'dp-ring' }, g);
    svgEl('path', { d: icons[i], class: 'dp-icon' }, g);
    const t = svgEl('text', { y: 66, class: 'dp-label', 'text-anchor': 'middle' }, g); t.textContent = steps[i];
    const n = svgEl('text', { y: -46, class: 'dp-no', 'text-anchor': 'middle' }, g); n.textContent = String(i + 1).padStart(2, '0');
    return { g, ring };
  });
  const packet = svgEl('circle', { r: 7, cx: X[0], cy: Y, class: 'dp-packet' }, svg);

  const box = document.createElement('div');
  box.className = 'dp-box';
  box.innerHTML = `<div class="dp-inputs">
      <label><span>${tr(lang, 'GitHub 아이디', 'GitHub username')}</span><input data-k="u" value="yourname" spellcheck="false" autocomplete="off"></label>
      <label><span>${tr(lang, '저장소 이름', 'Repository name')}</span><input data-k="r" value="blog" spellcheck="false" autocomplete="off"></label>
      <button class="btn-ghost" type="button">${tr(lang, '▶ 배포해보기', '▶ Deploy')}</button>
    </div>
    <div class="dp-browser"><i></i><i></i><i></i><span class="dp-url mono"></span><b class="dp-ok">✓</b></div>
    <p class="dp-hint"></p>`;
  st.appendChild(box);
  const [iu, ir] = box.querySelectorAll('input'), btn = box.querySelector('button');
  const urlEl = box.querySelector('.dp-url'), ok = box.querySelector('.dp-ok'), hint = box.querySelector('.dp-hint');
  const clean = (v) => v.trim().replace(/[^A-Za-z0-9._-]/g, '') || '…';
  const siteUrl = () => {
    const u = clean(iu.value), r = clean(ir.value);
    return r.toLowerCase() === `${u}.github.io`.toLowerCase() ? `https://${u.toLowerCase()}.github.io/` : `https://${u.toLowerCase()}.github.io/${r}/`;
  };
  const setHint = () => {
    const u = clean(iu.value);
    hint.innerHTML = tr(lang,
      `팁: 저장소 이름을 <b>${u}.github.io</b> 로 하면 주소가 더 짧아져요.`,
      `Tip: name the repository <b>${u}.github.io</b> for a shorter address.`);
  };

  // timeline: [time (s), x]
  const K = [[0, X[0]], [0.8, X[1]], [1.5, X[1]], [2.2, X[2]], [3.6, X[2]], [4.3, X[3]]];
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  let t0 = 0, playing = false, typed = 0;
  function at(t) {
    for (let i = 1; i < K.length; i++) if (t <= K[i][0]) {
      const [a, xa] = K[i - 1], [b, xb] = K[i];
      return lerp(xa, xb, ease((t - a) / (b - a || 1)));
    }
    return X[3];
  }
  function frame(now) {
    const t = reduced ? 9 : (now - t0) / 1000;
    const x = at(t);
    packet.setAttribute('cx', x.toFixed(1));
    packet.setAttribute('cy', (Y - Math.abs(Math.sin((x - X[0]) / 160 * Math.PI)) * 22).toFixed(1));
    done.setAttribute('x2', x.toFixed(1));
    nodes.forEach((n, i) => {
      n.g.classList.toggle('lit', x >= X[i] - 1);
      n.g.classList.toggle('busy', i === 2 && t > 2.2 && t < 3.6);
    });
    const full = siteUrl();
    if (t > 4.3) typed = Math.min(full.length, typed + 1); else typed = 0;
    urlEl.textContent = typed ? full.slice(0, typed) : (t > 0.1 ? tr(lang, '배포 중…', 'deploying…') : '');
    ok.classList.toggle('on', typed === full.length && typed > 0);
    if (t < 4.3 || typed < full.length) requestAnimationFrame(frame); else playing = false;
  }
  function play() { if (playing) return; playing = true; typed = 0; t0 = performance.now(); requestAnimationFrame(frame); }
  btn.addEventListener('click', () => { playing = false; requestAnimationFrame(() => play()); });
  [iu, ir].forEach((i) => i.addEventListener('input', () => {
    setHint();
    if (!playing) { typed = siteUrl().length; urlEl.textContent = siteUrl(); ok.classList.add('on'); }
  }));
  setHint();
  let seen = false;
  onVisible(st, (v) => { if (v && !seen) { seen = true; setTimeout(play, 400); } });
}

/* ------------------------------------------------------------------ */
/* dots — dotted particle drawings: wave · rings · grid · surface      */
/* used for post cards, post bands and the hero. data-variant picks.   */
/* ------------------------------------------------------------------ */
function dots(el) {
  const variant = el.dataset.variant || 'wave';
  const c = document.createElement('canvas');
  c.setAttribute('aria-hidden', 'true');
  el.appendChild(c);
  const ctx = c.getContext('2d');
  let W = 0, H = 0, A, B, running = false, raf, last = 0;
  const m = { x: -9999, y: -9999, sx: -9999, sy: -9999 };
  const seed = [...(el.closest('a')?.getAttribute('href') || variant)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = (i) => { const x = Math.sin(i * 12.9898 + seed * 0.001) * 43758.5453; return x - Math.floor(x); };
  const dark = el.hasAttribute('data-dark');
  const colors = () => { A = dark ? '#6d8bff' : (css('--dot-a') || '#2f5bff'); B = dark ? '#ff5a4a' : (css('--dot-b') || '#ef4444'); };
  colors();
  document.addEventListener('themechange', () => { colors(); if (!running) draw(0); });
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = el.clientWidth; H = el.clientHeight;
    if (!W || !H) return;
    c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(last);
  }
  new ResizeObserver(resize).observe(el);
  const host = el.closest('a, section, figure, .post') || el;
  host.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); m.x = e.clientX - r.left; m.y = e.clientY - r.top; });
  host.addEventListener('pointerleave', () => { m.x = m.y = -9999; });

  // one dot, nudged up near the pointer
  const dot = (x, y, a, size = 1.25) => {
    const dx = x - m.sx, dy = y - m.sy, d2 = dx * dx + dy * dy;
    if (d2 < 22000) y -= 16 * Math.exp(-d2 / 5000);
    ctx.globalAlpha = Math.min(1, dark ? a * 1.5 : a);
    ctx.fillRect(x, y, size, size);
  };

  const draw = (T) => {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    if (m.x < -999) { m.sx = m.sy = -9999; } else if (m.sx < -999) { m.sx = m.x; m.sy = m.y; } else { m.sx = lerp(m.sx, m.x, 0.12); m.sy = lerp(m.sy, m.y, 0.12); }
    const t = T / 1000;
    if (variant === 'wave') {
      const x0 = W * 0.28, K = 26;
      for (let r = 0; r < 2; r++) for (let k = 0; k < K; k++) {
        ctx.fillStyle = k % 6 === 3 ? B : A;
        const base = k % 6 === 3 ? 0.55 : 0.5;
        for (let x = x0; x < W; x += 4) {
          const u = (x - x0) / (W - x0), env = Math.pow(Math.sin(u * Math.PI), 0.9);
          const y = H / 2 + Math.sin(u * 7.2 + t * 0.45 + r * 2.6 + k * 0.045) * H * 0.26 * env + (k - K / 2) * (1.3 + r * 0.6) * env;
          dot(x, y, base * (0.35 + 0.65 * env));
        }
      }
    } else if (variant === 'rings') {
      const cx = W * 0.72, cy = H * 0.6;
      for (let i = 0; i < 20; i++) {
        const br = 1 + 0.025 * Math.sin(t * 0.8 - i * 0.35);
        const rx = (10 + Math.pow(i, 1.35) * 8) * br, ry = rx * 0.42, n = Math.max(24, Math.floor(rx * 0.9));
        ctx.fillStyle = i === 3 || i === 4 || i === 11 ? B : A;
        const fade = 1 - i / 22;
        for (let j = 0; j < n; j++) {
          if (i > 8 && rnd(i * 999 + j) < 0.35) continue;
          const a = (j / n) * Math.PI * 2 + i * 0.07;
          dot(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 0.6 * fade + 0.1);
        }
      }
    } else if (variant === 'grid') {
      const vx = W * 0.62, vy = H * 0.12;
      ctx.fillStyle = A;
      for (let j = 0; j <= 22; j++) {
        const ex = W * (-0.1 + j * 0.065), steps = 70;
        for (let s = 0; s < steps; s++) {
          const u = s / steps;
          dot(lerp(vx, ex, u), lerp(vy, H, u), 0.18 + 0.4 * u);
        }
      }
      for (let k = 0; k < 16; k++) {
        const kk = (k + (t * 0.25) % 1) / 16, y = vy + (H - vy) * Math.pow(kk, 1.9);
        const half = (y - vy) * 2.4;
        ctx.fillStyle = k % 3 === 1 ? B : A;
        for (let x = vx - half; x < vx + half; x += 5) if (x > 0 && x < W) dot(x, y, 0.15 + 0.5 * kk);
      }
    } else { // surface: a horizon sweeping up to the right
      const rows = 46;
      for (let i = 0; i < rows; i++) {
        const v = i / rows;
        const red = i > 7 && i % 3 === 0;
        ctx.fillStyle = red ? B : A;
        for (let x = 0; x < W; x += red ? 7 : 3.2) {
          const u = x / W;
          if (red && rnd(i * 7919 + Math.floor(x)) < 0.45) continue;
          const top = H * (0.62 - 0.58 * Math.pow(u, 0.55));
          const y = top + Math.pow(v, 1.7) * H * (0.15 + 1.25 * (1 - u)) + Math.sin(u * 9 + t * 0.6 + v * 4) * 3 * v;
          if (y > H + 2) continue;
          dot(x, y, red ? 0.55 * (1 - v * 0.6) : (0.65 - v * 0.55) * (0.4 + 0.6 * u));
        }
      }
    }
    ctx.globalAlpha = 1;
  };
  function loop(T) {
    if (T - last > 33) { last = T; draw(T); }   // ~30fps is plenty for drifting dots
    raf = requestAnimationFrame(loop);
  }
  onVisible(el, (v) => {
    if (reduced) { if (v) draw(0); return; }
    if (v && !running) { running = true; raf = requestAnimationFrame(loop); }
    else if (!v && running) { running = false; cancelAnimationFrame(raf); }
  });
}

/* ------------------------------------------------------------------ */
/* unbundle — AI climbs its stages over time; each stage takes the     */
/* tasks it can do. Jobs are bundles of tasks: watch what remains.     */
/* stages: OpenAI's five levels (2024) + Altman's 2025/26/27 outlook   */
/* + Amodei's "country of geniuses" (late 2026–27). Dashed = forecast. */
/* ------------------------------------------------------------------ */
function unbundle(fig, lang) {
  const NOW = 2026.93, Y0 = 2022, Y1 = 2029.5;
  const STAGES = [
    { y: 2022.9, k: 'L1', ko: ['대화', '자연스러운 말로 대화한다', 'ChatGPT 출시'], en: ['Chatbots', 'converses in natural language', 'ChatGPT launches'] },
    { y: 2024.7, k: 'L2', ko: ['추론', '사람 수준으로 문제를 푼다', '추론 모델의 등장'], en: ['Reasoners', 'solves problems at a human level', 'reasoning models arrive'] },
    { y: 2025.3, k: 'L3', ko: ['에이전트', '며칠씩 일을 맡아 수행한다', '실제 업무를 하는 에이전트'], en: ['Agents', 'carries out work for days on its own', 'agents doing real work'] },
    { y: 2026.6, k: 'L4', ko: ['혁신가', '새로운 것을 발견하고 발명한다', '예측 · 올트먼, 아모데이'], en: ['Innovators', 'discovers and invents', 'forecast · Altman, Amodei'] },
    { y: 2027.5, k: 'R', ko: ['로봇', '현실 세계에서 몸으로 일한다', '예측 · 올트먼'], en: ['Robots', 'works in the physical world', 'forecast · Altman'] },
    { y: 2028.6, k: 'L5', ko: ['조직', '한 회사의 일을 통째로 해낸다', '아무도 날짜를 모른다'], en: ['Organizations', 'does the work of a whole company', 'no one knows when'] },
  ];
  const R = { r: tr(lang, '책임', 'responsibility'), b: tr(lang, '몸', 'body'), p: tr(lang, '인격', 'personhood'), e: tr(lang, '관계', 'relationship') };
  // [task, stage key that takes it | null, what keeps it human]
  const JOBS = lang === 'ko' ? [
    ['번역가', [['초벌 번역', 'L1'], ['용어 통일', 'L1'], ['문장 다듬기', 'L2'], ['작가의 목소리 옮기기', null, 'p'], ['번역 공증에 서명', null, 'r']]],
    ['회계사', [['이상 거래 탐지', 'L2'], ['장부 정리', 'L3'], ['신고서 작성', 'L3'], ['절세 전략', 'L4'], ['감사 의견에 서명', null, 'r']]],
    ['개발자', [['반복 코드', 'L1'], ['디버깅', 'L2'], ['기능 구현', 'L3'], ['설계', 'L4'], ['무엇을 만들지 결정', null, 'r']]],
    ['외과의사', [['영상 판독', 'L2'], ['수술 계획', 'L4'], ['봉합 보조', 'R'], ['환자와의 대화', null, 'p'], ['결과를 책임지기', null, 'r']]],
    ['목사', [['설교문 초안', 'L1'], ['행정', 'L3'], ['상담', null, 'p'], ['장례와 결혼 집례', null, 'b'], ['공동체가 모이는 자리', null, 'e']]],
  ] : [
    ['Translator', [['First draft', 'L1'], ['Terminology', 'L1'], ['Line editing', 'L2'], ["Carrying the author's voice", null, 'p'], ['Signing a certified translation', null, 'r']]],
    ['Accountant', [['Fraud detection', 'L2'], ['Bookkeeping', 'L3'], ['Filing returns', 'L3'], ['Tax strategy', 'L4'], ['Signing the audit opinion', null, 'r']]],
    ['Developer', [['Boilerplate', 'L1'], ['Debugging', 'L2'], ['Building features', 'L3'], ['Architecture', 'L4'], ['Deciding what to build', null, 'r']]],
    ['Surgeon', [['Reading scans', 'L2'], ['Surgical planning', 'L4'], ['Assisted suturing', 'R'], ['Talking with the patient', null, 'p'], ['Answering for the outcome', null, 'r']]],
    ['Pastor', [['Drafting sermons', 'L1'], ['Administration', 'L3'], ['Counselling', null, 'p'], ['Funerals and weddings', null, 'b'], ['Being where a community gathers', null, 'e']]],
  ];
  const yearOf = Object.fromEntries(STAGES.map((s) => [s.k, s.y]));
  const X = (y) => ((y - Y0) / (Y1 - Y0)) * 100;
  const st = stage(fig);
  st.innerHTML = `
    <div class="tl-head"><b class="tl-year">2022</b><div class="tl-stage"><span class="tl-k"></span><strong></strong><small></small></div></div>
    <div class="tl-track">
      <i class="tl-line"></i><i class="tl-future" style="left:${X(NOW)}%"></i>
      <span class="tl-now" style="left:${X(NOW)}%">${tr(lang, '지금', 'now')}</span>
      ${STAGES.map((s) => `<button type="button" class="tl-dot${s.y > NOW ? ' fc' : ''}" data-k="${s.k}" style="left:${X(s.y)}%" aria-label="${s[lang === 'ko' ? 'ko' : 'en'][0]}"><i></i><span>${s.k}</span></button>`).join('')}
      ${[2022, 2024, 2026, 2028].map((y) => `<small class="tl-yr" style="left:${X(y)}%">${y}</small>`).join('')}
      <i class="tl-head-dot"></i>
    </div>
    <div class="tl-ctrl"><button type="button" class="tl-play" aria-label="play">▶</button><input type="range" min="${Y0}" max="${Y1}" step="0.01" value="${Y0}" aria-label="${tr(lang, '연도', 'year')}"></div>
    <div class="ub">${JOBS.map(([job, tasks]) => `
      <div class="ub-row"><span class="ub-job">${job}</span><div class="ub-tasks">${tasks.map(([t, k, h]) =>
        `<span class="ub-t" ${k ? `data-y="${yearOf[k]}" data-s="${k}"` : ''}${h ? ` data-k="${h}"` : ''}>${t}${h ? `<small>${R[h]}</small>` : ''}</span>`).join('')}</div><output class="ub-left"></output></div>`).join('')}
    </div>
    <p class="ub-read"></p>`;
  const $ = (q) => st.querySelector(q);
  const input = $('input'), play = $('.tl-play'), head = $('.tl-head-dot');
  const rows = [...st.querySelectorAll('.ub-row')], all = [...st.querySelectorAll('.ub-t')], dots = [...st.querySelectorAll('.tl-dot')];
  let year = Y0, playing = false, raf = 0, last = 0;
  function set(y) {
    year = clamp(y, Y0, Y1); input.value = year;
    head.style.left = X(year) + '%';
    $('.tl-year').textContent = Math.floor(year);
    const cur = [...STAGES].reverse().find((s) => s.y <= year);
    const L = cur ? cur[lang === 'ko' ? 'ko' : 'en'] : null;
    $('.tl-k').textContent = cur ? (cur.k === 'R' ? tr(lang, '로봇', 'Robots') : cur.k) : '—';
    $('.tl-stage strong').textContent = L ? L[0] + ' — ' + L[1] : tr(lang, 'AI 이전', 'Before');
    $('.tl-stage small').textContent = L ? L[2] : '';
    $('.tl-stage').classList.toggle('fc', !!cur && cur.y > NOW);
    dots.forEach((d) => d.classList.toggle('on', yearOf[d.dataset.k] <= year));
    all.forEach((el) => el.classList.toggle('gone', el.dataset.y && +el.dataset.y <= year));
    rows.forEach((r) => {
      const ts = [...r.querySelectorAll('.ub-t')], left = ts.filter((t) => !t.classList.contains('gone')).length;
      r.querySelector('.ub-left').textContent = `${left}/${ts.length}`;
      r.classList.toggle('thin', ts.every((t) => t.classList.contains('gone') || !t.dataset.y));
    });
    const kept = all.filter((t) => !t.classList.contains('gone'));
    const kinds = [...new Set(kept.map((t) => t.dataset.k).filter(Boolean))].map((k) => R[k]);
    const done = kept.every((t) => !t.dataset.y);
    $('.ub-read').innerHTML = !cur ? tr(lang, '▶ 를 눌러 시간을 흘려 보세요.', 'Press ▶ to let time run.')
      : done ? tr(lang, `계단을 끝까지 올라도 남는 일들 — <b>${kinds.join(' · ')}</b>.`, `What remains after every stage — <b>${kinds.join(' · ')}</b>.`)
      : tr(lang, `${all.length}개의 일 중 <b>${all.length - kept.length}개</b>가 넘어갔습니다. 사라진 직업은 아직 없습니다.`, `<b>${all.length - kept.length}</b> of ${all.length} tasks have moved. No job has disappeared.`);
  }
  function loop(T) {
    const dt = last ? Math.min(0.05, (T - last) / 1000) : 0; last = T;
    set(year + dt * 0.75);
    if (year >= Y1) return stop();
    raf = requestAnimationFrame(loop);
  }
  function start() { if (year >= Y1) set(Y0); playing = true; play.textContent = '❚❚'; last = 0; raf = requestAnimationFrame(loop); }
  function stop() { playing = false; play.textContent = '▶'; cancelAnimationFrame(raf); }
  play.addEventListener('click', () => (playing ? stop() : start()));
  input.addEventListener('input', () => { stop(); set(+input.value); });
  dots.forEach((d) => d.addEventListener('click', () => { stop(); set(yearOf[d.dataset.k] + 0.01); }));
  set(Y0);
  let played = false;
  onVisible(fig, (v) => {
    if (!v) return stop();
    if (played) return;
    played = true;
    if (reduced) return set(NOW);
    setTimeout(start, 600);
  });
}

/* ------------------------------------------------------------------ */
/* diagram — rounded line-art diagrams. data-variant picks the scene.  */
/* chess · three · company · positions                                 */
/* ------------------------------------------------------------------ */
const DG = {
  arrow: (x1, y, x2) => `<path d="M${x1} ${y}H${x2}M${x2 - 8} ${y - 7}L${x2} ${y}L${x2 - 8} ${y + 7}"/>`,
  label: (x, y, t, sub) => `<text class="dg-t" x="${x}" y="${y}">${t}</text>${sub ? `<text class="dg-s" x="${x}" y="${y + 20}">${sub}</text>` : ''}`,
  person: (cx, cy, k = 1) => `<circle cx="${cx}" cy="${cy - 20 * k}" r="${11 * k}"/><path d="M${cx - 22 * k} ${cy + 26 * k}v-6a${22 * k} ${22 * k} 0 0 1 ${44 * k} 0v6"/>`,
  eye: (cx, cy) => `<path d="M${cx - 30} ${cy}Q${cx} ${cy - 24} ${cx + 30} ${cy}Q${cx} ${cy + 24} ${cx - 30} ${cy}Z"/><circle cx="${cx}" cy="${cy}" r="8"/><circle cx="${cx}" cy="${cy}" r="2.6" class="dg-fill"/>`,
  chip: (cx, cy) => {
    let pins = '';
    for (const d of [-14, 0, 14]) pins += `<path d="M${cx + d} ${cy - 30}v-9M${cx + d} ${cy + 30}v9M${cx - 30} ${cy + d}h-9M${cx + 30} ${cy + d}h9"/>`;
    return `<rect x="${cx - 30}" y="${cy - 30}" width="60" height="60" rx="12"/><rect x="${cx - 13}" y="${cy - 13}" width="26" height="26" rx="6"/>${pins}`;
  },
  pawn: (cx, cy) => `<circle cx="${cx}" cy="${cy - 15}" r="8"/><path d="M${cx - 10} ${cy + 10}Q${cx - 3} ${cy - 2} ${cx - 4} ${cy - 7}H${cx + 4}Q${cx + 3} ${cy - 2} ${cx + 10} ${cy + 10}"/><rect x="${cx - 16}" y="${cy + 10}" width="32" height="8" rx="4"/>`,
  board: (cx, cy) => `<rect x="${cx - 46}" y="${cy + 4}" width="92" height="26" rx="8"/><path d="M${cx - 23} ${cy + 4}v26M${cx} ${cy + 4}v26M${cx + 23} ${cy + 4}v26"/>`,
  doc: (cx, cy) => `<rect x="${cx - 28}" y="${cy - 36}" width="56" height="72" rx="10"/><path d="M${cx - 15} ${cy - 18}h30M${cx - 15} ${cy - 6}h30M${cx - 15} ${cy + 6}h18"/><path class="dg-accent" d="M${cx - 16} ${cy + 22}c5-9 9 5 14-1s7 6 13-2"/>`,
  pen: (cx, cy) => `<path d="M${cx} ${cy + 18}l3-11 26-26a5.5 5.5 0 0 1 8 8l-26 26z"/>`,
  thread: (cx, cy) => `<path d="M${cx - 50} ${cy + 14}C${cx - 32} ${cy - 22} ${cx - 16} ${cy + 30} ${cx} ${cy}S${cx + 30} ${cy - 18} ${cx + 50} ${cy - 10}"/>` +
    [[-50, 14], [-17, 8], [16, -10], [50, -10]].map(([x, y], i) => `<circle cx="${cx + x}" cy="${cy + y}" r="${i === 3 ? 6 : 4}" class="${i === 3 ? 'dg-fill' : ''}"/>`).join(''),
  pin: (cx, cy) => `<path d="M${cx} ${cy + 32}C${cx - 26} ${cy + 4} ${cx - 24} ${cy - 30} ${cx} ${cy - 30}C${cx + 24} ${cy - 30} ${cx + 26} ${cy + 4} ${cx} ${cy + 32}Z"/><circle cx="${cx}" cy="${cy - 6}" r="9"/>`,
  code: (cx, cy) => `<rect x="${cx - 36}" y="${cy - 30}" width="72" height="60" rx="11"/><path d="M${cx - 36} ${cy - 16}h72"/><path d="M${cx - 10} ${cy - 3}l-9 9 9 9M${cx + 10} ${cy - 3}l9 9-9 9"/>`,
  bubble: (cx, cy) => `<path d="M${cx - 34} ${cy - 26}h68a10 10 0 0 1 10 10v30a10 10 0 0 1-10 10h-40l-12 12v-12h-16a10 10 0 0 1-10-10v-30a10 10 0 0 1 10-10z"/><path d="M${cx - 20} ${cy - 10}h40M${cx - 20} ${cy + 2}h26"/>`,
  page: (cx, cy) => `<path d="M${cx - 26} ${cy - 34}h36l16 16v52h-52z" stroke-linejoin="round"/><path d="M${cx + 10} ${cy - 34}v16h16M${cx - 14} ${cy - 4}h28M${cx - 14} ${cy + 8}h28M${cx - 14} ${cy + 20}h16"/>`,
  bag: (cx, cy) => `<path d="M${cx - 30} ${cy - 14}h60l-5 48h-50z"/><path d="M${cx - 13} ${cy - 14}v-6a13 13 0 0 1 26 0v6"/>`,
  ai: (cx, cy) => `<rect x="${cx - 17}" y="${cy - 17}" width="34" height="34" rx="10"/><text class="dg-ai" x="${cx}" y="${cy + 4.5}">AI</text>`,
};
function diagram(fig, lang) {
  const v = fig.dataset.variant || 'three';
  const T = (ko, en) => tr(lang, ko, en);
  let W = 720, H = 230, body = '';
  if (v === 'chess') {
    body = `<g class="dg-dim">${DG.chip(130, 92)}</g>${DG.label(130, 176, T('엔진', 'Engine'), T('더 강하다', 'stronger'))}
      ${DG.person(360, 70)}${DG.board(360, 92)}${DG.label(360, 176, T('사람', 'A person'), T('떨리는 손', 'shaking hands'))}
      ${DG.eye(590, 92)}${DG.label(590, 176, T('관객', 'The audience'), T('사람을 본다', 'watches the person'))}
      <path class="dg-flow" d="M584 58C560 8 420 4 386 40"/><path d="M394 30l-8 10 12 3"/>
      <path class="dg-dim dg-dash" d="M548 92H190"/><path class="dg-dim" d="M354 84l12 16M366 84l-12 16" transform="translate(-6 0)"/>`;
  } else if (v === 'three') {
    body = `${DG.doc(130, 84)}${DG.pen(150, 92)}${DG.label(130, 176, T('책임', 'Responsibility'), T('대가를 치를 수 있는 존재', 'something that can pay'))}
      ${DG.person(360, 92)}<ellipse cx="360" cy="128" rx="34" ry="6" class="dg-dim"/>${DG.label(360, 176, T('몸', 'A body'), T('단 한 곳, 단 한 번', 'one place, once'))}
      ${DG.thread(590, 92)}${DG.label(590, 176, T('인격', 'Personhood'), T('이어진 시간', 'continuous time'))}`;
  } else if (v === 'company') {
    W = 760;
    body = `${DG.person(70, 96)}${DG.ai(118, 64)}${DG.label(84, 180, T('한 사람 + AI', 'One person + AI'))}
      ${DG.arrow(160, 92, 196)}${DG.code(250, 92)}${DG.label(250, 180, T('만들고', 'builds'))}
      ${DG.arrow(302, 92, 338)}${DG.page(392, 92)}${DG.label(392, 180, T('쓰고', 'writes'))}
      ${DG.arrow(444, 92, 480)}${DG.bubble(540, 88)}${DG.label(540, 180, T('가르치고', 'teaches'))}
      ${DG.arrow(596, 92, 632)}${DG.bag(686, 92)}${DG.label(686, 180, T('판다', 'sells'))}
      <path class="dg-flow" d="M680 50C640 -4 160 -4 120 40"/><path d="M128 30l-8 10 12 3"/>`;
  } else if (v === 'positions') {
    let conv = '';
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2, x = 590 + Math.cos(a) * 64, y = 96 + Math.sin(a) * 50;
      const x2 = 590 + Math.cos(a) * 40, y2 = 96 + Math.sin(a) * 32;
      conv += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/><path class="dg-flow" d="M${(590 + Math.cos(a) * 56).toFixed(1)} ${(96 + Math.sin(a) * 44).toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
    }
    body = `${DG.doc(130, 84)}${DG.pen(150, 92)}${DG.label(130, 176, T('서명하는 자리', 'The one who signs'))}
      ${DG.pin(360, 84)}${DG.label(360, 176, T('그곳에 있는 자리', 'The one who is there'))}
      ${conv}${DG.person(590, 100, .62)}${DG.label(590, 176, T('찾아오는 자리', 'The one people come to'))}`;
  }
  const st = stage(fig);
  st.innerHTML = `<svg class="dg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${fig.querySelector('figcaption')?.textContent || ''}"><g class="dg-line">${body}</g></svg>`;
}


/* ------------------------------------------------------------------ */
/* pen — figures drawn with a fountain pen                             */
/*   a nib that swells and thins with direction, strokes that write    */
/*   themselves on, and serif labels set like a paper.                 */
/* ------------------------------------------------------------------ */
// palette by "accent": color (blue/red), mono (ink + grey), hello (ink chrome, the warm rainbow of Apple's "hello")
const ACCENT = document.documentElement.dataset.accent;
const HELLO = { blue: '#6b8cf0', red: '#f2665a', yellow: '#f5c932', green: '#3fae6a', purple: '#8a6fd6', teal: '#1f9bb0', orange: '#f28a2e', sky: '#6fb6e6' };
const PEN = {
  ink: '#f2f2f0', dim: 'rgba(242,242,240,.36)', ...HELLO,
  ...(ACCENT === 'mono' ? { blue: '#f2f2f0', red: '#9b9b97' } : ACCENT === 'hello' ? {} : { blue: '#7f98ff', red: '#ff7d6e' }),
};
PEN.hue = ACCENT === 'mono' ? ['#f2f2f0'] : [PEN.teal, PEN.green, PEN.yellow, PEN.orange, PEN.red, PEN.purple, PEN.blue, PEN.sky];
let penN = 0;
const f1 = (n) => Math.round(n * 10) / 10;
function penSmooth(p) {
  if (p.length < 3) return 'M' + p.map((q) => f1(q[0]) + ' ' + f1(q[1])).join('L');
  let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
  }
  return d;
}
// outline of a nib stroke along points: wide across the nib angle, thin along it, tapered ends
// outline of a monoline stroke along points — one even width and round ends, like a drawing
// made with Apple Pencil. (thin/ang are accepted for compatibility and ignored.)
function nib(pts, w = 2.6) {
  const n = pts.length;
  if (n < 2) return '';
  const hw = (w * 1.25) / 2, L = [], R = [], T = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    T.push([tx, ty]);
    L.push([pts[i][0] - ty * hw, pts[i][1] + tx * hw]); R.push([pts[i][0] + ty * hw, pts[i][1] - tx * hw]);
  }
  const k = hw * 1.33, cap = (p, q, t) => `C${f1(p[0] + t[0] * k)} ${f1(p[1] + t[1] * k)} ${f1(q[0] + t[0] * k)} ${f1(q[1] + t[1] * k)} ${f1(q[0])} ${f1(q[1])}`;
  const tail = (d) => d.slice(d.search(/[CL]/));
  const e = T[n - 1], s0 = T[0].map((v) => -v);
  return penSmooth(L) + cap(L[n - 1], R[n - 1], e) + tail(penSmooth(R.slice().reverse())) + cap(R[0], L[0], s0) + 'Z';
}
function penCanvas(fig, w, h, label) {
  const st = stage(fig);
  st.classList.add('pen');
  const id = 'pn' + ++penN;
  const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, class: 'pen-svg', role: 'img', 'aria-label': label }, st);
  const defs = svgEl('defs', {}, svg);
  const probe = svgEl('path', { fill: 'none', stroke: 'none' }, defs);
  for (const [k, c] of Object.entries(PEN)) {
    if (typeof c !== 'string') continue;
    const pt = svgEl('pattern', { id: `${id}h${k}`, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-45)' }, defs);
    svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: c, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, pt);
  }
  const g = svgEl('g', {}, svg);
  const pen = { st, svg, defs, g, id, strokes: [], visible: false, hatch: (k) => `url(#${id}h${k})` };
  onVisible(st, (v) => { pen.visible = v; if (v && !pen.started) { pen.started = true; pen.play(); } });
  pen.point = (e) => toSvgPoint(svg, e);
  // sample any path into points
  pen.sample = (d, step = 2.5) => {
    probe.setAttribute('d', d);
    const len = probe.getTotalLength(), out = [];
    for (let s = 0; s <= len; s += step) { const q = probe.getPointAtLength(s); out.push([q.x, q.y]); }
    const q = probe.getPointAtLength(len); out.push([q.x, q.y]);
    return { pts: out, len };
  };
  // a stroke that writes itself on. o: { w, thin, color, at (s), speed (px/s), fill }
  pen.stroke = (d, o = {}) => {
    const { pts, len } = pen.sample(d);
    const w = o.w ?? 2.6, mid = `${id}m${pen.strokes.length}`;
    const mask = svgEl('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -50, y: -50, width: 9999, height: 9999 }, defs);
    const m = svgEl('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': w * 1.25 + 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': `${len + 2} ${len + 2}`, 'stroke-dashoffset': len + 2 }, mask);
    const el = svgEl('path', { d: nib(pts, w, o.thin ?? 0.35), fill: o.color || PEN.ink, mask: `url(#${mid})`, class: o.cls || '' }, o.parent || g);
    el.style.visibility = 'hidden';
    const s = { el, m, len, dur: o.dur ?? Math.max(0.18, len / (o.speed || 760)), at: o.at, done: false };
    pen.strokes.push(s);
    return s;
  };
  // a fill that fades in with the stroke it belongs to (hatching, dots, text)
  pen.after = (el, at) => { el.style.opacity = 0; pen.strokes.push({ el, fade: true, at, dur: 0.5 }); return el; };
  pen.play = () => {
    let t = 0;
    for (const s of pen.strokes) { if (s.at === undefined) { s.at = t; t += (s.dur || 0) * 0.45; } else t = Math.max(t, s.at + (s.dur || 0) * 0.45); }
    pen.total = t;
    const t0 = performance.now();
    const frame = (now) => {
      const el = (now - t0) / 1000; let live = false;
      for (const s of pen.strokes) {
        let k = reduced ? 1 : clamp((el - s.at) / s.dur, 0, 1);
        const e = 1 - Math.pow(1 - k, 2.2);
        if (s.fade) s.el.style.opacity = e; else { s.el.style.visibility = k > 0 ? 'visible' : 'hidden'; s.m.setAttribute('stroke-dashoffset', f1((s.len + 2) * (1 - e))); }
        if (k < 1) live = true;
      }
      if (live) requestAnimationFrame(frame); else pen.onDone?.();
    };
    requestAnimationFrame(frame);
  };
  return pen;
}
function penText(parent, x, y, str, cls = 'pn-label', attrs = {}) {
  const e = svgEl('text', { x, y, class: cls, ...attrs }, parent);
  e.textContent = str;
  return e;
}
function penMath(parent, x, y, src, attrs = {}) {
  const e = svgEl('text', { x, y, class: 'pn-math', ...attrs }, parent);
  for (const part of src.match(/[A-Za-z]+|[^A-Za-z]+/g) || []) { const s = svgEl('tspan', { class: /[A-Za-z]/.test(part) ? 'i' : 'u' }, e); s.textContent = part; }
  return e;
}
function penArrow(pen, x1, y1, cx, cy, x2, y2, o = {}) {
  pen.stroke(`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, { w: 1.6, thin: 0.5, ...o });
  const a = Math.atan2(y2 - cy, x2 - cx), h = (da) => `${f1(x2 - 9 * Math.cos(a + da))} ${f1(y2 - 9 * Math.sin(a + da))}`;
  pen.stroke(`M${h(0.5)}L${x2} ${y2}L${h(-0.5)}`, { w: 1.6, thin: 0.5, ...o, at: undefined });
}
// a person as a pen glyph: head and shoulders
function penBust(pen, x, y, r, o = {}) {
  pen.stroke(`M${x} ${y - r}a${r} ${r} 0 1 1 -0.1 0`, { w: o.w ?? 2.2, color: o.color });
  pen.stroke(`M${x - r * 1.9} ${y + r * 3}C${x - r * 1.8} ${y + r * 1.4} ${x - r * 0.9} ${y + r * 1.25} ${x} ${y + r * 1.25}S${x + r * 1.8} ${y + r * 1.4} ${x + r * 1.9} ${y + r * 3}`, { w: o.w ?? 2.2, color: o.color });
}

/* pen: the chess figure — the engine is stronger, the people watch the person */
function penChess(pen, lang) {
  const { g } = pen;
  // spotlight wash behind the player
  pen.after(svgEl('ellipse', { cx: 196, cy: 168, rx: 92, ry: 92, fill: 'url(#' + pen.id + 'glow)' }, g), 0);
  const grd = svgEl('radialGradient', { id: pen.id + 'glow' }, pen.defs);
  svgEl('stop', { offset: 0, 'stop-color': PEN.yellow, 'stop-opacity': PEN.blue === PEN.ink ? 0 : 0.12 }, grd); svgEl('stop', { offset: 1, 'stop-color': PEN.blue, 'stop-opacity': 0 }, grd);
  // board in perspective
  const P = (u, v) => [lerp(lerp(262, 300, v), lerp(458, 420, v), u), lerp(296, 236, v)];
  const q = (u, v) => P(u, v).map(f1).join(' ');
  pen.stroke(`M${q(0, 0)}L${q(1, 0)}L${q(1, 1)}L${q(0, 1)}Z`, { w: 2.4 });
  for (let i = 1; i < 4; i++) pen.stroke(`M${q(i / 4, 0)}L${q(i / 4, 1)}`, { w: 1.2, thin: 0.6, speed: 900 });
  for (let i = 1; i < 4; i++) pen.stroke(`M${q(0, i / 4)}L${q(1, i / 4)}`, { w: 1.2, thin: 0.6, speed: 900 });
  for (const [u, v] of [[0, 0], [2, 0], [1, 1], [3, 1], [0, 2], [2, 2], [1, 3], [3, 3]]) {
    pen.after(svgEl('path', { d: `M${q(u / 4, v / 4)}L${q((u + 1) / 4, v / 4)}L${q((u + 1) / 4, (v + 1) / 4)}L${q(u / 4, (v + 1) / 4)}Z`, fill: pen.hatch('ink'), opacity: 0.55 }, g));
  }
  // pawn and king
  const pawn = (x, y, s, c) => {
    pen.stroke(`M${x - 15 * s} ${y}L${x + 15 * s} ${y}M${x - 13 * s} ${y}C${x - 13 * s} ${y - 9 * s} ${x - 6 * s} ${y - 12 * s} ${x - 5 * s} ${y - 22 * s}L${x - 9 * s} ${y - 27 * s}L${x + 9 * s} ${y - 27 * s}L${x + 5 * s} ${y - 22 * s}C${x + 6 * s} ${y - 12 * s} ${x + 13 * s} ${y - 9 * s} ${x + 13 * s} ${y}`, { w: 2.2, color: c });
    pen.stroke(`M${x} ${y - 46 * s}a${9 * s} ${9 * s} 0 1 1 -0.1 0`, { w: 2.2, color: c });
  };
  const king = (x, y, s, c) => {
    pen.stroke(`M${x - 16 * s} ${y}L${x + 16 * s} ${y}M${x - 14 * s} ${y}C${x - 14 * s} ${y - 10 * s} ${x - 6 * s} ${y - 14 * s} ${x - 6 * s} ${y - 34 * s}L${x - 12 * s} ${y - 40 * s}L${x + 12 * s} ${y - 40 * s}L${x + 6 * s} ${y - 34 * s}C${x + 6 * s} ${y - 14 * s} ${x + 14 * s} ${y - 10 * s} ${x + 14 * s} ${y}M${x - 10 * s} ${y - 40 * s}C${x - 14 * s} ${y - 52 * s} ${x - 4 * s} ${y - 56 * s} ${x} ${y - 50 * s}C${x + 4 * s} ${y - 56 * s} ${x + 14 * s} ${y - 52 * s} ${x + 10 * s} ${y - 40 * s}`, { w: 2.2, color: c });
    pen.stroke(`M${x} ${y - 52 * s}L${x} ${y - 66 * s}M${x - 6 * s} ${y - 60 * s}L${x + 6 * s} ${y - 60 * s}`, { w: 2, color: c });
  };
  pawn(316, 272, 1.1, PEN.red);
  king(404, 266, 1.05, PEN.teal);
  // the player and the engine
  penBust(pen, 196, 164, 22, { color: PEN.yellow });
  pen.stroke('M540 140h44a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10h-44a10 10 0 0 1-10-10v-44a10 10 0 0 1 10-10z', { w: 2.4, color: PEN.dim });
  pen.stroke('M546 128v12M562 128v12M578 128v12M546 204v12M562 204v12M578 204v12M518 156h12M518 172h12M518 188h12M594 156h12M594 172h12M594 188h12', { w: 1.4, thin: 0.6, speed: 1400, color: PEN.dim });
  pen.after(penMath(g, 562, 178, 'AI', { 'text-anchor': 'middle', class: 'pn-math pn-sm' }));
  // the audience, and where they look
  const crowd = [[64, 338], [112, 330], [160, 338], [208, 332], [256, 340]];
  crowd.forEach(([x, y], i) => penBust(pen, x, y, 11, { w: 1.8, color: PEN.hue[i % PEN.hue.length] }));
  crowd.forEach(([x, y], i) => pen.stroke(`M${x + 4} ${y - 12}Q${(x + 196) / 2 + 10} ${(y + 164) / 2 + 20} ${193} ${190}`, { w: 1, thin: 0.8, color: PEN.hue[i % PEN.hue.length], speed: 700, cls: 'pn-gaze' }));
  // labels
  pen.after(penText(g, 196, 104, tr(lang, '사람', 'the player'), 'pn-label pn-c'));
  pen.after(penText(g, 562, 104, tr(lang, '엔진', 'the engine'), 'pn-label pn-c'));
  pen.after(penText(g, 40, 306, tr(lang, '관객', 'the audience'), 'pn-label'));
  pen.after(penText(g, 562, 250, tr(lang, '아무도 보지 않는다', 'no one is watching'), 'pn-note pn-c'));
}

/* pen: what AI can do vs. what a person can do — scrub through time */
function penPlot(pen, lang) {
  const { g, svg } = pen;
  const W = 720, H = 420, X0 = 86, X1 = 640, Y0 = 350, Y1 = 66, A0 = 2022, A1 = 2030;
  const px = (y) => X0 + ((y - A0) / (A1 - A0)) * (X1 - X0), py = (v) => Y0 - v * (Y0 - Y1);
  const fA = (y) => 0.05 + 0.88 / (1 + Math.exp(-1.2 * (y - 2026.2))), fH = (y) => 0.34 + 0.03 * (y - A0);
  let cross = A0; for (let y = A0; y < A1; y += 0.01) if (fA(y) > fH(y)) { cross = y; break; }
  pen.stroke(`M${X0} ${Y0 + 6}L${X0} ${Y1 - 30}`, { w: 2 });
  pen.stroke(`M${X0 - 6} ${Y0}L${X1 + 40} ${Y0}`, { w: 2 });
  pen.stroke(`M${X0 - 5} ${Y1 - 20}L${X0} ${Y1 - 30}L${X0 + 5} ${Y1 - 20}`, { w: 1.8 });
  pen.stroke(`M${X1 + 30} ${Y0 - 5}L${X1 + 40} ${Y0}L${X1 + 30} ${Y0 + 5}`, { w: 1.8 });
  for (let y = A0; y <= A1; y++) {
    pen.stroke(`M${px(y)} ${Y0}L${px(y)} ${Y0 + 6}`, { w: 1.4, speed: 300 });
    pen.after(penText(g, px(y), Y0 + 26, String(y), 'pn-num pn-c'));
  }
  pen.after(penMath(g, X1 + 46, Y0 + 5, 't'));
  pen.after(penMath(g, X0 - 12, Y1 - 34, 'C(t)', { 'text-anchor': 'end' }));
  pen.after(penText(g, X0 + 14, Y1 - 26, tr(lang, '할 수 있는 일', 'what can be done'), 'pn-note'));
  // future, faint
  const pts = (f, a, b) => { const o = []; for (let y = a; y <= b + 1e-6; y += 0.0625) o.push([px(y), py(f(y))]); return o; };
  pen.after(svgEl('path', { d: penSmooth(pts(fA, A0, A1)), fill: 'none', stroke: PEN.blue, 'stroke-width': 1, 'stroke-dasharray': '1 6', 'stroke-linecap': 'round', opacity: 0.6 }, g));
  pen.after(svgEl('path', { d: penSmooth(pts(fH, A0, A1)), fill: 'none', stroke: PEN.red, 'stroke-width': 1, 'stroke-dasharray': '1 6', 'stroke-linecap': 'round', opacity: 0.6 }, g));
  const zone = svgEl('path', { fill: pen.hatch('yellow'), opacity: 0.85 }, g);
  const lineA = svgEl('path', { fill: PEN.blue }, g), lineH = svgEl('path', { fill: PEN.red }, g);
  const dotA = svgEl('circle', { r: 4.5, fill: PEN.blue }, g), dotH = svgEl('circle', { r: 4.5, fill: PEN.red }, g);
  pen.after(penMath(g, X1 + 14, py(fA(A1)) + 5, 'A(t)', { class: 'pn-math pn-blue' }));
  pen.after(penMath(g, X1 + 14, py(fH(A1)) + 5, 'H(t)', { class: 'pn-math pn-red' }));
  const cx = px(cross), cy = py(fA(cross));
  const mark = svgEl('g', { opacity: 0, class: 'pn-swap' }, g);
  svgEl('circle', { cx, cy, r: 9, fill: 'none', stroke: PEN.yellow, 'stroke-width': 2.4 }, mark);
  penText(mark, cx + 70, cy + 84, tr(lang, '여기서 뒤바뀐다', 'here they cross'), 'pn-note');
  const arr = svgEl('path', { d: `M${cx + 64} ${cy + 70}Q${cx + 30} ${cy + 62} ${cx + 10} ${cy + 14}M${cx + 6} ${cy + 24}L${cx + 10} ${cy + 14}L${cx + 18} ${cy + 21}`, fill: 'none', stroke: PEN.yellow, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, mark);
  const readout = penMath(g, W - 20, 32, 't = 2022', { 'text-anchor': 'end', class: 'pn-math pn-big' });
  pen.after(readout);
  const hint = pen.after(penText(g, (X0 + X1) / 2, H - 6, tr(lang, '그래프 위를 좌우로 끌어보세요', 'drag across the graph'), 'pn-note pn-c pn-faint'));

  let yr = A0, target = A0, auto = null;
  const draw = (y) => {
    yr = clamp(y, A0, A1);
    const a = pts(fA, A0, yr).concat([[px(yr), py(fA(yr))]]), h = pts(fH, A0, yr).concat([[px(yr), py(fH(yr))]]);
    lineA.setAttribute('d', a.length > 2 ? nib(a, 3.4, 0.4) : ''); lineH.setAttribute('d', h.length > 2 ? nib(h, 3.4, 0.4) : '');
    dotA.setAttribute('cx', px(yr)); dotA.setAttribute('cy', py(fA(yr))); dotH.setAttribute('cx', px(yr)); dotH.setAttribute('cy', py(fH(yr)));
    if (yr > cross) {
      const up = pts(fA, cross, yr).concat([[px(yr), py(fA(yr))]]), dn = pts(fH, cross, yr).concat([[px(yr), py(fH(yr))]]).reverse();
      zone.setAttribute('d', 'M' + up.concat(dn).map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z');
    } else zone.setAttribute('d', '');
    mark.setAttribute('opacity', yr > cross + 0.25 ? 1 : 0);
    readout.lastChild.textContent = ' = ' + Math.floor(yr);
  };
  draw(A0);
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  pen.onDone = () => { auto = { t0: performance.now() }; loop(); };
  const toYr = (e) => A0 + ((pen.point(e).x - X0) / (X1 - X0)) * (A1 - A0);
  svg.addEventListener('pointerdown', (e) => { auto = null; target = toYr(e); svg.setPointerCapture(e.pointerId); pen.drag = true; hint.style.opacity = 0; loop(); });
  svg.addEventListener('pointermove', (e) => { if (pen.drag) { target = toYr(e); loop(); } });
  svg.addEventListener('pointerup', () => { pen.drag = false; });
  let running = false, prev = 0;
  function loop() {
    if (running) return; running = true; prev = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      if (auto) { const k = clamp((now - auto.t0) / 6500, 0, 1); target = lerp(A0, A1, ease(k)); if (k >= 1) auto = null; }
      draw(reduced ? target : lerp(yr, target, 1 - Math.exp(-dt * 12)));
      if (auto || pen.drag || Math.abs(target - yr) > 0.002) requestAnimationFrame(frame); else running = false;
    };
    requestAnimationFrame(frame);
  }
}


/* tokenizer — Apple-clean: type a sentence, watch it part into tokens; hover one to see what it attends to */
function tokenizer(fig, lang) {
  const st = stage(fig);
  st.classList.add('tkz');
  const tokenize = (s) => {
    const out = [];
    s.trim().split(/\s+/).filter(Boolean).forEach((w) => {
      const ko = /[가-힣]/.test(w), chars = [...w], size = ko ? 2 : 4;
      const parts = chars.length <= (ko ? 2 : 5) ? [w] : Array.from({ length: Math.ceil(chars.length / size) }, (_, k) => chars.slice(k * size, k * size + size).join(''));
      parts.forEach((p, k) => out.push({ t: p, end: k === parts.length - 1 }));
    });
    return out.slice(0, 24);
  };
  const hash = (t) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0) % 50257; };
  const score = (a, b, i, j) => {
    const A = new Set([...a.toLowerCase()]), B = new Set([...b.toLowerCase()]);
    return 0.6 * ([...B].filter((c) => A.has(c)).length / Math.max(A.size, B.size, 1)) + 0.4 * Math.exp(-Math.abs(i - j) / 2.2);
  };
  st.innerHTML = `
    <input class="tkz-in" type="text" spellcheck="false" autocomplete="off" aria-label="${tr(lang, '문장 입력', 'Type a sentence')}">
    <div class="tkz-row" aria-live="polite"></div>
    <div class="tkz-foot"><span class="tkz-n"><b>0</b> tokens</span><span class="tkz-sep"></span><span class="tkz-c"><b>0</b> characters</span><span class="tkz-hint"></span></div>`;
  const input = st.querySelector('.tkz-in'), row = st.querySelector('.tkz-row');
  const nEl = st.querySelector('.tkz-n b'), cEl = st.querySelector('.tkz-c b'), hint = st.querySelector('.tkz-hint');
  input.value = tr(lang, '아침 산책을 영화처럼 만들어줘', 'Make my morning walk feel like a film');
  input.placeholder = tr(lang, '아무 문장이나 써보세요', 'Type anything');
  let T = [], cur = -1, lastUser = 0, shown = false;
  const count = (el, to) => {
    const from = +el.textContent || 0, t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / 500); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    reduced ? (el.textContent = to) : requestAnimationFrame(step);
  };
  function render(split) {
    const toks = tokenize(input.value);
    row.replaceChildren(...toks.map((k, i) => {
      const el = document.createElement('span');
      el.className = 'tkz-t' + (k.end ? ' end' : '');
      el.style.setProperty('--c', PEN.hue[i % PEN.hue.length]);
      el.style.setProperty('--i', i);
      el.innerHTML = `<span class="tx"></span><span class="id">${hash(k.t)}</span>`;
      el.firstChild.textContent = k.t;
      el.addEventListener('pointerenter', () => { lastUser = Date.now(); focus(i); });
      return el;
    }));
    T = toks;
    row.classList.toggle('split', split);
    count(nEl, split ? toks.length : 0);
    count(cEl, [...input.value.trim()].length);
    cur = -1; hint.textContent = '';
  }
  function focus(i) {
    cur = i;
    const els = [...row.children];
    if (i < 0) { els.forEach((e) => { e.style.removeProperty('--a'); e.classList.remove('on'); }); hint.textContent = ''; return; }
    const sc = T.map((k, j) => (j === i ? 1 : score(T[i].t, k.t, i, j))), max = Math.max(...sc.filter((_, j) => j !== i), 0.001);
    els.forEach((e, j) => { e.style.setProperty('--a', j === i ? 1 : (0.12 + 0.88 * sc[j] / max).toFixed(2)); e.classList.toggle('on', j === i); });
    hint.textContent = tr(lang, `“${T[i].t}”이(가) 보는 곳`, `what “${T[i].t}” attends to`);
  }
  row.addEventListener('pointerleave', () => focus(-1));
  input.addEventListener('input', () => { lastUser = Date.now(); render(true); });
  render(false);
  onVisible(st, (v) => {
    if (!v || shown) return;
    shown = true;
    document.fonts.ready.then(() => setTimeout(() => { row.classList.add('split'); count(nEl, T.length); }, reduced ? 0 : 700));
  });
  if (!reduced) setInterval(() => {
    if (!shown || !T.length || Date.now() - lastUser < 6000 || document.activeElement === input) return;
    focus(cur + 1 >= T.length ? -1 : cur + 1);
  }, 1800);
}

/* pen: say it to Claude → a post with a figure → published */
function penTalk(pen, lang) {
  const { g } = pen;
  // speech bubble
  pen.stroke('M58 70h196a26 26 0 0 1 26 26v62a26 26 0 0 1-26 26h-128l-30 28 6-28h-44a26 26 0 0 1-26-26v-62a26 26 0 0 1 26-26z', { w: 2.6, color: PEN.teal });
  const said = tr(lang, ['AI 시대의 직업에 대해', '써줘. 그래프도 하나.'], ['Write about jobs in', 'the age of AI. Add a graph.']);
  said.forEach((l, i) => pen.after(penText(g, 156, 118 + i * 30, l, 'pn-label pn-c')));
  penArrow(pen, 296, 130, 322, 112, 348, 130, { color: PEN.yellow, w: 2.4 });
  // the post: a page with lines and a little curve
  pen.stroke('M384 50h150a18 18 0 0 1 18 18v164a18 18 0 0 1-18 18h-150a18 18 0 0 1-18-18v-164a18 18 0 0 1 18-18z', { w: 2.6 });
  pen.stroke('M390 82h104', { w: 4, color: PEN.ink });
  pen.stroke('M390 104h132M390 120h118', { w: 2, color: PEN.dim });
  pen.stroke('M392 212C420 210 440 204 456 186S486 146 524 142', { w: 3, color: PEN.blue });
  pen.stroke('M392 196C430 194 470 188 524 180', { w: 3, color: PEN.red });
  pen.stroke('M390 222h134M390 140v82', { w: 1.8, color: PEN.dim });
  penArrow(pen, 572, 130, 598, 112, 624, 130, { color: PEN.yellow, w: 2.4 });
  // published
  pen.stroke('M666 98a36 36 0 1 1-0.1 0', { w: 2.6, color: PEN.purple });
  pen.stroke('M630 134h72M666 98c-14 12-14 60 0 72c14-12 14-60 0-72', { w: 2.2, color: PEN.purple });
  pen.after(penText(g, 156, 254, tr(lang, '말하기', 'say it'), 'pn-note pn-c'));
  pen.after(penText(g, 459, 284, tr(lang, 'Claude가 글과 그림을 씁니다', 'Claude writes it, figures too'), 'pn-note pn-c'));
  pen.after(penText(g, 666, 204, tr(lang, '공개', 'live'), 'pn-note pn-c'));
}

/* pen: the three things AI cannot be — responsibility, a body, personhood; the AI apart, below a dotted line */
function penThree(pen, lang) {
  const { g } = pen;
  const B = 124, LY = B + 62, NY = B + 86, SY = B + 122;   // ground line of the glyphs, label rows, the dividing line
  const ko = lang === 'ko';
  const T = (k, e) => tr(lang, k, e);
  // English hand type is set a little larger than the shared defaults so it reads at phone width
  const SZ = ko ? { 'pn-label': 21, 'pn-note': 18.5 } : { 'pn-label': 17, 'pn-note': 15 };
  const txt = (parent, x, y, str, cls) => penText(parent, x, y, str, cls, ko ? {} : { style: `font-size:${SZ[cls.split(' ')[0]]}px` });
  const est = (s, px) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x1100 ? 0.95 : ch === ' ' ? 0.3 : 0.6) * px, 0);
  const faded = (op, parent = g) => svgEl('g', { opacity: op }, parent);
  const dot = (x, y, r, c, parent = g) => pen.after(svgEl('circle', { cx: f1(x), cy: f1(y), r, fill: c }, parent));
  const ring = (x, y, r, o) => pen.stroke(`M${x} ${y - r}a${r} ${r} 0 1 1 -0.1 0`, o);
  const label = (x, k, e, nk, ne) => {
    pen.after(txt(g, x, LY, T(k, e), 'pn-label pn-c'));
    pen.after(txt(g, x, NY, T(nk, ne), 'pn-note pn-c'));
  };

  /* I — responsibility: a line to sign on, a signature in blue ink, the pen that wrote it */
  pen.stroke(`M50 ${B}L192 ${B}`, { w: 1.6, thin: 0.5 });
  pen.stroke(`M56 ${B - 16}L66 ${B - 6}`, { w: 1.4, thin: 0.6, speed: 400 });
  pen.stroke(`M66 ${B - 16}L56 ${B - 6}`, { w: 1.4, thin: 0.6, speed: 400 });
  const sig = [[70, B - 12], [76, B - 30], [84, B - 42], [90, B - 34], [84, B - 16], [76, B - 8], [80, B - 14], [92, B - 20], [100, B - 14], [102, B - 8], [108, B - 18], [112, B - 10], [118, B - 20], [122, B - 9], [130, B - 16], [136, B - 34], [138, B - 10], [146, B - 14], [154, B - 19], [162, B - 15]];
  pen.stroke(penSmooth(sig), { w: 2.4, thin: 0.3, color: PEN.blue, speed: 260 });
  // fountain pen: tip on the last letter, leaning 35 degrees to the right
  const th = 0.61, c = Math.cos(th), s = Math.sin(th), k = 0.85, tx = 162, ty = B - 15;
  const Pn = (x, y) => [tx + k * (x * c - y * s), ty + k * (x * s + y * c)];
  const P = (x, y) => Pn(x, y).map(f1).join(' ');
  const hb = faded(0.5);
  pen.after(svgEl('path', { d: `M${P(-11, -42)}L${P(-11, -88)}L${P(11, -88)}L${P(11, -42)}Z`, fill: pen.hatch('ink') }, hb));
  pen.stroke(`M${P(0, 0)}C${P(-4, -10)} ${P(-10, -20)} ${P(-10, -32)}L${P(10, -32)}C${P(10, -20)} ${P(4, -10)} ${P(0, 0)}Z`, { w: 1.8, thin: 0.5 });
  pen.stroke(`M${P(0, -4)}L${P(0, -19)}`, { w: 1.1, thin: 0.7, speed: 500 });
  pen.stroke(`M${P(-10, -32)}L${P(-11, -42)}L${P(11, -42)}L${P(10, -32)}`, { w: 1.6, thin: 0.5 });
  pen.stroke(`M${P(-11, -42)}L${P(-11, -88)}Q${P(-11, -93)} ${P(-6, -93)}L${P(6, -93)}Q${P(11, -93)} ${P(11, -88)}L${P(11, -42)}`, { w: 1.8, thin: 0.5 });
  const hole = Pn(0, -23);
  dot(hole[0], hole[1], 1.8, PEN.ink);
  label(132, '책임', 'Responsibility', '대가를 치를 수 있는 존재', 'something that can pay');

  /* II — a body: one person, standing on one spot */
  const X2 = 360, r2 = 20, ex = 46, ey = 7, ecy = B + 11;
  const E = (t) => [X2 + ex * Math.cos(t), ecy + ey * Math.sin(t)];
  penBust(pen, X2, B - r2 * 3, r2);
  // the one spot it stands on: a hatched shadow, just under the shoulders
  const rim = []; for (let i = 0; i <= 48; i++) rim.push(E(Math.PI / 2 + (i / 48) * Math.PI * 2));
  const hs = faded(0.4);
  pen.after(svgEl('path', { d: 'M' + rim.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z', fill: pen.hatch('ink') }, hs));
  pen.stroke(penSmooth(rim), { w: 1.6, thin: 0.5 });
  label(X2, '몸', 'A body', '단 한 곳, 단 한 번', 'exactly one place, once');

  /* III — personhood: a path through days; yesterday's promise carried to today */
  const days = [[506, B - 4], [540, B - 12], [574, B - 8], [608, B - 18], [642, B - 14], [676, B - 22]];
  pen.stroke(penSmooth(days), { w: 2.2 });
  days.slice(1, -1).forEach(([x, y]) => dot(x, y, 2.6, PEN.ink));
  const [a, z] = [days[0], days[days.length - 1]];
  ring(a[0], a[1], 6, { w: 1.6, thin: 0.5, color: PEN.blue });
  dot(a[0], a[1], 2.4, PEN.blue);
  penArrow(pen, a[0], a[1] - 10, (a[0] + z[0]) / 2, B - 118, z[0], z[1] - 10, { color: PEN.blue, w: 1.4 });
  ring(z[0], z[1], 6, { w: 1.6, thin: 0.5, color: PEN.blue });
  dot(z[0], z[1], 2.4, PEN.blue);
  pen.after(txt(g, a[0], B + 22, T('약속', 'promise'), 'pn-note pn-c'));
  pen.after(txt(g, z[0], B + 22, T('지킴', 'kept'), 'pn-note pn-c'));
  label(590, '인격', 'Personhood', '이어진 시간', 'continuous time');

  /* below the line: the AI, which can imitate the surface of all three */
  const sep = faded(0.42);
  pen.after(svgEl('path', { d: `M60 ${SY}L660 ${SY}`, fill: 'none', stroke: PEN.ink, 'stroke-width': 1, 'stroke-dasharray': '1.5 7', 'stroke-linecap': 'round' }, sep));
  const l1 = T('셋의 겉모습은 흉내 낼 수 있어도', 'can imitate the surface of all three');
  const l2 = T('흉내는 소유가 아니다', 'but imitation is not possession');
  const tw = Math.max(est(l1, SZ['pn-note']), est(l2, SZ['pn-label']));
  // chip (pins included) spans Cx-31 … Cx+31, text starts at Cx+48: centre the whole row on 360
  const Cy = SY + 52, Cx = Math.round(360 - (79 + tw) / 2 + 31), h = 22, rr = 8;
  const row = svgEl('g', {}, g);
  pen.stroke(`M${Cx - h + rr} ${Cy - h}h${2 * (h - rr)}a${rr} ${rr} 0 0 1 ${rr} ${rr}v${2 * (h - rr)}a${rr} ${rr} 0 0 1 -${rr} ${rr}h-${2 * (h - rr)}a${rr} ${rr} 0 0 1 -${rr} -${rr}v-${2 * (h - rr)}a${rr} ${rr} 0 0 1 ${rr} -${rr}z`, { w: 2, color: PEN.dim, parent: row });
  // pins: twelve short nib marks in one outline (a multi-piece pen.stroke would join them)
  let pins = '';
  for (const d of [-11, 0, 11]) {
    for (const [p, q] of [[[Cx + d, Cy - h - 2], [Cx + d, Cy - h - 9]], [[Cx + d, Cy + h + 2], [Cx + d, Cy + h + 9]], [[Cx - h - 2, Cy + d], [Cx - h - 9, Cy + d]], [[Cx + h + 2, Cy + d], [Cx + h + 9, Cy + d]]]) pins += nib([p, q], 1.4);
  }
  pen.after(svgEl('path', { d: pins, fill: PEN.dim }, row));
  pen.after(penMath(faded(0.5, row), Cx, Cy + 5.5, 'AI', { 'text-anchor': 'middle', class: 'pn-math pn-sm' }));
  pen.after(txt(row, Cx + 48, Cy - 6, l1, 'pn-note'));
  pen.after(txt(row, Cx + 48, Cy + 18, l2, 'pn-label'));
  // the width above is an estimate; once the real fonts are in, centre the row on what was actually set
  const centre = () => {
    let b; try { b = row.getBBox(); } catch (e) { return; }
    if (b && b.width > 0) row.setAttribute('transform', `translate(${f1(360 - (b.x + b.width / 2))} 0)`);
  };
  centre();
  document.fonts?.ready?.then(centre);
  document.fonts?.addEventListener?.('loadingdone', centre);
  onVisible(pen.st, (v) => { if (v) centre(); });
}

/* pen: what used to take an organisation, one person now does with AI */
function penCompany(pen, lang) {
  const { g, st, svg } = pen;
  svg.classList.add('pc-company-svg');   // labels 17 / notes 15 in English (Korean keeps its larger sizes)
  const T = (ko, en) => tr(lang, ko, en);
  const LX = 135, RX = 590, CX = 360, MID = 200, OY = [92, 164, 236, 308];
  const gL = svgEl('g', { class: 'pc-company-g' }, g);   // before: the organisation
  const gC = svgEl('g', {}, g);                          // the work itself
  const gR = svgEl('g', { class: 'pc-company-g' }, g);   // now: one person + AI
  // a local timeline, so siblings can be drawn together instead of one by one
  let t = 0;
  const S = (d, o = {}, step) => { const s = pen.stroke(d, { ...o, at: t }); t += step ?? s.dur * 0.45; return s; };
  const A = (el, dt = 0) => pen.after(el, t + dt);
  const bust = (P, x, y, r, w, step) => {
    S(`M${x} ${y - r}a${r} ${r} 0 1 1 -0.1 0`, { w, parent: P, speed: 1100 }, 0.06);
    S(`M${x - r * 1.9} ${y + r * 3}C${x - r * 1.8} ${y + r * 1.4} ${x - r * 0.9} ${y + r * 1.25} ${x} ${y + r * 1.25}S${x + r * 1.8} ${y + r * 1.4} ${x + r * 1.9} ${y + r * 3}`, { w, parent: P, speed: 1100 }, step);
  };
  const thin = { w: 1.2, thin: 0.6, dur: 0.16 };

  // ── before: an organisation, three tiers ──
  A(penText(gL, LX, 26, T('예전', 'before'), 'pn-note pn-sm pn-c'));
  A(penText(gL, LX, 52, T('조직', 'an organisation'), 'pn-label pn-c'));
  bust(gL, LX, 114, 13, 2.2);
  S(`M${LX} 158V184`, { ...thin, parent: gL }, 0.06);
  S('M75 184V172H195V184', { ...thin, parent: gL, dur: 0.3 });
  for (const x of [75, 135, 195]) bust(gL, x, 202, 11, 2, 0.1);
  for (const x of [75, 135, 195]) {
    S(`M${x} 240V254`, { ...thin, parent: gL }, 0.04);
    S(`M${x - 15} 266V254H${x + 15}V266`, { ...thin, parent: gL }, 0.06);
  }
  for (const x of [60, 90, 120, 150, 180, 210]) bust(gL, x, 280, 7, 1.7, 0.06);
  t += 0.15;
  S('M238 98C245 98 247 101 247 108V188C247 196 250 200 256 200C250 200 247 204 247 212V292C247 299 245 302 238 302', { w: 1.8, parent: gL, speed: 900 });
  const fanL = OY.map((y) => `M256 ${MID}C296 ${MID} 292 ${y} 332 ${y}`);
  fanL.forEach((d) => S(d, { w: 1.4, thin: 0.55, parent: gL, speed: 520 }, 0.08));
  t += 0.25;

  // ── the work: software, writing, teaching, selling ──
  const glyphs = [
    ['M343 76H377A5 5 0 0 1 382 81V103A5 5 0 0 1 377 108H343A5 5 0 0 1 338 103V81A5 5 0 0 1 343 76Z', 'M338 84H382', 'M354 89L348 95.5L354 102', 'M366 89L372 95.5L366 102'],
    ['M346 148H365L374 157V180H346Z', 'M365 148V157H374', 'M351 162H362', 'M351 168H369', 'M351 174H369'],
    ['M346 222H374A6 6 0 0 1 380 228V240A6 6 0 0 1 374 246H356L349 253V246H346A6 6 0 0 1 340 240V228A6 6 0 0 1 346 222Z', 'M348 231H372', 'M348 238H364'],
    ['M340 298H380L377 326H343Z', 'M352 298V294A8 8 0 0 1 368 294V298'],
  ];
  const names = [T('소프트웨어', 'software'), T('글', 'writing'), T('가르침', 'teaching'), T('판매', 'selling')];
  glyphs.forEach((ds, i) => {
    const t0 = t;
    ds.forEach((d, j) => S(d, { w: j ? 1.4 : 1.9, thin: j ? 0.55 : 0.35, parent: gC, speed: 900 }, 0.07));
    pen.after(penText(gC, CX, OY[i] + 38, names[i], 'pn-label pn-c'), t0 + 0.2);
    t = t0 + 0.32;
  });
  t += 0.2;

  // ── the turn: before → now ──
  const arc = S('M220 36Q360 -4 500 36', { w: 1.5, thin: 0.5, speed: 620 }, 0);
  const ang = Math.atan2(36 + 4, 500 - 360), hd = (da) => `${f1(500 - 9 * Math.cos(ang + da))} ${f1(36 - 9 * Math.sin(ang + da))}`;
  t += arc.dur * 0.9;
  S(`M${hd(0.5)}L500 36L${hd(-0.5)}`, { w: 1.5, thin: 0.5, dur: 0.2 });

  // ── now: one person + AI ──
  A(penText(gR, RX, 26, T('이제', 'now'), 'pn-note pn-sm pn-c'));
  A(penText(gR, RX, 52, T('한 사람 + AI', 'one person + AI'), 'pn-label pn-c'));
  bust(gR, 544, 180, 20, 2.4);
  A(penMath(gR, 597, 206, '+', { 'text-anchor': 'middle' }));
  S('M630 176H658A10 10 0 0 1 668 186V214A10 10 0 0 1 658 224H630A10 10 0 0 1 620 214V186A10 10 0 0 1 630 176Z', { w: 2.2, parent: gR, speed: 900 }, 0.3);
  for (const d of [-12, 0, 12]) {
    for (const p of [`M${644 + d} 176V167`, `M${644 + d} 224V233`, `M620 ${200 + d}H611`, `M668 ${200 + d}H677`]) S(p, { w: 1.3, thin: 0.6, dur: 0.14, parent: gR }, 0);
  }
  t += 0.12;
  A(penMath(gR, 644, 205, 'AI', { 'text-anchor': 'middle', class: 'pn-math pn-sm' }));
  t += 0.2;
  A(svgEl('circle', { cx: 492, cy: MID, r: 2.6, fill: PEN.ink }, gR));
  const fanR = OY.map((y) => `M492 ${MID}C452 ${MID} 428 ${y} 388 ${y}`);
  fanR.forEach((d) => S(d, { w: 1.4, thin: 0.55, parent: gR, speed: 520 }, 0.08));

  // ── the work flowing, on whichever side is doing it ──
  const flow = (ds) => {
    const fg = svgEl('g', { class: 'pc-company-g' }, g);
    fg.style.opacity = 0;
    return { fg, ps: ds.map((d) => svgEl('path', { d, fill: 'none', stroke: PEN.teal, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-dasharray': '0.1 12' }, fg)) };
  };
  const fl = { before: flow(fanL), now: flow(fanR) };

  // ── Before / Now ──
  const ctl = document.createElement('div');
  ctl.className = 'pc-company-ctl';
  ctl.setAttribute('role', 'group');
  ctl.setAttribute('aria-label', 'Before / Now');
  st.appendChild(ctl);
  const btn = {};
  let state = null, touched = false, drawn = false;
  for (const k of ['before', 'now']) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = k === 'before' ? 'Before' : 'Now';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => { touched = true; set(k); });
    ctl.appendChild(b); btn[k] = b;
  }
  function set(k) {
    state = k;
    gL.style.opacity = k === 'now' ? 0.3 : 1;
    gR.style.opacity = k === 'before' ? 0.3 : 1;
    // the dots only flow once the ink they ride on has been written
    fl.before.fg.style.opacity = drawn && k === 'before' ? 1 : 0;
    fl.now.fg.style.opacity = drawn && k === 'now' ? 1 : 0;
    for (const n in btn) btn[n].setAttribute('aria-pressed', String(n === k));
    kick();
  }
  pen.onDone = () => { setTimeout(() => { drawn = true; set(touched ? state : 'now'); }, reduced ? 0 : 450); };

  // quiet motion: dots drift from the maker to the work; only while on screen
  let vis = false, raf = 0, last = 0, off = 0;
  const tick = (now) => {
    raf = 0;
    if (!vis || reduced || !drawn) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    off -= dt * 20;
    for (const side of [fl.before, fl.now]) for (const p of side.ps) p.setAttribute('stroke-dashoffset', f1(off));
    raf = requestAnimationFrame(tick);
  };
  function kick() { if (!raf && vis && !reduced && drawn) { last = 0; raf = requestAnimationFrame(tick); } }
  onVisible(st, (v) => { vis = v; if (v) kick(); });
}

function penPositions(pen, lang) {
  const { g } = pen;
  const BASE = 174, LY = 236, NY = 260;           // shared ground line, label rows
  const label = (x, ko, en) => pen.after(penText(g, x, LY, tr(lang, ko, en), 'pn-label pn-c'));
  const note = (x, ko, en) => pen.after(penText(g, x, NY, tr(lang, ko, en), 'pn-note pn-c'));
  // hatching keeps its own opacity: pen.after drives style.opacity, so fade a wrapper group instead
  const hatched = (d, op) => { const w = svgEl('g', {}, g); svgEl('path', { d, fill: pen.hatch('ink'), opacity: op }, w); return pen.after(w); };

  /* 1 — the one who signs: a page, a signature in blue, the pen that wrote it */
  const L0 = 80, R0 = 152, T0 = 78, F = 16;
  // the page's right edge breaks (y 129..149) where the pen lies across it
  pen.stroke(`M${R0} 149V${BASE}H${L0}V${T0}H${R0 - F}L${R0} ${T0 + F}V129`, { w: 2.2 });
  pen.stroke(`M${R0 - F} ${T0}V${T0 + F}H${R0}`, { w: 1.4 });
  for (const [y, x2] of [[104, 140], [116, 140], [128, 122]]) pen.stroke(`M92 ${y}H${x2}`, { w: 1.2, color: PEN.dim, speed: 900 });
  pen.stroke('M92 160H140', { w: 1, color: PEN.dim, speed: 900 });
  pen.stroke('M94 156C98 144 104 142 103 152C102 160 108 156 112 150C116 144 118 154 122 154C126 154 128 146 132 150C134 152 136 154 141 151', { w: 2.4, color: PEN.orange, speed: 260 });
  // the fountain pen, nib on the last letter, lying at 45 degrees
  const tip = [141, 151], ax = [Math.SQRT1_2, -Math.SQRT1_2], nx = [Math.SQRT1_2, Math.SQRT1_2];
  const P = (u, v) => `${f1(tip[0] + u * ax[0] + v * nx[0])} ${f1(tip[1] + u * ax[1] + v * nx[1])}`;
  pen.stroke(`M${P(0, 0)}L${P(14, 4)}L${P(24, 5.5)}L${P(74, 5.5)}Q${P(80, 5.5)} ${P(80, 0)}Q${P(80, -5.5)} ${P(74, -5.5)}L${P(24, -5.5)}L${P(14, -4)}Z`, { w: 1.8 });
  pen.stroke(`M${P(4, 0)}L${P(11, 0)}M${P(24, -5.5)}L${P(24, 5.5)}M${P(30, -5.5)}L${P(30, 5.5)}`, { w: 1.2, speed: 900 });
  label(120, '서명하는 자리', 'The one who signs');
  note(120, '결과를 책임진다', 'answering for the outcome');

  /* 2 — the one who is there: a body standing on the ground, under a pin */
  const X2 = 360, r2 = 18;
  pen.stroke(`M290 ${BASE}H430`, { w: 2.2 });
  hatched(`M298 ${BASE + 3}H422L412 ${BASE + 17}H308Z`, 0.5);
  penBust(pen, X2, BASE - r2 * 3, r2);            // shoulders end on the ground line
  pen.stroke(`M${X2} 92C${X2 - 10} 80 ${X2 - 11} 74 ${X2 - 11} 66A11 11 0 1 1 ${X2 + 11} 66C${X2 + 11} 74 ${X2 + 10} 80 ${X2} 92`, { w: 2, color: PEN.orange });
  pen.after(svgEl('circle', { cx: X2, cy: 66, r: 3.4, fill: PEN.orange }, g));
  label(X2, '그곳에 있는 자리', 'The one who is there');
  note(X2, '몸으로 현장에 선다', 'present, in the body');

  /* 3 — the one people come to: many lines pointing in */
  const C = [600, 144], r3 = 16, aim = [600, 136], RING = 36;   // every arrow aims at the figure and stops on one ring
  penBust(pen, C[0], BASE - r3 * 3, r3);
  const flows = [];
  const people = [180, 210, 240, 270, 300, 330, 360].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return [C[0] + 100 * Math.cos(a), C[1] + 96 * Math.sin(a)];
  });
  people.forEach((p) => penBust(pen, f1(p[0]), f1(p[1] - 6), 6, { w: 1.6 }));
  people.forEach((p) => {
    const dx = aim[0] - p[0], dy = aim[1] - p[1], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
    const s = [f1(p[0] + ux * 24), f1(p[1] + uy * 24)], q = [f1(aim[0] - ux * RING), f1(aim[1] - uy * RING)];
    const d = `M${s[0]} ${s[1]}L${q[0]} ${q[1]}`;
    pen.stroke(d, { w: 1.3, color: PEN.dim, speed: 500 });
    const a = Math.atan2(uy, ux), h = (da) => `${f1(q[0] - 8 * Math.cos(a + da))} ${f1(q[1] - 8 * Math.sin(a + da))}`;
    pen.stroke(`M${h(0.5)}L${q[0]} ${q[1]}L${h(-0.5)}`, { w: 1.6, color: PEN.orange, speed: 500 });
    flows.push(d);
  });
  label(C[0], '찾아오는 자리', 'The one people come to');
  note(C[0], '사람들이 스스로 모여든다', 'others gather on their own');

  // after the ink settles: blue dots drift inward along the lines, only while on screen
  if (reduced) return;
  const dots = flows.map((d) => {
    const el = svgEl('path', { d, fill: 'none', stroke: PEN.orange, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-dasharray': '0.01 12' }, g);
    el.style.opacity = 0; el.style.transition = 'opacity .8s';
    return el;
  });
  let off = 0, running = false, ready = false, prev = 0;
  const loop = () => {
    if (running || !ready || !pen.visible) return;
    running = true; prev = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      off = (off - dt * 9) % 12;
      for (const el of dots) el.setAttribute('stroke-dashoffset', f1(off));
      if (pen.visible) requestAnimationFrame(frame); else running = false;
    };
    requestAnimationFrame(frame);
  };
  pen.onDone = () => { ready = true; dots.forEach((el) => { el.style.opacity = 0.85; }); loop(); };
  onVisible(pen.st, (v) => { if (v) requestAnimationFrame(loop); });
}

/* pen: the shape of a network — 1:1, 1:N, N:1, N:1 + AI. dots are people, the chip is AI,
   beads flowing along the lines show which way attention and work travel */
function penNetwork(pen, lang) {
  const { g, st, svg, defs } = pen;
  st.classList.add('pn-net');
  svg.setAttribute('aria-label', tr(lang, '관계의 위상 구조', 'Topology of relationships'));
  const CX = 360, CY = 176, RX = 256, RY = 134, NP = 15, HUB_R = 22;
  const mono = PEN.yellow === PEN.ink;
  const now = () => performance.now() / 1000;
  const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 2.2);
  const ringAt = (k, n) => { const a = (k / n) * Math.PI * 2 - Math.PI / 2; return [CX + Math.cos(a) * RX, CY + Math.sin(a) * RY]; };

  // spotlight wash behind "me" (off in monochrome, like the chess figure)
  const grd = svgEl('radialGradient', { id: pen.id + 'nglow' }, defs);
  svgEl('stop', { offset: 0, 'stop-color': PEN.yellow, 'stop-opacity': mono ? 0 : 0.2 }, grd);
  svgEl('stop', { offset: 1, 'stop-color': PEN.yellow, 'stop-opacity': 0 }, grd);
  const glow = svgEl('circle', { r: 80, cx: CX, cy: CY, fill: `url(#${pen.id}nglow)`, opacity: 0 }, g);
  const gE = svgEl('g', {}, g), gN = svgEl('g', {}, g);

  // ---- nodes: people are small pen rings, "me" is the blue one ----
  const spring = (v) => new Spring(v, 120, 20);   // ζ ≈ 0.9: a glide, not a bounce
  const person = (key, color, r) => ({ key, color, x: spring(CX), y: spring(CY), r: spring(r), tx: CX, ty: CY, tr: r, rel: 0, born: Infinity, el: svgEl('path', { fill: color }, gN) });
  const hub = person('me', PEN.yellow, 8);
  const people = Array.from({ length: NP }, (_, k) => person('p' + k, PEN.ink, 6));
  const humans = [hub, ...people];
  const circ = (x, y, r, p) => {
    const m = Math.max(2, Math.round(30 * p)), a0 = -Math.PI / 2 - 0.25, span = (Math.PI * 2 + 0.6) * p, out = [];
    for (let i = 0; i <= m; i++) { const a = a0 + (span * i) / m; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    return out;
  };
  // the label's outline stroke follows `color`, which .pn-blue does not set in every accent
  const labOut = penText(gN, 0, 0, tr(lang, '나', 'me'), 'pn-label pn-c pn-blue', { opacity: 0, style: `color:${PEN.yellow}` });
  const labIn = penText(gN, 0, 0, tr(lang, '나', 'me'), 'pn-label pn-c pn-blue', { opacity: 0, style: `color:${PEN.yellow}` });

  // ---- the AI chip (same glyph as the chess engine, smaller) ----
  const ai = { key: 'ai', x: spring(CX), y: spring(CY), tx: CX, ty: CY, rel: 0, show: false, shownAt: Infinity, hiddenAt: -Infinity };
  const aiG = svgEl('g', { opacity: 0 }, gN);
  const aiBody = svgEl('path', { fill: PEN.ink }, aiG);
  let pins = '';
  for (const u of [-9, 0, 9]) {
    for (const [x1, y1, x2, y2] of [[u, -25, u, -18], [u, 18, u, 25], [-25, u, -18, u], [18, u, 25, u]]) {
      const seg = []; for (let i = 0; i <= 4; i++) seg.push([lerp(x1, x2, i / 4), lerp(y1, y2, i / 4)]);
      pins += nib(seg, 1.4, 0.6);
    }
  }
  const aiPins = svgEl('path', { fill: PEN.ink, d: pins, opacity: 0 }, aiG);
  const aiTxt = penMath(aiG, 0, 5, 'AI', { 'text-anchor': 'middle', class: 'pn-math pn-sm', opacity: 0 });
  const bp = pen.sample('M-12 -18h24a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6h-24a6 6 0 0 1-6-6v-24a6 6 0 0 1 6-6z', 2).pts;
  const bodyPts = bp.concat(bp.slice(1, 7));   // overlap the join so the square closes cleanly
  const AI_R = 29;

  // ---- legend: blue beads = attention, ink dashes = work ----
  const LEG = [['', tr(lang, '관심', 'attention')], ['ai', tr(lang, '결과물', 'work')]];
  LEG.forEach(([kind, label], i) => {
    const y = 30 + i * 28;
    for (let j = 0; j < 3; j++) {
      const x = 560 + j * 12;
      pen.stroke(kind ? `M${x} ${y - 5}L${x + 7} ${y - 5}` : `M${x + 2.5} ${y - 5}L${x + 4.5} ${y - 5}`, { w: kind ? 2.2 : 3.4, color: kind ? PEN.ink : PEN.yellow, at: 1.3 + i * 0.2 + j * 0.06, dur: 0.18 });
    }
    pen.after(penText(g, 604, y, label, 'pn-note'), 1.4 + i * 0.2);
  });

  // ---- caption under the graph: the mode, then what it means ----
  const capG = svgEl('g', { class: 'pn-net-cap' }, g);
  const title = svgEl('text', { x: CX, y: 366, class: 'pn-label pn-c' }, capG);
  const note1 = penText(capG, CX, 398, '', 'pn-note pn-c'), note2 = penText(capG, CX, 424, '', 'pn-note pn-c');
  pen.after(capG, 1.1);

  // ---- the four shapes ----
  const MODES = {
    '1:1': {
      key: '1:1', t: tr(lang, '개별적 노동', 'labour, one at a time'),
      s: [tr(lang, '한 사람의 시간이 한 사람에게.', 'One person’s time, to one person.'), tr(lang, '시간을 더 쓰는 것 말고는 늘릴 방법이 없다.', 'The only way to grow is to spend more hours.')],
      layout() {
        humans.forEach((h, k) => {
          const pair = k >> 1, side = k & 1, col = pair % 4, row = pair >> 2;
          h.tx = CX + (col - 1.5) * 150 + (side ? 32 : -32); h.ty = CY + (row ? 68 : -68); h.tr = 6;
        });
        hub.tr = 8;
        const E = []; for (let k = 0; k < humans.length; k += 2) E.push([humans[k], humans[k + 1], 'both']);
        return { ai: false, edges: E };
      },
    },
    '1:N': {
      key: '1:N', t: tr(lang, 'AI의 생산 구조', 'how AI produces'),
      s: [tr(lang, '하나의 시스템이 모두에게 개인화된 결과물을 공급한다.', 'One system supplies a personalised result to everyone.'), tr(lang, '공급은 사실상 무한해진다.', 'Supply becomes nearly unlimited.')],
      layout() {
        humans.forEach((h, k) => { [h.tx, h.ty] = ringAt(k, humans.length); h.tr = 6; });
        hub.tr = 8; ai.tx = CX; ai.ty = CY;
        return { ai: true, edges: humans.map((h) => [ai, h, 'ai']) };
      },
    },
    'N:1': {
      key: 'N:1', t: tr(lang, '무대 위의 사람', 'the person on stage'),
      s: [tr(lang, '다수의 관심과 신뢰가 한 사람에게 모인다.', 'Many people’s attention and trust flow to one person.'), tr(lang, '사람의 시간과 애착은 늘어나지 않는다.', 'Human time and affection do not scale.')],
      layout() {
        people.forEach((h, k) => { [h.tx, h.ty] = ringAt(k, NP); h.tr = 6; });
        hub.tx = CX; hub.ty = CY; hub.tr = HUB_R; ai.tx = CX; ai.ty = CY;
        return { ai: false, edges: people.map((h) => [h, hub, '']) };
      },
    },
    'N:1+AI': {
      key: 'N:1 + AI', t: tr(lang, '증폭된 인간', 'the amplified human'),
      s: [tr(lang, '관계는 사람이 소유하고,', 'The human owns the relationships;'), tr(lang, '생산은 AI가 확장한다.', 'AI extends what they can make.')],
      layout() {
        people.forEach((h, k) => { [h.tx, h.ty] = ringAt(k, NP); h.tr = 6; });
        hub.tx = CX - 50; hub.ty = CY; hub.tr = HUB_R; ai.tx = CX + 52; ai.ty = CY;
        return { ai: true, edges: [...people.map((h) => [h, hub, '']), [hub, ai, 'ai'], ...people.map((h) => [ai, h, 'ai'])] };
      },
    },
  };
  const ORDER = Object.keys(MODES);

  // ---- edges: a hairline written from source to target, with beads flowing along it ----
  const edges = new Map();
  const STYLE = {
    both: { c: PEN.ink, op: 0.5, w: 1.5 },
    ai: { c: PEN.ink, op: 0.26, w: 1.1, dash: 7, dw: 2, dop: 0.85 },
    '': { c: PEN.yellow, op: mono ? 0.26 : 0.36, w: 1.1, dash: 0.5, dw: 3.4, dop: 1 },
  };
  const mkEdge = (a, b, kind, born) => {
    const S = STYLE[kind], eg = svgEl('g', {}, gE);
    return { a, b, kind, born, dying: 0, eg, base: svgEl('path', { fill: S.c, opacity: S.op }, eg), dash: svgEl('path', { fill: S.c, opacity: S.dop ?? 1 }, eg) };
  };
  const pos = (n) => [n.x.v, n.y.v];
  const rad = (n) => (n === ai ? AI_R : Math.max(2, n.r.v) + 5);

  let mode = '', revealed = false, auto = !reduced, autoAt = Infinity, capTimer = 0;
  function caption(m, instant) {
    const M = MODES[m], els = [title, note1, note2];
    const fill = () => {
      title.textContent = '';
      const mt = svgEl('tspan', { class: 'pn-math' }, title);
      for (const part of M.key.match(/[A-Za-z]+|[^A-Za-z]+/g)) { const s = svgEl('tspan', { class: /[A-Za-z]/.test(part) ? 'i' : 'u' }, mt); s.textContent = part; }
      svgEl('tspan', {}, title).textContent = ' — ' + M.t;
      note1.textContent = M.s[0]; note2.textContent = M.s[1];
      els.forEach((e) => (e.style.opacity = 1));
    };
    clearTimeout(capTimer);
    if (instant || reduced) fill();
    else { els.forEach((e) => (e.style.opacity = 0)); capTimer = setTimeout(fill, 280); }
  }
  function setMode(m, first) {
    if (m === mode) return;
    mode = m;
    const T = now();
    const L = MODES[m].layout();
    humans.forEach((h, i) => (h.rel = first || reduced ? 0 : T + i * 0.018));
    ai.rel = 0;
    if (first) for (const n of [...humans, ai]) { n.x.v = n.x.t = n.tx; n.y.v = n.y.t = n.ty; if (n.r) n.r.v = n.r.t = n.tr; }
    if (L.ai && !ai.show) {
      ai.show = true; ai.shownAt = !revealed ? Infinity : reduced ? -Infinity : T + 0.25;
      ai.x.v = ai.x.t = ai.tx; ai.y.v = ai.y.t = ai.ty; ai.x.vel = ai.y.vel = 0;
    } else if (!L.ai && ai.show) { ai.show = false; ai.hiddenAt = reduced ? -Infinity : T; }
    // keep the lines both shapes share; let the rest fade, and write the new ones
    const want = new Map(L.edges.map(([a, b, k]) => [`${a.key}>${b.key}${k}`, [a, b, k]]));
    for (const [key, e] of edges) {
      if (want.has(key)) { e.dying = 0; continue; }
      if (reduced) { e.eg.remove(); edges.delete(key); } else if (!e.dying) e.dying = T;
    }
    let i = 0;
    for (const [key, [a, b, k]] of want) {
      if (edges.has(key)) continue;
      edges.set(key, mkEdge(a, b, k, !revealed ? Infinity : reduced ? -Infinity : T + 0.22 + i++ * 0.022));
    }
    caption(m, first);
    ctl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
  }
  function reveal() {
    revealed = true;
    const T = now(), R = reduced ? -Infinity : 0;
    humans.forEach((h, i) => (h.born = reduced ? R : T + 0.1 + i * 0.06));
    let i = 0;
    for (const e of edges.values()) e.born = reduced ? R : T + 0.62 + i++ * (mode === '1:1' ? 0.12 : 0.05);
    if (ai.show) ai.shownAt = reduced ? R : T + 0.3;
    autoAt = T + 5.2;
  }

  function step(dt, T) {
    for (const n of [...humans, ai]) {
      if (T >= n.rel) { n.x.t = n.tx; n.y.t = n.ty; if (n.r) n.r.t = n.tr; }
      n.x.step(dt); n.y.step(dt); n.r?.step(dt);
    }
  }
  function render(T) {
    // people
    for (const h of humans) {
      const p = ease((T - h.born) / 0.45), r = Math.max(2, h.r.v);
      h.el.setAttribute('d', p > 0.01 ? nib(circ(h.x.v, h.y.v, r, p), 1.8 + (r - 6) * 0.03, 0.35) : '');
    }
    // "me": above the dot while small, inside the ring once it is a stage
    const big = clamp((hub.r.v - 10) / 8, 0, 1), hv = clamp((T - hub.born - 0.3) / 0.4, 0, 1);
    labOut.setAttribute('x', f1(hub.x.v)); labOut.setAttribute('y', f1(hub.y.v - hub.r.v - 11));
    labOut.setAttribute('opacity', f1(clamp(1 - big * 2, 0, 1) * hv * 100) / 100);
    labIn.setAttribute('x', f1(hub.x.v)); labIn.setAttribute('y', f1(hub.y.v + 6));
    labIn.setAttribute('opacity', f1(clamp(big * 2 - 1, 0, 1) * hv * 100) / 100);
    glow.setAttribute('cx', f1(hub.x.v)); glow.setAttribute('cy', f1(hub.y.v));
    glow.setAttribute('opacity', f1(clamp((hub.r.v - 8) / 14, 0, 1) * hv * 100) / 100);
    // the chip
    const pa = ai.show ? ease((T - ai.shownAt) / 0.6) : 1;
    const aop = ai.show ? (T >= ai.shownAt ? 1 : 0) : clamp(1 - (T - ai.hiddenAt) / 0.3, 0, 1);
    aiG.setAttribute('transform', `translate(${f1(ai.x.v)} ${f1(ai.y.v)})`);
    aiG.setAttribute('opacity', f1(aop * 100) / 100);
    aiBody.setAttribute('d', pa > 0.01 ? nib(bodyPts.slice(0, Math.max(2, Math.round(bodyPts.length * pa))), 2.2, 0.35) : '');
    aiPins.setAttribute('opacity', f1(clamp((pa - 0.5) * 2, 0, 1) * 100) / 100);
    aiTxt.setAttribute('opacity', f1(clamp((pa - 0.6) * 2.5, 0, 1) * 100) / 100);
    // lines bend around the stage and the chip instead of running through them
    const obst = [[hub, (hub.r.v + 12) * clamp((hub.r.v - 9) / 9, 0, 1)], [ai, 36 * aop]];
    const flow = reduced ? 0 : T * 14;
    for (const [key, e] of edges) {
      const alpha = e.dying ? 1 - (T - e.dying) / 0.3 : 1;
      if (alpha <= 0) { e.eg.remove(); edges.delete(key); continue; }
      e.eg.setAttribute('opacity', f1(alpha * 100) / 100);
      const S = STYLE[e.kind], A = pos(e.a), B = pos(e.b);
      const L0 = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L0, uy = (B[1] - A[1]) / L0;
      let ox = 0, oy = 0;
      for (const [o, R] of obst) {
        if (R < 1 || o === e.a || o === e.b) continue;
        const qx = o.x.v - A[0], qy = o.y.v - A[1], t = (qx * ux + qy * uy) / L0;
        if (t < 0.06 || t > 0.94) continue;
        const d = -qx * uy + qy * ux;              // signed distance along the left normal
        if (Math.abs(d) >= R) continue;
        const tt = clamp(t, 0.15, 0.85), push = ((R - Math.abs(d)) / (2 * tt * (1 - tt))) * (d >= 0 ? -1 : 1);
        ox += -uy * push; oy += ux * push;
      }
      const qx = (A[0] + B[0]) / 2 + ox, qy = (A[1] + B[1]) / 2 + oy, P = [], C = [0];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, u = 1 - t;
        P.push([u * u * A[0] + 2 * u * t * qx + t * t * B[0], u * u * A[1] + 2 * u * t * qy + t * t * B[1]]);
        if (i) C.push(C[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      }
      const at = (s) => {
        s = clamp(s, 0, C[24]); let i = 1;
        while (i < 24 && C[i] < s) i++;
        const k = (s - C[i - 1]) / (C[i] - C[i - 1] || 1);
        return [lerp(P[i - 1][0], P[i][0], k), lerp(P[i - 1][1], P[i][1], k)];
      };
      const s0 = rad(e.a), s1 = C[24] - rad(e.b), len = s1 - s0;
      const p = ease((T - e.born) / (0.4 + len / 900)), sd = s0 + Math.max(0, len) * p;
      if (len < 3 || sd - s0 < 0.6) { e.base.setAttribute('d', ''); e.dash.setAttribute('d', ''); continue; }
      const n = clamp(Math.round((sd - s0) / 7) + 2, 3, 40), seg = [];
      for (let i = 0; i < n; i++) seg.push(at(lerp(s0, sd, i / (n - 1))));
      e.base.setAttribute('d', nib(seg, S.w, 0.5));
      if (!S.dash) { e.dash.setAttribute('d', ''); continue; }
      // beads, moving from source to target; they swell in at the source and thin out at the target
      const per = 22; let d = '';
      for (let s = s0 + (flow % per) - per; s < sd; s += per) {
        const a0 = Math.max(s, s0), a1 = Math.min(s + S.dash, sd);
        if (a1 < a0) continue;
        const f = clamp(Math.min(a0 - s0, s1 - a1) / 9, 0, 1);
        if (f < 0.15) continue;
        const m0 = at(a0), m1 = at(Math.max(a1, a0 + 0.5));   // never a zero-length bead
        d += nib([m0, [(m0[0] + m1[0]) / 2, (m0[1] + m1[1]) / 2], m1], S.dw * (0.35 + 0.65 * f), 0.5);
      }
      if (reduced && p >= 1) {   // no motion: say the direction with a small arrowhead instead
        const tip = at(s1), bk = at(s1 - 6), an = Math.atan2(tip[1] - bk[1], tip[0] - bk[0]);
        const h = (da) => [tip[0] - 8 * Math.cos(an + da), tip[1] - 8 * Math.sin(an + da)];
        d += nib([h(0.45), tip, h(-0.45)], 1.5, 0.5);
      }
      e.dash.setAttribute('d', d);
    }
  }

  // ---- controls: English pills, like the rest of the site's chrome ----
  const ctl = document.createElement('div');
  ctl.className = 'pn-net-ctl'; ctl.setAttribute('role', 'group'); ctl.setAttribute('aria-label', 'Network shape');
  for (const k of ORDER) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.m = k; b.textContent = k;
    ctl.appendChild(b);
  }
  st.appendChild(ctl);
  ctl.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    auto = false; setMode(b.dataset.m); kick();
  });

  // ---- loop: runs only while on screen; with reduced motion, one frame per change ----
  let vis = false, running = false, last = 0;
  function kick() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(tick); }
  function tick(ms) {
    const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000)); last = ms;
    const T = ms / 1000;
    if (auto && revealed && T > autoAt) { setMode(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]); autoAt = T + 5; }
    step(dt, T); render(T);
    if (vis && !reduced) requestAnimationFrame(tick); else running = false;
  }
  onVisible(st, (v) => { vis = v; if (v) { if (!revealed) reveal(); else autoAt = Math.max(autoAt, now() + 2.5); kick(); } });
  setMode('1:1', true);
  render(now());
}

function penTimeline(pen, lang) {
  const { g, st } = pen;
  const ko = lang === 'ko';
  const W = 720, H = 720;
  const NOW = 2026.93, Y0 = 2022, Y1 = 2029.5;
  const X0 = 140, X1 = 680, XR = 700, AY = 124;     // time axis; tasks share its left edge
  const B0 = 192, LP = 34, JP = 98;                  // first baseline, line pitch, job pitch (room between jobs)
  const STAGES = [
    { y: 2022.9, k: 'L1', ko: ['대화', '자연스러운 말로 대화한다', 'ChatGPT 출시'], en: ['Chatbots', 'converses in natural language', 'ChatGPT launches'] },
    { y: 2024.7, k: 'L2', ko: ['추론', '사람 수준으로 문제를 푼다', '추론 모델의 등장'], en: ['Reasoners', 'solves problems at a human level', 'reasoning models arrive'] },
    { y: 2025.3, k: 'L3', ko: ['에이전트', '며칠씩 일을 맡아 수행한다', '실제 업무를 하는 에이전트'], en: ['Agents', 'carries out work for days on its own', 'agents doing real work'] },
    { y: 2026.6, k: 'L4', ko: ['혁신가', '새로운 것을 발견하고 발명한다', '예측 · 올트먼, 아모데이'], en: ['Innovators', 'discovers and invents', 'forecast · Altman, Amodei'] },
    { y: 2027.5, k: 'R', ko: ['로봇', '현실 세계에서 몸으로 일한다', '예측 · 올트먼'], en: ['Robots', 'works in the physical world', 'forecast · Altman'] },
    { y: 2028.6, k: 'L5', ko: ['조직', '한 회사의 일을 통째로 해낸다', '아무도 날짜를 모른다'], en: ['Organizations', 'does the work of a whole company', 'no one knows when'] },
  ];
  const R = { r: tr(lang, '책임', 'responsibility'), b: tr(lang, '몸', 'body'), p: tr(lang, '인격', 'personhood'), e: tr(lang, '관계', 'relationship') };
  // [task, stage key that takes it | null, what keeps it human]
  const JOBS = ko ? [
    ['번역가', [['초벌 번역', 'L1'], ['용어 통일', 'L1'], ['문장 다듬기', 'L2'], ['작가의 목소리 옮기기', null, 'p'], ['번역 공증에 서명', null, 'r']]],
    ['회계사', [['이상 거래 탐지', 'L2'], ['장부 정리', 'L3'], ['신고서 작성', 'L3'], ['절세 전략', 'L4'], ['감사 의견에 서명', null, 'r']]],
    ['개발자', [['반복 코드', 'L1'], ['디버깅', 'L2'], ['기능 구현', 'L3'], ['설계', 'L4'], ['무엇을 만들지 결정', null, 'r']]],
    ['외과의사', [['영상 판독', 'L2'], ['수술 계획', 'L4'], ['봉합 보조', 'R'], ['환자와의 대화', null, 'p'], ['결과를 책임지기', null, 'r']]],
    ['목사', [['설교문 초안', 'L1'], ['행정', 'L3'], ['상담', null, 'p'], ['장례와 결혼 집례', null, 'b'], ['공동체가 모이는 자리', null, 'e']]],
  ] : [
    ['Translator', [['First draft', 'L1'], ['Terminology', 'L1'], ['Line editing', 'L2'], ["Carrying the author's voice", null, 'p'], ['Signing a certified translation', null, 'r']]],
    ['Accountant', [['Fraud detection', 'L2'], ['Bookkeeping', 'L3'], ['Filing returns', 'L3'], ['Tax strategy', 'L4'], ['Signing the audit opinion', null, 'r']]],
    ['Developer', [['Boilerplate', 'L1'], ['Debugging', 'L2'], ['Building features', 'L3'], ['Architecture', 'L4'], ['Deciding what to build', null, 'r']]],
    ['Surgeon', [['Reading scans', 'L2'], ['Surgical planning', 'L4'], ['Assisted suturing', 'R'], ['Talking with the patient', null, 'p'], ['Answering for the outcome', null, 'r']]],
    ['Pastor', [['Drafting sermons', 'L1'], ['Administration', 'L3'], ['Counselling', null, 'p'], ['Funerals and weddings', null, 'b'], ['Being where a community gathers', null, 'e']]],
  ];
  const yearOf = Object.fromEntries(STAGES.map((s) => [s.k, s.y]));
  const X = (y) => X0 + ((y - Y0) / (Y1 - Y0)) * (X1 - X0);
  const XN = X(NOW);
  st.classList.add('ptl');

  // conservative width estimate (used until the real fonts can be measured)
  const est = (s, fs) => { let w = 0; for (const c of s) w += /[ㄱ-힣]/.test(c) ? 1 : c === ' ' ? 0.3 : 0.55; return w * fs; };
  const meas = (el, fb) => { try { const w = el.getComputedTextLength(); return w > 0 ? w : fb; } catch (e) { return fb; } };
  // a math label whose letters are italic (rebuilt in place)
  const setMath = (el, src) => {
    el.textContent = '';
    for (const part of src.match(/[A-Za-z]+|[^A-Za-z]+/g) || []) { const s = svgEl('tspan', { class: /[A-Za-z]/.test(part) ? 'i' : 'u' }, el); s.textContent = part; }
  };

  /* ---- readout: year, stage, note ---------------------------------- */
  const yearEl = pen.after(svgEl('text', { x: 24, y: 40, class: 'pn-math pn-big' }, g), 0.1);
  const title = pen.after(svgEl('text', { x: X0, y: 40, class: 'pn-label' }, g), 0.2);
  const keyEl = svgEl('tspan', { class: 'ptl-k pn-blue' }, title);
  const nameEl = svgEl('tspan', {}, title);
  const noteEl = pen.after(svgEl('text', { x: X0, y: 64, class: 'pn-note' }, g), 0.3);

  /* ---- the AI chip at the origin of the time arrow ------------------ */
  const chip = (cx, cy, s, at) => {
    const h = 32 * s, r = 10 * s, l = 2 * h - 2 * r, p = 12 * s, q = (n) => f1(n);
    pen.stroke(`M${q(cx - h + r)} ${q(cy - h)}h${q(l)}a${q(r)} ${q(r)} 0 0 1 ${q(r)} ${q(r)}v${q(l)}a${q(r)} ${q(r)} 0 0 1 ${q(-r)} ${q(r)}h${q(-l)}a${q(r)} ${q(r)} 0 0 1 ${q(-r)} ${q(-r)}v${q(-l)}a${q(r)} ${q(r)} 0 0 1 ${q(r)} ${q(-r)}z`, { w: 2.2, at });
    // one stroke per pin: a multi-part path would be joined up by the nib
    for (const o of [-16 * s, 0, 16 * s]) {
      for (const d of [`M${q(cx + o)} ${q(cy - h - p)}v${q(p)}`, `M${q(cx + o)} ${q(cy + h)}v${q(p)}`, `M${q(cx - h - p)} ${q(cy + o)}h${q(p)}`, `M${q(cx + h)} ${q(cy + o)}h${q(p)}`]) pen.stroke(d, { w: 1.3, thin: 0.6, at: at + 0.15 });
    }
    pen.after(penMath(g, cx, cy + 5, 'AI', { 'text-anchor': 'middle', class: 'pn-math pn-sm' }), at + 0.2);
  };
  chip(76, AY, 0.7, 0);

  /* ---- the time axis: solid up to now, dashed beyond, broken at each stage ---- */
  const gapAt = (x) => STAGES.some((s) => Math.abs(X(s.y) - x) < 8);
  // the axis writes itself left to right; when(x) is the moment the nib passes x
  const trail = [[X0 - 24, 0.25]];
  const when = (x) => { let i = 1; while (i < trail.length - 1 && trail[i][0] < x) i++; const [a, ta] = trail[i - 1], [b, tb] = trail[i] || trail[i - 1]; return b > a ? lerp(ta, tb, clamp((x - a) / (b - a), 0, 1)) : ta; };
  let t = 0.25;
  const cuts = [X0 - 24, ...STAGES.filter((s) => s.y <= NOW).flatMap((s) => [X(s.y) - 8, X(s.y) + 8]), XN];
  for (let i = 0; i < cuts.length; i += 2) {
    const s = pen.stroke(`M${f1(cuts[i])} ${AY}L${f1(cuts[i + 1])} ${AY}`, { w: 2, speed: 900, at: t });
    t += s.dur; trail.push([cuts[i + 1], t]);
  }
  for (let x = XN + 6; x + 7 <= X1 + 14; x += 13) {
    if (gapAt(x) || gapAt(x + 7)) continue;
    pen.stroke(`M${f1(x)} ${AY}L${f1(x + 7)} ${AY}`, { w: 2, at: t }); t += 0.035; trail.push([x + 7, t]);
  }
  pen.stroke(`M${X1 + 7} ${AY - 4.5}L${X1 + 14} ${AY}L${X1 + 7} ${AY + 4.5}`, { w: 1.6, at: t });
  // even years below the axis
  for (let y = 2022; y <= 2028; y += 2) {
    pen.stroke(`M${f1(X(y))} ${AY + 4}L${f1(X(y))} ${AY + 9}`, { w: 1.3, speed: 300, at: when(X(y)) });
    pen.after(penText(g, f1(X(y)), 148, String(y), 'pn-num pn-c'), when(X(y)) + 0.05);
  }
  // now
  pen.stroke(`M${f1(XN)} ${AY - 10}L${f1(XN)} ${AY + 10}`, { w: 1.6, thin: 0.6, at: when(XN) });
  pen.after(penText(g, f1(XN), 148, tr(lang, '지금', 'now'), 'pn-note pn-c'), when(XN) + 0.1);
  // stage marks: drawn rings up to now, dashed rings for forecasts; a key above each
  const marks = STAGES.map((s) => {
    const x = f1(X(s.y)), at = when(X(s.y));
    if (s.y <= NOW) pen.stroke(`M${x} ${AY - 5}a5 5 0 1 1 -0.1 0`, { w: 1.8, thin: 0.5, at });
    else pen.after(svgEl('circle', { cx: x, cy: AY, r: 5, fill: 'none', stroke: PEN.ink, 'stroke-width': 1.1, 'stroke-dasharray': '2.1 2.2' }, g), at);
    const key = pen.after(penMath(g, x, 106, s.k, { 'text-anchor': 'middle', class: 'pn-math pn-faint' }), at + 0.1);
    return { s, key };
  });
  // moving parts: filled stage dots and the cursor, revealed with the drawing
  const dyn = pen.after(svgEl('g', {}, g), t);
  marks.forEach((m) => { m.dot = svgEl('circle', { cx: f1(X(m.s.y)), cy: AY, r: 2.4, fill: PEN.blue, opacity: 0, class: 'pn-swap' }, dyn); });
  const cursor = svgEl('circle', { cx: X0, cy: AY, r: 4.5, fill: PEN.blue }, dyn);

  /* ---- jobs: tasks the machine can take on the first ruled line, ----
     ---- what stays human on the second, each with its reason       ---- */
  const AREA = XR - X0;
  const rule = 'rgba(243,240,232,.2)';
  const rows = JOBS.map(([job, tasks], j) => {
    const b = B0 + j * JP, at = 0.9 + j * 0.18;
    pen.stroke(`M${X0} ${b + 8}L${XR} ${b + 8}`, { w: 1.1, thin: 0.7, color: rule, speed: 1600, at });
    pen.stroke(`M${X0} ${b + LP + 8}L${XR} ${b + LP + 8}`, { w: 1.1, thin: 0.7, color: rule, speed: 1600, at: at + 0.08 });
    pen.after(penText(g, 24, b, job, 'pn-label ptl-job'), at);
    const count = pen.after(svgEl('text', { x: 24, y: b + LP, class: 'pn-math pn-sm pn-faint' }, g), at + 0.05);
    const mk = ([s, k, h], base, i) => ({
      s, base, y: k ? yearOf[k] : null, p: 0, goal: 0,
      el: pen.after(penText(g, X0, base, s, 'pn-label ptl-task'), at + 0.15 + i * 0.06),
      tag: h ? pen.after(penText(g, X0, base + 26, R[h], 'pn-note ptl-tag'), at + 0.45 + i * 0.04) : null,
    });
    const ai = tasks.filter((x) => x[1]).map((x, i) => mk(x, b, i));
    const hu = tasks.filter((x) => !x[1]).map((x, i) => mk(x, b + LP, ai.length + i));
    return { count, n: tasks.length, ai, lines: [ai, hu] };
  });
  const aiTasks = rows.flatMap((r) => r.ai), N = rows.reduce((a, r) => a + r.n, 0);
  const strikes = svgEl('g', {}, g);
  aiTasks.forEach((x) => { x.strike = svgEl('path', { fill: PEN.blue }, strikes); });
  const kinds = [...new Set(rows.flatMap((r) => r.lines[1]).map((x) => x.tag && x.tag.textContent).filter(Boolean))];

  // lay each ruled line out from measured widths (the type sizes come from the
  // stylesheet, so read them); squeeze a line only if a font runs wide
  const size = (el, fb) => parseFloat(getComputedStyle(el).fontSize) || fb;
  function layout() {
    for (const r of rows) for (const line of r.lines) {
      line.forEach((x) => {
        x.el.style.fontSize = ''; x.fs = size(x.el, 17);
        if (x.tag) { x.tag.style.fontSize = ''; x.tfs = size(x.tag, 15); x.tag.setAttribute('y', f1(x.base + 12 + x.tfs * 0.82)); }
      });
      const ws = line.map((x) => [meas(x.el, est(x.s, x.fs)), x.tag ? meas(x.tag, est(x.tag.textContent, x.tfs)) : 0]);
      const sum = ws.reduce((a, [w, v]) => a + Math.max(w, v), 0), n = line.length;
      const gap = n > 1 ? clamp((AREA - sum) / (n - 1), 12, 26) : 0;
      const k = Math.min(1, (AREA - gap * (n - 1)) / sum);
      let x0 = X0;
      line.forEach((x, i) => {
        if (k < 1) { x.fs *= k; x.el.style.fontSize = f1(x.fs) + 'px'; if (x.tag) x.tag.style.fontSize = f1(x.tfs * k) + 'px'; }
        x.x = x0; x.w = ws[i][0] * k;
        x.el.setAttribute('x', f1(x0)); if (x.tag) x.tag.setAttribute('x', f1(x0));
        x0 += Math.max(ws[i][0], ws[i][1]) * k + gap;
        if (x.strike) { x.pts = strikePts(x); drawStrike(x); }
      });
    }
  }
  // the strike: a slightly rising, faintly bowed nib line through the word
  function strikePts(x) {
    const a = x.x - 4, z = x.x + x.w + 4, y = x.base - x.fs * (ko ? 0.36 : 0.3), out = [];
    for (let i = 0; i <= 24; i++) { const u = i / 24; out.push([lerp(a, z, u), y + 1.2 - 2.4 * u - 1.6 * Math.sin(Math.PI * u)]); }
    return out;
  }
  function drawStrike(x) {
    if (!x.pts || x.p <= 0.001) { x.strike.setAttribute('d', ''); return; }
    const f = x.p * 24, i = Math.floor(f), pts = x.pts.slice(0, i + 1);
    if (i < 24) { const a = x.pts[i], b = x.pts[i + 1], u = f - i; pts.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u)]); }
    if (pts.length < 2) pts.push([pts[0][0] + 0.5, pts[0][1]]);
    x.strike.setAttribute('d', nib(pts, 2.3, 0.4));
  }

  /* ---- the closing line ---------------------------------------------- */
  const MY = B0 + 4 * JP + LP + 64;                  // below the last row's reason tags
  const msgA = pen.after(svgEl('text', { x: 24, y: MY, class: 'pn-note' }, g), 2.0);
  const msgB = svgEl('text', { x: 24, y: MY + 26, class: 'pn-label pn-red pn-swap', opacity: 0 }, pen.after(svgEl('g', {}, g), 2.0));
  msgB.textContent = kinds.join(' · ');
  const msg = (parts) => {
    msgA.textContent = '';
    for (const [s, em] of parts) svgEl('tspan', em ? { fill: PEN.ink, style: `color:${PEN.ink}` } : {}, msgA).textContent = s;
  };

  /* ---- controls (English UI) and scrubbing on the axis ---------------- */
  const ctrl = document.createElement('div');
  ctrl.className = 'ptl-ctrl';
  ctrl.innerHTML = `<button type="button" class="ptl-play">Play</button><input class="ptl-range" type="range" min="${Y0}" max="${Y1}" step="0.01" value="${Y0}" aria-label="Year">`;
  st.appendChild(ctrl);
  const btn = ctrl.querySelector('.ptl-play'), range = ctrl.querySelector('.ptl-range');
  range.style.color = PEN.blue;
  const hit = svgEl('rect', { x: X0 - 16, y: AY - 36, width: X1 - X0 + 32, height: 64, fill: 'transparent', class: 'ptl-hit' }, g);

  let year = Y0, playing = false, touched = false, drag = false, raf = 0, last = 0, curK = null;
  const label = () => { btn.textContent = playing ? 'Pause' : year >= Y1 - 1e-6 ? 'Replay' : 'Play'; };
  function set(y, fromTick) {
    year = clamp(y, Y0, Y1);
    range.value = year.toFixed(2);
    cursor.setAttribute('cx', f1(X(year)));
    yearEl.textContent = String(Math.floor(year));
    const cur = [...STAGES].reverse().find((s) => s.y <= year);
    if ((cur && cur.k) !== curK) {
      curK = cur && cur.k;
      const L = cur && cur[ko ? 'ko' : 'en'];
      setMath(keyEl, cur ? cur.k : '');
      nameEl.setAttribute('dx', cur ? 10 : 0);
      nameEl.textContent = L ? `${L[0]} — ${L[1]}` : tr(lang, 'AI 이전', 'Before AI');
      noteEl.textContent = L ? L[2] : '';
    }
    marks.forEach((m) => { const on = m.s.y <= year; m.dot.setAttribute('opacity', on ? 1 : 0); m.key.classList.toggle('pn-faint', !on); });
    let moved = 0;
    for (const x of aiTasks) { const on = year >= x.y; x.goal = on ? 1 : 0; x.el.classList.toggle('ptl-gone', on); moved += on; }
    rows.forEach((r) => { r.count.textContent = `${r.n - r.ai.filter((x) => x.goal).length}/${r.n}`; });
    const done = moved === aiTasks.length;
    rows.forEach((r) => r.lines[1].forEach((x) => x.tag?.classList.toggle('pn-red', done)));
    msgB.setAttribute('opacity', done ? 1 : 0);
    msg(!cur ? [[tr(lang, 'Play를 눌러 시간을 흘려 보세요. 시간축을 끌어도 됩니다.', 'Press Play to let time run, or drag along the timeline.')]]
      : done ? [[tr(lang, '계단을 끝까지 올라도 남는 일들', 'What remains after every stage')]]
      : ko ? [[`${N}개의 일 중 `], [`${moved}개`, 1], ['가 넘어갔습니다. 사라진 직업은 아직 없습니다.']]
      : [[String(moved), 1], [` of ${N} tasks have moved. No job has disappeared.`]]);
    label();
    if (!fromTick) kick();
  }
  function tick(T) {
    raf = 0;
    const dt = last ? Math.min(0.05, (T - last) / 1000) : 1 / 60; last = T;
    if (!pen.visible) { pause(); aiTasks.forEach((x) => { x.p = x.goal; drawStrike(x); }); last = 0; return; }
    if (playing) { set(year + dt * 0.75, true); if (year >= Y1) pause(); }
    let moving = false;
    for (const x of aiTasks) {
      if (x.p === x.goal) continue;
      x.p = reduced ? x.goal : x.goal > x.p ? Math.min(1, x.p + dt * 2.4) : Math.max(0, x.p - dt * 3.2);
      drawStrike(x);
      if (x.p !== x.goal) moving = true;
    }
    if (playing || moving) raf = requestAnimationFrame(tick); else last = 0;
  }
  function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
  function start() { if (year >= Y1 - 1e-6) set(Y0); playing = true; label(); kick(); }
  function pause() { playing = false; label(); }

  btn.addEventListener('click', () => { touched = true; playing ? pause() : start(); });
  range.addEventListener('input', () => { touched = true; pause(); set(+range.value); });
  const yrAt = (e) => {
    const x = pen.point(e).x, m = STAGES.find((s) => Math.abs(X(s.y) - x) < 8);
    return m ? m.y + 0.01 : Y0 + ((x - X0) / (X1 - X0)) * (Y1 - Y0);
  };
  hit.addEventListener('pointerdown', (e) => { touched = true; drag = true; pause(); hit.setPointerCapture(e.pointerId); set(yrAt(e)); });
  hit.addEventListener('pointermove', (e) => { if (drag) set(yrAt(e)); });
  hit.addEventListener('pointerup', () => { drag = false; });
  hit.addEventListener('pointercancel', () => { drag = false; });

  layout();
  set(Y0);
  document.fonts?.ready.then(layout);
  document.fonts?.addEventListener?.('loadingdone', layout);
  // after the drawing has written itself on, let time run once — if the reader
  // scrolled away meanwhile, wait until the figure is back in view
  let seen = false, due = false;
  const autoplay = () => { if (due && !touched && pen.visible) { due = false; start(); } };
  onVisible(st, (v) => {
    if (!v) return pause();
    if (!seen) { seen = true; layout(); }
    if (due) setTimeout(autoplay, 400);
  });
  pen.onDone = () => {
    if (touched) return;
    if (reduced) return set(NOW);
    due = true;
    setTimeout(autoplay, 500);
  };
}

/* attention — Apple-clean: pick a word, ribbons rise to every word it looks at; weights are a softmax, so they add to 100% */
function attention(fig, lang) {
  const st = stage(fig);
  st.classList.add('att');
  const mono = PEN.hue.length === 1;
  st.style.setProperty('--tint', mono ? '15%' : '28%');
  const cl = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  // cubic-bezier(.2,.9,.25,1), solved by bisection
  const ease = (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bz = (p1, p2, t) => 3 * p1 * t * (1 - t) * (1 - t) + 3 * p2 * t * t * (1 - t) + t * t * t;
    let lo = 0, hi = 1, t = x;
    for (let k = 0; k < 24; k++) { t = (lo + hi) / 2; if (bz(0.2, 0.25, t) < x) lo = t; else hi = t; }
    return bz(0.9, 1, t);
  };

  // tokens: whitespace words (punctuation stays on its word so it never wraps alone)
  const T = tr(lang, '고양이가 매트 위에 앉았다, 그것은 따뜻했기 때문이다', 'The cat sat on the mat because it was warm').trim().split(/\s+/).slice(0, 12);
  const n = T.length;
  const clean = (s) => s.replace(/[,.!?;:…]+$/, ''), low = (s) => clean(s).toLowerCase();
  const col = (j) => PEN.hue[j % PEN.hue.length];
  const DET = ['the', 'a', 'an'];
  const SEM = lang === 'ko' ? {
    '그것은': { '고양이가': 4, '매트': 1.6, '따뜻했기': 0.8 },
    '따뜻했기': { '그것은': 2.4, '매트': 2.2, '고양이가': 0.9 },
    '앉았다': { '고양이가': 2.8, '위에': 1.6, '매트': 1.3 },
    '고양이가': { '앉았다': 2.2, '그것은': 1.8 },
    '매트': { '위에': 2.4, '앉았다': 1.3, '따뜻했기': 1 },
    '위에': { '매트': 2.8, '앉았다': 1.4 },
    '때문이다': { '따뜻했기': 2.6, '앉았다': 1.6, '그것은': 0.8 },
  } : {
    it: { cat: 4, mat: 1.6, warm: 0.8 },
    warm: { it: 2.4, mat: 2, cat: 1, was: 0.8 },
    sat: { cat: 2.8, mat: 1.4, on: 1.2 },
    cat: { sat: 2.2, it: 1.8 },
    mat: { on: 2.4, sat: 1.3, warm: 1 },
    on: { mat: 2.8, sat: 1.4 },
    because: { warm: 2.6, sat: 1.6, was: 0.8 },
    was: { it: 2.4, warm: 2 },
  };
  const overlap = (a, b) => { const A = new Set(a), B = new Set(b); let c = 0; A.forEach((x) => B.has(x) && c++); return (2 * c) / Math.max(A.size, B.size, 1); };
  const HEADS = [
    { label: tr(lang, '의미', 'Meaning'), desc: tr(lang, '뜻으로 이어진 단어를 봅니다', 'Looks for words linked in meaning'), temp: 1,
      s: (i, j) => {
        if (i === j) return 1;
        const a = low(T[i]), b = low(T[j]);
        if (SEM[a]) return SEM[a][b] || 0;
        if (DET.includes(a)) return j === i + 1 ? 2.6 : 0;
        return overlap(a, b);
      } },
    { label: tr(lang, '이전 단어', 'Previous'), desc: tr(lang, '바로 앞 단어를 봅니다', 'Looks at the word just before'), temp: 1,
      s: (i, j) => (i === 0 ? (j === 0 ? 3 : 0) : j === i - 1 ? 4 : j === i ? 1.2 : 0) },
    { label: tr(lang, '거리', 'Position'), desc: tr(lang, '가까운 단어일수록 더 봅니다', 'Looks more at nearby words'), temp: 1,
      s: (i, j) => -0.9 * Math.abs(i - j) },
  ];
  // softmax over every key (bidirectional), then whole percentages that add to exactly 100
  const softmax = (h, i) => {
    const s = T.map((_, j) => HEADS[h].s(i, j) / HEADS[h].temp), m = Math.max(...s);
    const e = s.map((v) => Math.exp(v - m)), z = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / z);
  };
  const percents = (w) => {
    const raw = w.map((v) => v * 100), out = raw.map(Math.floor);
    const left = 100 - out.reduce((a, b) => a + b, 0);
    raw.map((v, j) => [v - out[j], j]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, j]) => out[j]++);
    return out;
  };

  st.innerHTML = `
    <div class="att-seg" role="group" aria-label="${tr(lang, '어텐션 헤드', 'Attention head')}"><span class="att-thumb" aria-hidden="true"></span></div>
    <p class="att-desc"></p>
    <div class="att-sent" role="group" aria-label="${tr(lang, '문장 — 단어를 고르면 그 단어가 어디를 보는지 보여줍니다', 'Sentence — pick a word to see where it looks')}"></div>
    <div class="att-bar" aria-hidden="true"></div>
    <p class="att-read" aria-live="polite"><span class="att-rq"></span><span class="att-ar">→</span><span class="att-rk"></span><span class="att-rp"></span><span class="att-sum">${tr(lang, '합계 100%', 'total 100%')}</span></p>`;
  const seg = st.querySelector('.att-seg'), thumb = st.querySelector('.att-thumb'), desc = st.querySelector('.att-desc');
  const sent = st.querySelector('.att-sent'), bar = st.querySelector('.att-bar');
  const rq = st.querySelector('.att-rq'), rk = st.querySelector('.att-rk'), rp = st.querySelector('.att-rp');

  const btns = HEADS.map((h, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = h.label;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => { lastUser = Date.now(); if (k !== head) go(q, k); });
    seg.appendChild(b);
    return b;
  });

  const svg = svgEl('svg', { class: 'att-svg', 'aria-hidden': 'true' }, sent);
  const paths = T.map((_, j) => svgEl('path', { fill: 'none', stroke: col(j), 'stroke-linecap': 'round', pathLength: 1, opacity: 0 }, svg));
  const halo = svgEl('circle', { r: 9, opacity: 0 }, svg), dot = svgEl('circle', { r: 3.6, opacity: 0 }, svg), dot2 = svgEl('circle', { r: 2.6, opacity: 0 }, svg);

  const toks = T.map((t, j) => {
    const el = document.createElement('span');
    el.className = 'att-tok';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.style.setProperty('--c', col(j));
    el.style.setProperty('--i', j);
    el.innerHTML = '<span class="att-w"></span><span class="att-p">0%</span>';
    el.firstChild.textContent = t;
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pick(j); });
    el.addEventListener('pointerdown', () => pick(j));
    el.addEventListener('focus', () => pick(j));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); toks[cl(j + (e.key === 'ArrowRight' ? 1 : -1), 0, n - 1)].focus(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(j); }
    });
    sent.appendChild(el);
    return el;
  });
  const pills = toks.map((e) => e.firstChild), pEls = toks.map((e) => e.lastChild);
  const segs = T.map((_, j) => { const i = document.createElement('i'); i.style.setProperty('--c', col(j)); bar.appendChild(i); return i; });

  // animated state; everything tweens from wherever it is drawn right now
  let q = Math.max(0, T.findIndex((t) => ['it', '그것은', 'they', 'he', 'she', '그는', '그녀는'].includes(low(t))));
  let head = 0, r = 0, rF = 0, kNow = 1, t0 = 0, dur = 0;
  const w = new Array(n).fill(0), aw = w.slice(), ps = w.slice();
  let wF = w.slice(), awF = w.slice(), pF = w.slice(), wT = w.slice(), awT = w.slice(), pT = w.slice();
  const G = T.map(() => null), GF = T.map(() => null);   // ribbon geometry: drawn now / at last retarget
  let D = null, DF = null;                                // the two query dots [topX, topY, botX, botY]
  let P = [], Hm = 50, sc = 1, sizeKey = '', raf = 0, visible = false, shown = false, ready = false, over = false, lastUser = 0, timer = 0;

  // wrap lines evenly (like text-wrap: balance) so ribbons have a calm shape
  function balance() {
    sent.style.maxWidth = '';
    const rows = () => new Set(toks.map((t) => t.offsetTop)).size, n0 = rows();
    if (n0 < 2) return;
    let lo = sent.offsetWidth * 0.35, hi = sent.offsetWidth;
    for (let k = 0; k < 10; k++) { const mid = (lo + hi) / 2; sent.style.maxWidth = mid + 'px'; rows() > n0 ? (lo = mid) : (hi = mid); }
    sent.style.maxWidth = Math.ceil(hi) + 1 + 'px';
  }
  function placeThumb() {
    const b = btns[head];
    thumb.style.width = b.offsetWidth + 'px';
    thumb.style.transform = `translateX(${b.offsetLeft}px)`;
  }
  function layout() {
    // re-balance when the column width OR the word widths change (late web-font swap, e.g. Pretendard)
    const key = st.clientWidth + ':' + toks.map((t) => t.offsetWidth).join(',');
    if (key !== sizeKey) { sizeKey = key; balance(); }
    // offsets ignore the intro transform, so ribbons land where tokens will rest
    const tops = [...new Set(toks.map((t) => t.offsetTop))].sort((a, b) => a - b);
    P = toks.map((t, j) => ({
      x: t.offsetLeft + pills[j].offsetLeft + pills[j].offsetWidth / 2,
      top: t.offsetTop + pills[j].offsetTop - 3,
      bot: t.offsetTop + t.offsetHeight + 7,
      row: tops.indexOf(t.offsetTop),
    }));
    const cs = getComputedStyle(sent);
    Hm = ((parseFloat(cs.rowGap) || 46) - 10) / 0.75;
    sc = (parseFloat(cs.fontSize) || 30) / 30;
    placeThumb();
    draw();
  }
  // same line: an arch above. other lines: an S-ribbon through the gap between them
  function shape(i, j) {
    const Q = P[i], K = P[j], dx = K.x - Q.x, sx = Q.x + cl(dx * 0.04, -6, 6);
    if (K.row === Q.row) { const h = cl(10 + Math.abs(dx) * 0.3, 16, Hm); return [sx, Q.top, sx, Q.top - h, K.x, K.top - h, K.x, K.top]; }
    if (K.row < Q.row) { const m = (Q.top - K.bot) * 0.6; return [sx, Q.top, sx, Q.top - m, K.x, K.bot + m, K.x, K.bot]; }
    const m = (K.top - Q.bot) * 0.6;
    return [sx, Q.bot, sx, Q.bot + m, K.x, K.top - m, K.x, K.top];
  }
  const point = (x, y) => [x, y, x, y, x, y, x, y];
  const blend = (from, to, k) => (from && k < 1 ? to.map((v, i) => mix(from[i], v, k)) : to);
  function draw() {
    if (!P.length) return;
    const mw = Math.max(...w, 1e-6), ma = Math.max(...aw, 1e-6), f = (v) => v.toFixed(1), on = cl(r * 3, 0, 1);
    let below = 0;
    for (let j = 0; j < n; j++) {
      const a = w[j] / mw;
      toks[j].style.setProperty('--a', a.toFixed(3));
      pEls[j].textContent = Math.round(ps[j]) + '%';
      segs[j].style.flexGrow = w[j].toFixed(4);
      segs[j].style.opacity = (0.28 + 0.72 * a).toFixed(3);
      if (P[j].row > P[q].row) below = Math.max(below, aw[j] / ma);
      const p = paths[j];
      // the new query's old ribbon retracts into it; new ribbons grow out of the query
      const to = j === q ? point(P[q].x, P[q].top) : shape(q, j);
      G[j] = blend(GF[j] || point(to[0], to[1]), to, kNow);
      if (aw[j] < 0.003 || r < 0.002) { p.setAttribute('opacity', 0); continue; }
      const g = G[j].map(f);
      p.setAttribute('d', `M${g[0]} ${g[1]}C${g[2]} ${g[3]} ${g[4]} ${g[5]} ${g[6]} ${g[7]}`);
      p.setAttribute('stroke-width', ((0.8 + 7 * aw[j]) * sc).toFixed(2));
      p.setAttribute('stroke-dasharray', `${r.toFixed(4)} 2`);
      p.setAttribute('opacity', ((0.14 + 0.86 * Math.pow(aw[j] / ma, 0.75)) * on).toFixed(3));
    }
    D = blend(DF, [P[q].x, P[q].top, P[q].x, P[q].bot], kNow);
    halo.setAttribute('cx', f(D[0])); halo.setAttribute('cy', f(D[1])); halo.setAttribute('opacity', (on * 0.22).toFixed(2));
    dot.setAttribute('cx', f(D[0])); dot.setAttribute('cy', f(D[1])); dot.setAttribute('opacity', on.toFixed(2));
    dot2.setAttribute('cx', f(D[2])); dot2.setAttribute('cy', f(D[3])); dot2.setAttribute('opacity', (on * cl(below * 4, 0, 1)).toFixed(2));
  }
  function frame(now) {
    raf = 0;
    const p = dur ? Math.min(1, (now - t0) / dur) : 1, k = ease(p);
    kNow = k;
    for (let j = 0; j < n; j++) { w[j] = mix(wF[j], wT[j], k); aw[j] = mix(awF[j], awT[j], k); ps[j] = mix(pF[j], pT[j], k); }
    r = mix(rF, 1, k);
    draw();
    if (p < 1 && visible) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  function go(nq, nh, d = 720) {
    for (let j = 0; j < n; j++) GF[j] = G[j] && aw[j] > 0.003 ? G[j].slice() : null;  // faint ribbons just re-form
    DF = D && r > 0 ? D.slice() : null;
    q = nq; head = nh;
    wF = w.slice(); awF = aw.slice(); pF = ps.slice(); rF = r;
    const sm = softmax(nh, nq);
    wT = sm; awT = sm.map((v, j) => (j === nq ? 0 : v)); pT = percents(sm);
    t0 = performance.now(); dur = reduced ? 0 : d; kNow = 0;
    let top = 0;
    sm.forEach((v, j) => { if (v > sm[top]) top = j; });
    rq.textContent = clean(T[nq]);
    rk.textContent = top === nq ? tr(lang, '자기 자신', 'itself') : clean(T[top]);
    rk.style.setProperty('--c', col(top));
    rp.textContent = pT[top] + '%';
    desc.textContent = HEADS[nh].desc;
    btns.forEach((b, k) => b.setAttribute('aria-pressed', String(k === nh)));
    placeThumb();
    toks.forEach((t, j) => {
      t.classList.toggle('q', j === nq);
      t.setAttribute('aria-pressed', String(j === nq));
      t.setAttribute('aria-label', `${clean(T[j])} ${pT[j]}%`);
    });
    [dot, halo, dot2].forEach((c) => c.setAttribute('fill', col(nq)));
    kick();
  }
  const pick = (j) => { lastUser = Date.now(); if (shown && j !== q) go(j, head); };

  // auto-step only when idle, visible, intro done, not hovered and not keyboard-focused
  sent.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') over = true; });
  sent.addEventListener('pointerleave', () => { if (over) lastUser = Date.now(); over = false; });
  function schedule(d) { clearTimeout(timer); if (visible) timer = setTimeout(tick, d); }
  function tick() {
    if (!visible) return;
    const a = document.activeElement, kb = a && st.contains(a) && a.matches(':focus-visible');
    if (ready && !over && !kb && Date.now() - lastUser >= 6000) go((q + 1) % n, head);
    schedule(2200);
  }

  desc.textContent = HEADS[0].desc;
  btns[0].setAttribute('aria-pressed', 'true');
  const ro = new ResizeObserver(() => layout());
  ro.observe(st);
  toks.forEach((t) => ro.observe(t));
  btns.forEach((b) => ro.observe(b));
  onVisible(st, (v) => {
    visible = v;
    if (!v) { clearTimeout(timer); if (raf) cancelAnimationFrame(raf); raf = 0; return; }
    if (shown) { kick(); schedule(2200); return; }
    shown = true;
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
      sizeKey = ''; layout();
      requestAnimationFrame(() => st.classList.add('att-in'));
      setTimeout(() => { ready = true; go(q, head, 1300); schedule(3600); }, reduced ? 0 : 420 + n * 45);
    });
  });
}

function pen(fig, lang) {
  const v = fig.dataset.variant || 'chess';
  if (v === 'tokens') return tokenizer(fig, lang);
  const size = { chess: [720, 400], plot: [720, 420], talk: [720, 300], three: [720, 348], company: [720, 370], positions: [720, 280], network: [720, 436], timeline: [720, 720] }[v] || [720, 400];
  const p = penCanvas(fig, size[0], size[1], tr(lang, '펜으로 그린 그림', 'A pen drawing'));
  ({ chess: penChess, plot: penPlot, talk: penTalk, three: penThree, company: penCompany, positions: penPositions, network: penNetwork, timeline: penTimeline })[v]?.(p, lang);
}

export const illustrations = { field, dots, unbundle, diagram, codex, tokens, line, topology, leverage, deploy, pen, attention };
