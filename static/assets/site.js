import { illustrations } from './illus.js';

const root = document.documentElement;
const lang = root.lang || 'ko';

// theme
document.querySelector('.theme-toggle')?.addEventListener('click', () => {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  root.dataset.theme = next;
  localStorage.setItem('theme', next);
  document.dispatchEvent(new CustomEvent('themechange'));
});

// language menu: remember choice, close on outside click
document.querySelectorAll('.lang-menu a').forEach((a) =>
  a.addEventListener('click', () => localStorage.setItem('lang', a.dataset.lang))
);
document.addEventListener('click', (e) => {
  document.querySelectorAll('details.lang[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; });
});

// mount every interactive illustration on the page
document.querySelectorAll('[data-illus]').forEach((el) => {
  const fn = illustrations[el.dataset.illus];
  if (!fn) return console.warn('unknown illustration', el.dataset.illus);
  try { fn(el, lang); } catch (err) { console.error(err); }
});

// ---------------------------------------------------------------- motion
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;

// hero headline → words that rise one by one
const h1 = document.querySelector('.hero h1');
if (h1) {
  const words = h1.textContent.trim().split(/\s+/);
  h1.setAttribute('aria-label', h1.textContent.trim());
  h1.innerHTML = words.map((w, i) => `<span class="w" aria-hidden="true" style="--i:${i}">${w}</span>`).join(' ');
}

// hero mark tilts toward the cursor
const hero = document.querySelector('.hero');
const mark = document.querySelector('.hero-mark .mark');
if (hero && mark && fine && !reduced) {
  hero.addEventListener('pointermove', (e) => {
    const r = mark.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
    mark.style.setProperty('--ty', (dx * 38).toFixed(2) + 'deg');
    mark.style.setProperty('--tx', (-dy * 38).toFixed(2) + 'deg');
  });
  hero.addEventListener('pointerleave', () => { mark.style.setProperty('--tx', '0deg'); mark.style.setProperty('--ty', '0deg'); });
}

// scroll reveal: content drifts in from a soft blur
if (!reduced && 'IntersectionObserver' in window) {
  const targets = [
    ...document.querySelectorAll('.page-head > *, .post-head > *, .eyebrow, .prose > *, .more .card'),
    ...document.querySelectorAll('.grid'),
  ];
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  let i = 0;
  document.querySelectorAll('.post-head > *, .page-head > *').forEach((el) => el.style.setProperty('--i', i++));
  document.querySelectorAll('.grid').forEach((g) => [...g.children].forEach((c, k) => {
    c.classList.add('rv'); c.style.setProperty('--i', k % 3); io.observe(c);
  }));
  targets.filter((t) => !t.classList.contains('grid')).forEach((el) => { el.classList.add('rv'); io.observe(el); });
  // anything marked data-rv (optionally data-rv="2" for a stagger step)
  document.querySelectorAll('[data-rv]').forEach((el) => {
    el.classList.add('rv'); if (el.dataset.rv) el.style.setProperty('--i', el.dataset.rv); io.observe(el);
  });
}

// cards: tilt + sheen under the cursor
if (fine && !reduced) document.querySelectorAll('.card').forEach((card) => {
  const th = card.querySelector('.thumb');
  card.addEventListener('pointermove', (e) => {
    const r = th.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    th.style.setProperty('--ry', ((x - 0.5) * 10).toFixed(2) + 'deg');
    th.style.setProperty('--rx', ((0.5 - y) * 8).toFixed(2) + 'deg');
    th.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    th.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  });
  card.addEventListener('pointerleave', () => { th.style.setProperty('--rx', '0deg'); th.style.setProperty('--ry', '0deg'); });
});

// header hairline after scrolling
const header = document.querySelector('.site-header');
const onScroll = () => header?.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// GitHub button: live star count (cached for the session)
document.querySelectorAll('.gh-btn[data-repo]').forEach(async (a) => {
  const repo = a.dataset.repo, key = 'stars:' + repo, out = a.querySelector('.gh-stars');
  const show = (n) => { if (n > 0) { out.textContent = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n); a.classList.add('has-stars'); } };
  const cached = sessionStorage.getItem(key);
  if (cached !== null) return show(+cached);
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}`);
    if (!r.ok) return;
    const n = (await r.json()).stargazers_count || 0;
    sessionStorage.setItem(key, n); show(n);
  } catch {}
});
