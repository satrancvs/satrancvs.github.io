// Slaytları canvas'a çizer (1080 px genişlik; yükseklik formata göre). Önizleme ve indirilen PNG aynı çizimdir;
// ileride hikâye (1080×1920) ve reel kareleri de buradan çizilecek.
import imageMeta from '../data/image-meta.json';
import type { Slide } from './slides';

export const W = 1080;
const M = 96;
const C = { bg: '#0E0C0A', fg: '#F1E9DC', mute: '#A89A88', line: '#2E2620', accent: '#C8893E', light: '#f0d9b5', dark: '#b58863' };
const META = imageMeta as Record<string, { w: number; h: number; kind: 'h' | 'v' | 's'; color?: boolean }>;
export const kindOf = (src: string) => META[src]?.kind;

type Ctx = CanvasRenderingContext2D;
type Font = { family: 'Fraunces' | 'Newsreader' | 'JetBrains Mono'; weight: number; size: number; track?: number; lh?: number };
const css = (f: Font, italic = false) => `${italic ? 'italic ' : ''}${f.weight} ${f.size}px ${f.family === 'Newsreader' ? "Eval, EvalPM, Figurine, " : ''}"${f.family}", serif`;
const setFont = (c: Ctx, f: Font, italic = false) => { c.font = css(f, italic); (c as Ctx & { letterSpacing: string }).letterSpacing = `${(f.track ?? 0) * f.size}px`; };

let fonts: Promise<unknown> | undefined;
export const loadFonts = () => (fonts ??= Promise.all(['300 80px Fraunces', 'italic 300 80px Fraunces', '320 40px Newsreader', 'italic 320 40px Newsreader', '400 22px "JetBrains Mono"', '600 22px "JetBrains Mono"', '40px Eval', '40px EvalPM', '40px Figurine'].map((f) => document.fonts.load(f, 'AağşıİÇ♘±+'))));

// ---- Metin: `*vurgu*` turuncu italik, "\n" satır sonu ----
type Seg = { t: string; em: boolean };
type Word = Seg[];
type Line = { words: Word[]; w: number };
const words = (text: string): Word[][] => {
  let em = false;
  // Sıra sayısı sonraki sözcükten ayrılmaz: “20. yüzyıl”.
  return text.replace(/(\d\.) (?=\p{Ll})/gu, '$1\u00a0').split('\n').map((para) => {
    const out: Word[] = [[]];
    for (const part of para.split(/(\*)/)) {
      if (part === '*') { em = !em; continue; }
      part.split(/([ \t]+)/).forEach((t) => { if (/^[ \t]+$/.test(t)) out.push([]); else if (t) out[out.length - 1].push({ t, em }); });
    }
    return out.filter((w) => w.length);
  });
};
const wordW = (c: Ctx, f: Font, w: Word) => w.reduce((n, s) => { setFont(c, f, s.em); return n + c.measureText(s.t).width; }, 0);
function wrap(c: Ctx, text: string, f: Font, max: number): Line[] {
  setFont(c, f); const sp = c.measureText(' ').width; const out: Line[] = [];
  for (const para of words(text)) {
    let line: Line = { words: [], w: 0 };
    for (const w of para) {
      const ww = wordW(c, f, w);
      if (line.words.length && line.w + sp + ww > max) { out.push(line); line = { words: [], w: 0 }; }
      line.w += (line.words.length ? sp : 0) + ww; line.words.push(w);
    }
    out.push(line);
  }
  return out;
}
/** Satırları dengeler: satır sayısını artırmadan en dar genişliği bulur (son satırda tek sözcük kalmasın). */
function balanced(c: Ctx, text: string, f: Font, max: number): Line[] {
  const n = wrap(c, text, f, max).length; let lo = max * 0.6; let hi = max;
  if (n < 2) return wrap(c, text, f, max);
  for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (wrap(c, text, f, mid).length <= n) hi = mid; else lo = mid; }
  return wrap(c, text, f, hi);
}
type Block = { lines: Line[]; f: Font; h: number };
/** Metni verilen kutuya sığan en büyük puntoyla dizer. */
function fit(c: Ctx, text: string, f: Font, maxW: number, maxH: number, min: number): Block {
  let size = f.size;
  for (;;) {
    const g = { ...f, size }; const lines = balanced(c, text, g, maxW); const h = lines.length * size * (f.lh ?? 1.1);
    if (size <= min || (h <= maxH && lines.every((l) => l.w <= maxW))) return { lines, f: g, h };
    size = Math.max(min, size - 2);
  }
}
function paint(c: Ctx, b: Block, x: number, y: number, color = C.fg) {
  const lh = b.f.size * (b.f.lh ?? 1.1); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  setFont(c, b.f); const sp = c.measureText(' ').width;
  b.lines.forEach((l, i) => {
    let px = x; const by = y + lh * i + lh / 2 + b.f.size * 0.32;
    for (const w of l.words) { for (const s of w) { setFont(c, b.f, s.em); c.fillStyle = s.em ? C.accent : color; c.fillText(s.t, px, by); px += c.measureText(s.t).width; } px += sp; }
  });
}
const MONO: Font = { family: 'JetBrains Mono', weight: 400, size: 22, track: 0.2 };
const mono = (c: Ctx, t: string, x: number, y: number, color: string, right = false, f = MONO) => {
  setFont(c, f); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = color;
  const w = c.measureText(t).width - (f.track ?? 0) * f.size; c.fillText(t, right ? x - w : x, y); return w;
};
const DISP = (size: number): Font => ({ family: 'Fraunces', weight: 300, size, track: -0.015, lh: 1.06 });
const PROSE = (size: number): Font => ({ family: 'Newsreader', weight: 320, size, lh: 1.42 });

// ---- Görseller ----
const cache = new Map<string, Promise<HTMLCanvasElement | HTMLImageElement | null>>();
const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
/** Sitedeki kural: fotoğraflar siyah-beyaz; `color` işaretliler, kitap kapakları ve yüklenen dosyalar renkli. */
function photo(src: string) {
  if (!cache.has(src)) cache.set(src, (async () => {
    const own = src.startsWith('data:'); const img = await load(own ? src : `/${src}`);
    if (!img || own || META[src]?.color || /adventurous-way|chess-for-zebras/.test(src)) return img;
    const k = document.createElement('canvas'); k.width = img.naturalWidth; k.height = img.naturalHeight;
    const c = k.getContext('2d')!; c.drawImage(img, 0, 0); const d = c.getImageData(0, 0, k.width, k.height);
    for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = 0.2126 * d.data[i] + 0.7152 * d.data[i + 1] + 0.0722 * d.data[i + 2];
    c.putImageData(d, 0, 0); return k;
  })());
  return cache.get(src)!;
}
const dims = (i: HTMLCanvasElement | HTMLImageElement) => (i instanceof HTMLImageElement ? [i.naturalWidth, i.naturalHeight] : [i.width, i.height]);
/** Görseli kutuyu dolduracak şekilde, odak noktasına (`fx`, `fy`) göre kırparak çizer. */
function cover(c: Ctx, img: HTMLCanvasElement | HTMLImageElement, s: Slide, x: number, y: number, w: number, h: number) {
  const [iw, ih] = dims(img); const k = Math.max(w / iw, h / ih) * s.zoom; const sw = w / k; const sh = h / k;
  c.imageSmoothingQuality = 'high'; c.drawImage(img, (iw - sw) * s.fx, (ih - sh) * s.fy, sw, sh, x, y, w, h);
}
const fade = (c: Ctx, y0: number, y1: number, a0: number, a1: number) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(14,12,10,${a0})`); g.addColorStop(1, `rgba(14,12,10,${a1})`); c.fillStyle = g; c.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };

// ---- Ortak parçalar ----
function logo(c: Ctx, x: number, y: number, s: number) {
  c.fillStyle = C.accent; c.fillRect(x, y, s / 2, s / 2); c.fillStyle = C.fg; c.fillRect(x + s / 2, y + s / 2, s / 2, s / 2);
  c.strokeStyle = C.fg; c.lineWidth = 1.5; c.strokeRect(x, y, s, s);
}
function motif(c: Ctx) {
  const q = 144;
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) if ((r + k) % 2 === 0) { c.fillStyle = r % 2 ? C.fg : C.accent; c.globalAlpha = 0.9; c.fillRect(W + M - (4 - k) * q, -M + r * q, q, q); }
  c.globalAlpha = 1;
}
function foot(c: Ctx, H: number, i: number, n: number, last: boolean) {
  const y = H - 128; c.fillStyle = C.line; c.fillRect(M, y - 32, W - 2 * M, 1.5);
  logo(c, M, y, 44); const w = mono(c, 'SATRANÇ', M + 64, y + 30, C.fg); mono(c, 'VS.', M + 64 + w + 20, y + 30, C.accent);
  mono(c, last || n < 2 ? '@SATRANCVS' : i === 0 ? 'KAYDIR →' : `${i + 1} / ${n}`, W - M, y + 30, last || n < 2 || i === 0 ? C.accent : C.mute, true);
}

async function board(c: Ctx, s: Slide, x: number, y: number, size: number) {
  const q = size / 8; const files = 'abcdefgh'; const cells: (string | null)[] = [];
  for (const ch of s.fen.split(' ')[0].replace(/\//g, '')) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) cells.push(null); else cells.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase()); }
  const pieces = new Map(await Promise.all([...new Set(cells.filter(Boolean) as string[])].map(async (p) => [p, await load(`/chesspublica/pieces/${p}.png`)] as const)));
  const at = (sq: string) => { const f = files.indexOf(sq[0]); const r = 8 - +sq[1]; return s.flip ? [7 - f, 7 - r] : [f, r]; };
  const last = [s.last.slice(0, 2), s.last.slice(2, 4)];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const [px, py] = [x + f * q, y + r * q]; const [bf, br] = s.flip ? [7 - f, 7 - r] : [f, r]; const lite = (r + f) % 2 === 0;
    c.fillStyle = lite ? C.light : C.dark; c.fillRect(px, py, q + 0.5, q + 0.5);
    if (s.last && last.includes(files[bf] + (8 - br))) { c.fillStyle = 'rgba(200,137,62,.45)'; c.fillRect(px, py, q, q); }
    c.font = `500 ${q * 0.17}px system-ui, sans-serif`; (c as Ctx & { letterSpacing: string }).letterSpacing = '0px'; c.fillStyle = lite ? C.dark : C.light; c.textBaseline = 'alphabetic';
    if (f === 0) { c.textAlign = 'left'; c.fillText(String(8 - br), px + q * 0.05, py + q * 0.2); }
    if (r === 7) { c.textAlign = 'right'; c.fillText(files[bf], px + q * 0.95, py + q * 0.94); }
    const p = cells[br * 8 + bf]; const img = p && pieces.get(p); if (img) c.drawImage(img, px, py, q, q);
  }
  for (const a of s.arrows.split(/[\s,]+/).filter((t) => /^([a-h][1-8]){2}$/.test(t))) {
    const [f1, r1] = at(a.slice(0, 2)); const [f2, r2] = at(a.slice(2)); const [ax, ay, bx, by] = [x + (f1 + 0.5) * q, y + (r1 + 0.5) * q, x + (f2 + 0.5) * q, y + (r2 + 0.5) * q];
    const an = Math.atan2(by - ay, bx - ax); const hd = q * 0.36; const ex = bx - Math.cos(an) * hd; const ey = by - Math.sin(an) * hd;
    c.save(); c.globalAlpha = 0.8; c.fillStyle = c.strokeStyle = '#7A4A12'; c.lineWidth = q * 0.13; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ex, ey); c.stroke();
    c.beginPath(); c.moveTo(bx, by); c.lineTo(ex - Math.sin(an) * hd * 0.6, ey + Math.cos(an) * hd * 0.6); c.lineTo(ex + Math.sin(an) * hd * 0.6, ey - Math.cos(an) * hd * 0.6); c.fill(); c.restore();
  }
}

/** Bir slaydı çizer. `i`/`n`: karuseldeki sırası. */
export async function drawSlide(cv: HTMLCanvasElement, s: Slide, i: number, n: number, H = 1350) {
  await loadFonts();
  const off = document.createElement('canvas'); off.width = W; off.height = H; const c = off.getContext('2d')!;
  c.fillStyle = C.bg; c.fillRect(0, 0, W, H);
  const img = (s.kind === 'kapak' || s.kind === 'fotograf') && s.photo ? await photo(s.photo) : null;
  const bottom = H - 128 - 32; const cw = W - 2 * M; const top = 118;
  let overPhoto = false;
  if (img) {
    const [iw, ih] = dims(img); const small = iw < 620;
    const credit = s.credit ? fit(c, s.credit, { family: 'JetBrains Mono', weight: 400, size: 20, lh: 1.45 }, cw, 60, 14) : null;
    const src = s.kind === 'kapak' && s.source; const extra = (src ? 66 : 0) + (credit ? credit.h + 18 : 0);
    // Metin alta yaslanır, fotoğraf kalan yeri doldurur; küçük dosyalar büyütülmez, çerçeveli durur.
    const text = fit(c, s.title, s.kind === 'kapak' ? DISP(104) : { ...DISP(62), track: 0, lh: 1.18 }, cw, H * 0.34, 34);
    const ty = bottom - 44 - extra - text.h;
    if (small) {
      const bh = Math.min(ty - 60 - 176, 760); const bw = Math.min(cw, bh * (iw / ih)); const x = s.kind === 'kapak' ? M : (W - bw) / 2;
      cover(c, img, s, x, 176, bw, bh); if (s.kind === 'kapak') { c.save(); c.beginPath(); c.rect(x + bw + 48, 0, W, H); c.clip(); motif(c); c.restore(); }
    } else {
      overPhoto = true; const wide = iw > ih; const ph = Math.min(ty + (wide ? 0 : 120), Math.max(wide ? 780 : 0, ty - 36));
      cover(c, img, s, 0, 0, W, ph); fade(c, 0, 230, 0.78, 0); fade(c, ph - (wide ? 190 : 340), ph + 1, 0, 1);
    }
    paint(c, text, M, ty);
    let y = bottom - extra;
    if (src) { mono(c, s.source, M, y, C.mute); y += 40; }
    if (credit) paint(c, credit, M, bottom - 22 - credit.h, '#8d8172');
  } else if (s.kind === 'kapak') {
    motif(c); const t = fit(c, s.title, DISP(136), cw, H * 0.52, 48); const y = 400 + (bottom - 400 - t.h - 80) / 2;
    paint(c, t, M, y); mono(c, s.source, M, y + t.h + 72, C.mute);
  } else if (s.kind === 'konum') {
    const t = fit(c, s.title, DISP(76), cw, 170, 36); const f: Font = { ...MONO, size: 22, track: 0.04, lh: 1.5 };
    const src = s.source ? fit(c, s.source, f, cw, 64, 14) : null; const size = Math.min(cw, bottom - 40 - (src ? src.h + 28 : 0) - (168 + t.h + 36));
    const y = 168 + t.h + 36; const x = (W - size) / 2; paint(c, t, M, 168); await board(c, s, x, y, size);
    if (src) paint(c, src, M, y + size + 28, C.mute);
  } else if (s.kind === 'alinti') {
    c.fillStyle = C.accent; setFont(c, { family: 'Fraunces', weight: 300, size: 300 }); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('“', M - 14, 400);
    const src = s.source ? fit(c, `— ${s.source}`, { family: 'JetBrains Mono', weight: 400, size: 22, track: 0.02, lh: 1.6 }, cw, 150, 16) : null;
    const room = bottom - 60 - 330 - (src ? src.h + 48 : 0); const t = fit(c, s.title, { ...PROSE(68), lh: 1.3 }, cw, room, 26); const y = 330 + Math.max(0, (room - t.h) / 2.6);
    paint(c, t, M, y); if (src) paint(c, src, M, y + t.h + 48, C.mute);
  } else {
    const t = fit(c, s.title, s.kind === 'kapanis' ? DISP(124) : { ...DISP(92), track: -0.005, lh: 1.14 }, cw, H * (s.body ? 0.36 : 0.6), 34);
    const b = s.body ? fit(c, s.body, PROSE(46), cw, H * 0.3, 26) : null; const bt = s.button; const src = s.kind === 'kapanis' && s.source;
    const total = t.h + (b ? 56 + b.h : 0) + (src ? 62 : 0) + (bt ? 150 : 0); let y = 170 + Math.max(0, (bottom - 170 - 40 - total) / 2);
    paint(c, t, M, y); y += t.h; if (b) { y += 56; paint(c, b, M, y, 'rgba(241,233,220,.95)'); y += b.h; }
    if (src) { y += 62; mono(c, s.source, M, y, C.mute); }
    if (bt) { const f: Font = { family: 'JetBrains Mono', weight: 600, size: 26, track: 0.08 }; setFont(c, f); const w = c.measureText(bt).width; y += 60; c.fillStyle = C.accent; c.fillRect(M, y, w + 86, 88); mono(c, bt, M + 44, y + 54, C.bg, false, f); }
  }
  mono(c, s.label, M, top, overPhoto ? C.fg : C.accent);
  foot(c, H, i, n, s.kind === 'kapanis');
  cv.width = W; cv.height = H; cv.getContext('2d')!.drawImage(off, 0, 0);
}

export async function slideBlob(s: Slide, i: number, n: number, H?: number): Promise<Blob> {
  const cv = document.createElement('canvas'); await drawSlide(cv, s, i, n, H);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('PNG üretilemedi'))), 'image/png'));
}
