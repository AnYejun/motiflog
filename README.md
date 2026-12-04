# Motiflog

**링크 하나로, 만지며 읽는 블로그.** One link. A blog you can touch.

Motiflog는 움직이는 삽화(interactive illustration)를 넣을 수 있는 무료 블로그 키트예요. 설치 없이 GitHub에서 5분이면 한국어·영어 블로그가 생겨요.
Motiflog is a free, dependency-free blog kit with illustrations you can drag, type into and play with. Korean + English, deployed free on GitHub Pages.

📖 **안내서 / Guide:** https://anyejun.github.io/motiflog/ko/guide/ · [English](https://anyejun.github.io/motiflog/en/guide/)
✨ **Made with Motiflog:** [codexofanyed](https://anyejun.github.io/codexofanyed)

> **Motif + log.** [Motif](https://motif-landing.fly.dev)가 만든 블로그 키트예요. A blog kit from the makers of Motif.

---

## 5분 시작 / Five-minute start

| | 한국어 | English |
|---|---|---|
| 1 | [**Use this template**](https://github.com/AnYejun/motiflog/generate) → 이름 정하고 **Public**으로 생성 | [**Use this template**](https://github.com/AnYejun/motiflog/generate) → name it, keep it **Public** |
| 2 | **Settings → Pages → Source: GitHub Actions** | **Settings → Pages → Source: GitHub Actions** |
| 3 | **Actions → Deploy to GitHub Pages → Run workflow** | **Actions → Deploy to GitHub Pages → Run workflow** |
| 4 | `https://<아이디>.github.io/<저장소>/` 완성 🎉 | Open `https://<user>.github.io/<repo>/` 🎉 |

블로그 이름과 글쓴이는 저장소 이름과 GitHub 아이디로 **자동 설정**돼요. 저장소 이름을 `<아이디>.github.io`로 하면 주소가 `https://<아이디>.github.io/`가 됩니다.
Name and author fill in **automatically** from your repository and username. Name the repo `<user>.github.io` for a root address.

---

## 글 쓰기 / Writing

```
content/posts/my-post/
  meta.json   날짜·종류·제목 / date, kind, titles
  ko.html     한국어 본문 / Korean body
  en.html     영어 본문 / English body
```

```json
{
  "date": "2026-12-10",
  "kind": "note",
  "thumb": "curve",
  "ko": { "title": "첫 글", "lede": "한 줄 요약", "tag": "Hello" },
  "en": { "title": "First post", "lede": "One-line summary", "tag": "Hello" }
}
```

- `kind`: `letter` · `note` · `tech` · `essay`
- `thumb`: `mark` · `prompt` (uses `thumbText`) · `curve` · `graph`
- `draft: true` → 빌드에서 제외 / left out of the build
- 한 언어 파일만 있으면 그 언어에서만 보여요. / A post shows only in languages it has a file for.

본문 HTML에서 / In the body: `<h2>`, `<p>`, `<ul>`, `<ol>`, `<blockquote>`, `<table>`, `<pre><code>`, `<kbd>`, `<p class="math">`, `<p class="note">`, `<p class="sign">`, `<div class="callout">`.

## 삽화 / Illustrations

```html
<figure class="illus" data-illus="tokens">
  <figcaption>블록 위에 커서를 올려보세요.</figcaption>
</figure>
```

| name | |
|---|---|
| `codex` | 끌어서 넘기는 책 · a book you flip |
| `tokens` | 문장 → 블록 + 어텐션 곡선 · tokens with attention arcs |
| `line` | 베지어 곡선 + 드 카스텔조 · Bézier with de Casteljau |
| `topology` | 1:1 · 1:N · N:1 · N:1+AI 그래프 |
| `leverage` | V = C × L × Q 슬라이더 |
| `deploy` | 템플릿 → Pages → 빌드 → 공개 |

### 나만의 삽화 / Your own

`static/assets/illus.js`:

```js
function pulse(fig, lang) {
  const st = stage(fig, lang === 'ko' ? '눌러보세요' : 'tap me');   // rounded card + badge
  const svg = svgEl('svg', { viewBox: '0 0 640 300' }, st);
  const s = new Spring(40, 180, 12);                                  // soft spring
  const c = svgEl('circle', { cx: 320, cy: 150, r: 40, fill: 'var(--accent)' }, svg);
  svg.addEventListener('click', () => { s.t = 30 + Math.random() * 90; });
  (function loop() { c.setAttribute('r', s.step()); requestAnimationFrame(loop); })();
}

export const illustrations = { field, codex, tokens, line, topology, leverage, deploy, pulse };
```

Helpers: `stage(fig, badge)`, `svgEl(tag, attrs, parent)`, `onVisible(el, cb)`, `Spring(value, stiffness, damping)`.
색은 `var(--fg)`, `var(--accent)` 같은 CSS 변수를 쓰면 테마와 모노크롬 설정을 따라가요. Use CSS variables so it follows the theme.

## 설정 / `site.config.json`

| key | |
|---|---|
| `name`, `author` | `{repo}`, `{owner}` → 자동 / auto from GitHub |
| `accent` | `"mono"` 흑백 (기본) · `"color"` 주황 포인트 |
| `nav` | 상단 메뉴 = `content/pages/` 폴더 이름들 / top menu = page folder names |
| `cta` | 상단 버튼 링크 (기본 `/blog/#latest`) / header button link |
| `langs` | 언어별 모든 문구. 키를 지우거나 추가해서 언어 변경 / all UI copy per language |
| `kitRepo`, `kitSite` | Motiflog 홈페이지 전용. 지워도 돼요. / Only for Motiflog's own homepage — safe to delete |

## 로컬 / Local

```bash
npm run dev          # → http://localhost:4321  (Node 18+, no install)
BASE=/repo node build.mjs   # sub-path build
```

`dist/`는 정적 파일이라 Netlify, Vercel, Cloudflare Pages 등 어디든 올릴 수 있어요. `dist/` is plain static files — host it anywhere.

## 업데이트 받기 / Getting updates

```bash
git remote add motiflog https://github.com/AnYejun/motiflog.git
git pull motiflog main --allow-unrelated-histories   # first time
```

MIT © anyed — Powered by Motiflog 문구는 남겨주시면 기뻐요. Keeping "Powered by Motiflog" is appreciated, not remotiflogd.
