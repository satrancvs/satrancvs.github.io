// Slaytları canvas'a çizer (1080 px genişlik, yükseklik formata göre; X'te yatay 1920×1080). Önizleme ve indirilen PNG aynı çizimdir;
// Hikâye ve reel kareleri de (1080×1920) buradan çizilir. Bir slayt üç katmandır: arka plan fotoğrafı, sabit çerçeve
// (etiket, alt bilgi, karartma) ve içerik; reel'de fotoğraf yavaşça yakınlaşır, içerik belirir, tahta oynar.
import imageMeta from '../data/image-meta.json';
import { BRAND, cornerText, figurine, FORMAT, sceneSec, type Format, type Part, type Shape, type Slide } from './slides';

const W = 1080;
const M = 96;
/** Biçime göre boy ve Instagram arayüzünün kapattığı yerler: üst 250 px (hesap adı), hikâyede alt 250 px, reel'de alt ~380 px (açıklama) ve sağ 184 px (düğmeler).
 *  `sticker`: hikâyede bağlantı çıkartması için boş bırakılan yükseklik. */
const SHAPES: Record<Shape, { W: number; H: number; top: number; foot: number; right: number; sticker: number }> = {
  post: { W, H: 1350, top: 118, foot: 1350 - 128, right: M, sticker: 0 },
  story: { W, H: 1920, top: 280, foot: 1920 - 294, right: M, sticker: 170 },
  reel: { W, H: 1920, top: 280, foot: 1920 - 424, right: 184, sticker: 0 },
  // X: 16:9; çoklu gönderide kenarlar kırpılabildiği için üstten ve alttan en az 60 px boş.
  wide: { W: 1920, H: 1080, top: 124, foot: 950, right: 110, sticker: 0 },
};
export const boxOf = (f: Format) => SHAPES[FORMAT[f].shape];
// Renkler sitedeki koyu/açık temayla aynıdır (`.sk`, `.sk-light`); her slaydın teması ayrıdır (`light`). `brand`: logodaki turuncu, iki temada da aynı.
const DARK = { bg: '#0E0C0A', rgb: '14,12,10', fg: '#F1E9DC', mute: '#A89A88', dim: '#8d8172', line: '#2E2620', accent: '#C8893E', brand: '#C8893E' };
const LIGHT: typeof DARK = { bg: '#F7F1E5', rgb: '247,241,229', fg: '#1D1812', mute: '#6A5D4E', dim: '#6A5D4E', line: '#DDD2BF', accent: '#94591A', brand: '#C8893E' };
type Theme = typeof DARK;
const themeOf = (s: Slide): Theme => (s.light ? LIGHT : DARK);
const SQ = { light: '#f0d9b5', dark: '#b58863' };
const META = imageMeta as Record<string, { w: number; h: number; kind: 'h' | 'v' | 's'; color?: boolean }>;
export const kindOf = (src: string) => META[src]?.kind;
/** Büyütülmeyen, çerçeveli çizilen küçük dosya (kapakta yanında kare deseni durur). */
export const isSmall = (src: string) => (META[src]?.w ?? 0) < 620;
/** Sitedeki kural: `color` işaretli fotoğraflar ve kitap kapakları renkli, ötekiler siyah-beyaz. */
export const inColor = (src: string) => !!META[src]?.color || /adventurous-way|chess-for-zebras/.test(src);

type Ctx = CanvasRenderingContext2D;
type Font = { family: 'Fraunces' | 'Newsreader' | 'JetBrains Mono'; weight: number; size: number; track?: number; lh?: number };
const css = (f: Font, italic = false) => `${italic ? 'italic ' : ''}${f.weight} ${f.size}px ${f.family === 'JetBrains Mono' ? '' : f.family === 'Newsreader' ? 'Eval, EvalPM, Figurine, ' : 'Figurine, '}"${f.family}", serif`;
const setFont = (c: Ctx, f: Font, italic = false) => { c.font = css(f, italic); (c as Ctx & { letterSpacing: string }).letterSpacing = `${(f.track ?? 0) * f.size}px`; };

let fonts: Promise<unknown> | undefined;
export const loadFonts = () => (fonts ??= Promise.all(['300 80px Fraunces', 'italic 300 80px Fraunces', '320 40px Newsreader', 'italic 320 40px Newsreader', '400 22px "JetBrains Mono"', '600 22px "JetBrains Mono"', '40px Eval', '40px EvalPM', '40px Figurine'].map((f) => document.fonts.load(f, 'AağşıİÇ♘±+'))));

// ---- Metin: `*vurgu*` turuncu italik, "\n" satır sonu ----
type Seg = { t: string; em: boolean; /** Taş simgesi: italiği yoktur, eğilmeden çizilir. */ up?: boolean };
type Word = Seg[];
type Line = { words: Word[]; w: number };
const words = (text: string): Word[][] => {
  let em = false;
  // Sıra sayısı sonraki sözcükten ayrılmaz: “20. yüzyıl”.
  return text.replace(/(\d\.) (?=\p{Ll})/gu, '$1\u00a0').split('\n').map((para) => {
    const out: Word[] = [[]];
    for (const part of para.split(/(\*)/)) {
      if (part === '*') { em = !em; continue; }
      part.split(/([ \t]+)/).forEach((t) => { if (/^[ \t]+$/.test(t)) out.push([]); else for (const u of t.split(/([♔-♟])/)) if (u) out[out.length - 1].push({ t: u, em, up: /[♔-♟]/.test(u) }); });
    }
    return out.filter((w) => w.length);
  });
};
const wordW = (c: Ctx, f: Font, w: Word) => w.reduce((n, s) => { setFont(c, f, s.em && !s.up); return n + c.measureText(s.t).width; }, 0);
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
  if (!text.trim()) return { lines: [], f, h: 0 };
  let size = f.size;
  for (;;) {
    const g = { ...f, size }; const lines = balanced(c, text, g, maxW); const h = lines.length * size * (f.lh ?? 1.1);
    if (size <= min || (h <= maxH && lines.every((l) => l.w <= maxW))) return { lines, f: g, h };
    size = Math.max(min, size - 2);
  }
}
function paint(C: Theme, c: Ctx, b: Block, x: number, y: number, color = C.fg) {
  const lh = b.f.size * (b.f.lh ?? 1.1); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  setFont(c, b.f); const sp = c.measureText(' ').width;
  b.lines.forEach((l, i) => {
    let px = x; const by = y + lh * i + lh / 2 + b.f.size * 0.32;
    for (const w of l.words) { for (const s of w) { setFont(c, b.f, s.em && !s.up); c.fillStyle = s.em ? C.accent : color; c.fillText(s.t, px, by); px += c.measureText(s.t).width; } px += sp; }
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
    if (!img || own || inColor(src)) return img;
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
const fade = (C: Theme, c: Ctx, y0: number, y1: number, a0: number, a1: number) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(${C.rgb},${a0})`); g.addColorStop(1, `rgba(${C.rgb},${a1})`); c.fillStyle = g; c.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); };

// ---- Öğelerin yerleri (önizlemede tıklanan öğenin ayarını açmak için) ----
/** Görseldeki bir öğenin kapladığı yer (tuval pikseli). `photo` ve `board`: gizlenemeyen, sağ panelde kendi bölümü olan öğeler. */
export type Spotted = Part | 'photo' | 'board';
export type Hit = { part: Spotted; x: number; y: number; w: number; h: number };
const mark = (o: Hit[], part: Spotted, x: number, y: number, w: number, h: number) => { if (w > 0 && h > 0) o.push({ part, x, y, w, h }); };
const markText = (o: Hit[], part: Spotted, b: Block, x: number, y: number) => mark(o, part, x, y, Math.max(0, ...b.lines.map((l) => l.w)), b.h);
/** Noktadaki öğe: üst üste binenlerde en küçüğü (fotoğrafın üstündeki etiket gibi). `pad`: ince öğeler de kolay tutulsun. */
export const hitAt = (hits: Hit[], x: number, y: number, pad = 14): Hit | undefined => hits.filter((h) => x >= h.x - pad && x <= h.x + h.w + pad && y >= h.y - pad && y <= h.y + h.h + pad).sort((a, b) => a.w * a.h - b.w * b.h)[0];

// ---- Ortak parçalar ----
/** Marka işareti iki temada da aynı renklerdedir (favicon.svg): sol üst turuncu, sağ alt krem, öteki kareler siyah. Yalnızca çerçeve zemine göre değişir (açık zeminde siyah: bulten-logo-light.png). */
function logo(C: Theme, c: Ctx, x: number, y: number, s: number) {
  c.fillStyle = DARK.bg; c.fillRect(x, y, s, s); c.fillStyle = C.brand; c.fillRect(x, y, s / 2, s / 2); c.fillStyle = DARK.fg; c.fillRect(x + s / 2, y + s / 2, s / 2, s / 2);
  c.strokeStyle = C === LIGHT ? DARK.bg : C.fg; c.lineWidth = C === LIGHT ? 3 : 1.5; c.strokeRect(x, y, s, s);
}
function motif(C: Theme, c: Ctx, o: Hit[], w = W) {
  mark(o, 'motif', w + M - 576, 0, 576 - M, 432 - M);
  const q = 144;
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) if ((r + k) % 2 === 0) { c.fillStyle = r % 2 ? C.fg : C.brand; c.globalAlpha = 0.9; c.fillRect(w + M - (4 - k) * q, -M + r * q, q, q); }
  c.globalAlpha = 1;
}
/** `l`/`r`: satırın sol ve sağ kenarı, `u`: büyütme (yatay biçim akışta küçük göründüğü için). */
function foot(C: Theme, c: Ctx, o: Hit[], s: Slide, f: Format, i: number, n: number, l = M, r = W - boxOf(f).right, u = 1) {
  const y = boxOf(f).foot; const off = s.off ?? {}; let x = l; const F = { ...MONO, size: MONO.size * u };
  if (!off.rule) { c.fillStyle = C.line; c.fillRect(l, y - 32 * u, r - l, 1.5 * u); mark(o, 'rule', l, y - 32 * u, r - l, 2); }
  if (!off.logo) { logo(C, c, l, y, 44 * u); mark(o, 'logo', l, y, 44 * u, 44 * u); x += 64 * u; }
  // Uzun yazılar küçülerek sığar: marka adı satırın en çok %60'ını alır, sağdaki yazı kalan yeri.
  const width = (t: string, m: Font) => { setFont(c, m); return Math.max(0, c.measureText(t).width - (m.track ?? 0) * m.size); };
  const sized = (w: number, max: number): Font => ({ ...F, size: F.size * Math.min(1, max / Math.max(1, w)) });
  if (!off.brand) {
    let em = false; const list = (s.brand ?? BRAND).split(/(\*)/).flatMap((p) => { if (p === '*') { em = !em; return []; } return p.split(/\s+/).filter(Boolean).map((t) => ({ t, em })); });
    const gap = 20 * u; const m = sized(list.reduce((a, w) => a + width(w.t, F) + gap, -gap), (r - l) * 0.6);
    const x0 = x; for (const w of list) x += mono(c, w.t, x, y + 30 * u, w.em ? C.accent : C.fg, false, m) + (gap * m.size) / F.size;
    mark(o, 'brand', x0, y + 6 * u, x - x0 - (gap * m.size) / F.size, 32 * u);
  }
  if (!off.corner) { const t = s.corner ?? cornerText(s, i, n, f); if (t) { const w = mono(c, t, r, y + 30 * u, s.corner === undefined && /^\d+ \/ \d+$/.test(t) ? C.mute : C.accent, true, sized(width(t, F), r - x - 30)); mark(o, 'corner', r - w, y + 6 * u, w, 32 * u); } }
}

// ---- Tahta ----
const FILES = 'abcdefgh';
type Img = HTMLImageElement | null;
let pieces: Promise<Map<string, Img>> | undefined;
const loadPieces = () => (pieces ??= Promise.all(['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'].map(async (p) => [p, await load(`/chesspublica/pieces/${p}.png`)] as const)).then((l) => new Map(l)));
const cellsOf = (fen: string) => {
  const out: (string | null)[] = [];
  for (const ch of fen.split(' ')[0].replace(/\//g, '')) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) out.push(null); else out.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase()); }
  return out;
};
const idx = (sq: string) => (8 - +sq[1]) * 8 + FILES.indexOf(sq[0]);
/** Hamle eden taşlar: [nereden, nereye]; rokta kale de. */
export function movers(fen: string, last: string): [number, number][] {
  const [a, b] = [idx(last.slice(0, 2)), idx(last.slice(2, 4))]; const out: [number, number][] = [[a, b]];
  if (cellsOf(fen)[a]?.[1] === 'K' && Math.abs(a - b) === 2) out.push(b > a ? [a + 3, a + 1] : [a - 4, a - 1]);
  return out;
}
type BoardView = { fen: string; flip: boolean; arrows: string; last: string; /** `false`: çizilmez. */ coords?: boolean; mark?: boolean };
/** `slide`: hamle canlandırması; `fen` hamleden önceki konumdur, `last` oynanan hamle, `t` 0–1. */
function board(c: Ctx, s: BoardView, set: Map<string, Img>, x: number, y: number, size: number, t?: number) {
  const q = size / 8; const cells = cellsOf(s.fen); const mv = t === undefined ? [] : movers(s.fen, s.last);
  const xy = (i: number) => { const [f, r] = [i % 8, Math.floor(i / 8)]; return s.flip ? [x + (7 - f) * q, y + (7 - r) * q] : [x + f * q, y + r * q]; };
  const last = s.last ? [idx(s.last.slice(0, 2)), idx(s.last.slice(2, 4))] : [];
  c.imageSmoothingQuality = 'high';
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const [px, py] = [x + f * q, y + r * q]; const [bf, br] = s.flip ? [7 - f, 7 - r] : [f, r]; const lite = (r + f) % 2 === 0;
    c.fillStyle = lite ? SQ.light : SQ.dark; c.fillRect(px, py, q + 0.5, q + 0.5);
    if (s.mark !== false && last.includes(br * 8 + bf)) { c.fillStyle = 'rgba(200,137,62,.45)'; c.fillRect(px, py, q, q); }
    if (s.coords === false) continue;
    c.font = `500 ${q * 0.17}px system-ui, sans-serif`; (c as Ctx & { letterSpacing: string }).letterSpacing = '0px'; c.fillStyle = lite ? SQ.dark : SQ.light; c.textBaseline = 'alphabetic';
    if (f === 0) { c.textAlign = 'left'; c.fillText(String(8 - br), px + q * 0.05, py + q * 0.2); }
    if (r === 7) { c.textAlign = 'right'; c.fillText(FILES[bf], px + q * 0.95, py + q * 0.94); }
  }
  cells.forEach((p, i) => { const img = p && set.get(p); if (img && !mv.some(([a]) => a === i)) { const [px, py] = xy(i); c.drawImage(img, px, py, q, q); } });
  for (const [a, b] of mv) { const img = cells[a] && set.get(cells[a]!); if (!img) continue; const [ax, ay] = xy(a); const [bx, by] = xy(b); c.drawImage(img, ax + (bx - ax) * t!, ay + (by - ay) * t!, q, q); }
  for (const a of s.arrows.split(/[\s,]+/).filter((k) => /^([a-h][1-8]){2}$/.test(k))) {
    const [ax, ay] = xy(idx(a.slice(0, 2))).map((v) => v + q / 2); const [bx, by] = xy(idx(a.slice(2))).map((v) => v + q / 2);
    const an = Math.atan2(by - ay, bx - ax); const hd = q * 0.36; const ex = bx - Math.cos(an) * hd; const ey = by - Math.sin(an) * hd;
    c.save(); c.globalAlpha = 0.8; c.fillStyle = c.strokeStyle = '#7A4A12'; c.lineWidth = q * 0.13; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ex, ey); c.stroke();
    c.beginPath(); c.moveTo(bx, by); c.lineTo(ex - Math.sin(an) * hd * 0.6, ey + Math.cos(an) * hd * 0.6); c.lineTo(ex + Math.sin(an) * hd * 0.6, ey - Math.cos(an) * hd * 0.6); c.fill(); c.restore();
  }
}

// ---- Slayt katmanları ----
type Layers = {
  /** Tam genişlik arka plan fotoğrafı (`grow`: reel'de yavaş yakınlaşma çarpanı). */
  back?: (c: Ctx, grow: number) => void;
  chrome: HTMLCanvasElement; content: HTMLCanvasElement; hits: Hit[];
  /** Oynayan tahta: sahnenin `t`. saniyesindeki başlık + tahta. */
  play?: (c: Ctx, t: number) => void;
};
const layer = (H: number, w = W) => { const k = document.createElement('canvas'); k.width = w; k.height = H; return k; };
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

type Spot = { x: number; y: number; size: number };
type Boards = Awaited<ReturnType<typeof loadPieces>>;
const headsOf = (s: Slide) => (s.kind === 'oyun' && s.line.length > 1 ? [s.title, ...s.line.slice(1).map((p) => `*${figurine(p.san ?? '')}*`)] : [s.title]);
/** Oynayan tahta: 0…sec soru ve geri sayım çizgisi; sonra her `moveSec`'te bir hamle (taş 0,4 sn'de kayar). `head(g, m)`: m. hamlenin yazısı. */
const playing = (C: Theme, s: Slide, view: BoardView, set: Boards, { x, y, size }: Spot, head: (g: Ctx, m: number) => void) => (g: Ctx, t: number) => {
  const off = s.off ?? {}; const after = t - s.sec; const m = after < 0 ? 0 : Math.min(s.line.length - 1, Math.floor(after / s.moveSec) + 1);
  if (!m || !off.moves) head(g, m);
  const run = m ? (after - (m - 1) * s.moveSec) / Math.min(0.4, s.moveSec * 0.6) : 1;
  const mv = m ? (s.line[m].last ?? ['', '']).join('') : s.last;
  if (m && run < 1) board(g, { ...view, arrows: '', fen: s.line[m - 1].fen, last: mv }, set, x, y, size, ease(run));
  else board(g, { ...view, arrows: m ? '' : s.arrows, fen: s.line[m].fen, last: mv }, set, x, y, size);
  if (!m && !off.timer) { g.fillStyle = C.accent; g.fillRect(x, y - 14, size * Math.min(1, Math.max(0, 1 - t / s.sec)), 6); }
};
const viewOf = (s: Slide): BoardView => ({ flip: s.flip, arrows: s.arrows, last: s.last, fen: s.fen, coords: !s.off?.coords, mark: !s.off?.last });
/** İçindekiler satırları (“Başlık | Yazar”); numaralar sitedeki listenin a1, b2, … kareleri. Punto, bütün satırlar sığana dek küçülür. */
function contents(C: Theme, c: Ctx, o: Hit[], s: Slide, x: number, y1: number, cw: number, room: number, start: number, least: number) {
  const off = s.off ?? {}; const rows = s.body.split('\n').map((r) => r.trim()).filter(Boolean).map((r) => { const [t, ...by] = r.split('|'); return { t: t.trim(), by: off.authors ? '' : by.join('|').trim() }; });
  const nw = off.nums ? 0 : 88; let size = start; let list: { b: Block; by: string }[] = []; let used = 0;
  const small = () => Math.max(least, size * 0.56);
  for (; ; size -= 1) {
    list = rows.map((r) => ({ b: fit(c, r.t, { family: 'Fraunces', weight: 400, size, track: -0.01, lh: 1.16 }, cw - nw, 1e6, size), by: r.by }));
    used = list.reduce((a, r) => a + r.b.h + (r.by ? small() * 1.5 : 0) + size * 0.62, 0); if (used <= room || size <= 16) break;
  }
  const gap = size * 0.62 + Math.min(size * 0.7, Math.max(0, room - used) / Math.max(1, rows.length)); let y = y1;
  const body = { w: 0 };
  list.forEach((r, k) => {
    if (!off.lines) { c.fillStyle = C.line; c.fillRect(x, y, cw, 1.5); }
    y += gap / 2; body.w = Math.max(body.w, ...r.b.lines.map((l) => l.w)); if (nw) mark(o, 'nums', x, y, nw - 30, size * 1.1); if (nw) mono(c, `${FILES[k % 8]}${k + 1}`, x, y + size * 0.88, C.accent, false, { ...MONO, size: Math.min(26, size * 0.62), track: 0.06 });
    paint(C, c, r.b, x + nw, y); y += r.b.h; if (r.by) { mark(o, 'authors', x + nw, y + small() * 0.2, mono(c, r.by, x + nw, y + small() * 1.05, C.mute, false, { ...MONO, size: small(), track: 0.02 }), small()); y += small() * 1.5; } y += gap / 2;
  });
  mark(o, 'body', x, y1, cw, y - y1);
}

/** Yatay düzen (X): solda yazı, sağda tam boy fotoğraf ya da tahta; yalnızca yazılı slaytlarda tam genişlik. */
async function wide(s: Slide, i: number, n: number, format: Format, C: Theme): Promise<Layers> {
  const off = s.off ?? {}; const { W: w, H, top, foot: fy } = boxOf(format); const L = 110; const U = 1.35;
  const chrome = layer(H, w); const content = layer(H, w); const k = chrome.getContext('2d')!; const c = content.getContext('2d')!; const o: Hit[] = []; const out: Layers = { chrome, content, hits: o };
  const lab = { ...MONO, size: 30 }; const small = (size: number, lh = 1.5): Font => ({ family: 'JetBrains Mono', weight: 400, size, track: 0.02, lh });
  const y0 = top + 50; const bottom = fy - 32 * U - 36; let r = w - L;
  /** Yazı bloğu: başlık + altındaki satır, etiket ile alt bilgi arasında ortalı. */
  const middle = (h: number, end = bottom) => y0 + Math.max(0, (end - y0 - h) / 2);
  const img = (s.kind === 'kapak' || s.kind === 'fotograf') && s.photo ? await photo(s.photo) : null;
  if (img) {
    const px = 1010; const pw = w - px; const [iw, ih] = dims(img); r = px - 50; const cw = r - L;
    if (iw < 620) {
      if (s.kind === 'kapak' && !off.motif) motif(C, k, o, w);
      const bh = Math.min(800, (pw - 120) * (ih / iw)); const bw = bh * (iw / ih); cover(c, img, s, px + (pw - bw) / 2, (H - bh) / 2, bw, bh); mark(o, 'photo', px + (pw - bw) / 2, (H - bh) / 2, bw, bh);
    } else {
      mark(o, 'photo', px, 0, pw, H);
      out.back = (g, grow) => { g.save(); g.beginPath(); g.rect(px, 0, pw, H); g.clip(); cover(g, img, { ...s, zoom: s.zoom * grow }, px, 0, pw, H); g.restore(); };
      const g = k.createLinearGradient(px, 0, px + 170, 0); g.addColorStop(0, `rgba(${C.rgb},1)`); g.addColorStop(1, `rgba(${C.rgb},0)`); k.fillStyle = g; k.fillRect(px - 1, 0, 171, H);
    }
    const credit = s.credit ? fit(c, s.credit, small(22, 1.4), cw, 64, 15) : null; const end = bottom - (credit ? credit.h + 20 : 0);
    const by = s.kind === 'kapak' && s.source ? fit(c, s.source, { ...lab, size: 27, track: 0.14, lh: 1.4 }, cw, 80, 18) : null;
    const t = fit(c, s.title, s.kind === 'kapak' ? DISP(118) : { ...DISP(74), track: 0, lh: 1.18 }, cw, end - y0 - (by ? by.h + 34 : 0), 34);
    const y = middle(t.h + (by ? by.h + 34 : 0), end); paint(C, c, t, L, y); markText(o, 'title', t, L, y); if (by) { paint(C, c, by, L, y + t.h + 34, C.mute); markText(o, 'source', by, L, y + t.h + 34); }
    if (credit) { paint(C, c, credit, L, bottom - credit.h + 6, C.dim); markText(o, 'credit', credit, L, bottom - credit.h + 6); }
  } else if (s.kind === 'konum' || s.kind === 'oyun') {
    const set = await loadPieces(); const size = 940; const spot = { x: w - 70 - size, y: 70, size }; r = spot.x - 60; const cw = r - L;
    const src = s.source ? fit(c, s.source, small(27), cw, 170, 17) : null; const sh = src ? src.h + 34 : 0;
    const heads = headsOf(s).map((t) => fit(c, t, DISP(118), cw, bottom - y0 - sh, 40)); const th = Math.max(...heads.map((h) => h.h)); const y = middle(th + sh);
    if (src) { paint(C, c, src, L, y + th + 34, C.mute); markText(o, 'source', src, L, y + th + 34); }
    markText(o, 'title', { ...heads[0], h: th }, L, y); mark(o, 'board', spot.x, spot.y, size, size); if (heads.length > 1 && !off.timer) mark(o, 'timer', spot.x, spot.y - 14, size, 6);
    const head = (g: Ctx, m: number) => paint(C, g, heads[m], L, y + th - heads[m].h);
    if (heads.length > 1) out.play = playing(C, s, viewOf(s), set, spot, head); else { head(c, 0); board(c, viewOf(s), set, spot.x, spot.y, size); }
  } else if (s.kind === 'liste') {
    r = 660; const t = fit(c, s.title, DISP(118), r - L, bottom - y0, 40); paint(C, c, t, L, middle(t.h)); markText(o, 'title', t, L, middle(t.h));
    contents(C, c, o, s, 750, 84, w - L - 750, H - 168, 48, 25);
  } else if (s.kind === 'alinti') {
    const x = L + (off.quote ? 0 : 210); const cw = w - L - x - 40;
    if (!off.quote) { c.fillStyle = C.accent; setFont(c, { family: 'Fraunces', weight: 300, size: 360 }); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('“', L - 16, y0 + 300); mark(o, 'quote', L - 16, y0 + 50, 120, 100); }
    const src = s.source ? fit(c, `— ${s.source}`, small(28), cw, 130, 18) : null; const sh = src ? src.h + 40 : 0;
    const t = fit(c, s.title, { ...PROSE(84), lh: 1.28 }, cw, bottom - y0 - sh, 28); const y = middle(t.h + sh); paint(C, c, t, x, y); markText(o, 'title', t, x, y); if (src) { paint(C, c, src, x, y + t.h + 40, C.mute); markText(o, 'source', src, x, y + t.h + 40); }
  } else {
    const plain = s.kind === 'kapak'; if (plain && !off.motif) motif(C, k, o, w); const cw = plain ? 1180 : w - 2 * L - 60;
    const src = s.kind !== 'metin' && s.source ? fit(c, s.source, { ...lab, size: 27, track: 0.14, lh: 1.4 }, cw, 80, 18) : null; const bt = plain ? '' : s.button; const body = !plain && s.body ? fit(c, s.body, PROSE(54), cw, 170, 28) : null;
    const extra = (body ? body.h + 36 : 0) + (src ? src.h + 30 : 0) + (bt ? 144 : 0); const t = fit(c, s.title, s.kind === 'metin' ? { ...DISP(104), track: -0.005, lh: 1.14 } : DISP(150), cw, bottom - y0 - extra, 36);
    let y = middle(t.h + extra); paint(C, c, t, L, y); markText(o, 'title', t, L, y); y += t.h; if (body) { y += 36; paint(C, c, body, L, y); markText(o, 'body', body, L, y); y += body.h; } if (src) { y += 30; paint(C, c, src, L, y, C.mute); markText(o, 'source', src, L, y); y += src.h; }
    if (bt) { const f: Font = { family: 'JetBrains Mono', weight: 600, size: 32, track: 0.08 }; setFont(c, f); const bw = c.measureText(bt).width; y += 44; c.fillStyle = C.accent; c.fillRect(L, y, bw + 96, 100); mark(o, 'button', L, y, bw + 96, 100); mono(c, bt, L + 50, y + 61, C.bg, false, f); }
  }
  if (s.label) { const b = fit(k, s.label, { ...lab, lh: 1.2 }, r - L, 40, 16); paint(C, k, b, L, top - 28, C.accent); markText(o, 'label', b, L, top - 28); }
  foot(C, k, o, s, format, i, n, L, r, U);
  return out;
}

const TEXTS = ['label', 'title', 'body', 'source', 'button', 'credit', 'arrows'] as const;
async function layers(raw: Slide, i: number, n: number, format: Format): Promise<Layers> {
  const off = raw.off ?? {}; const s = { ...raw }; for (const k of TEXTS) if (off[k]) s[k] = '';
  await loadFonts(); const C = themeOf(s); const box = boxOf(format);
  if (FORMAT[format].shape === 'wide') return wide(s, i, n, format, C);
  const { H, top, foot: fy, right } = box; const sticker = off.sticker ? 0 : box.sticker; const tall = H > 1500;
  const chrome = layer(H); const content = layer(H); const k = chrome.getContext('2d')!; const c = content.getContext('2d')!;
  const o: Hit[] = []; const out: Layers = { chrome, content, hits: o };
  const img = (s.kind === 'kapak' || s.kind === 'fotograf') && s.photo ? await photo(s.photo) : null;
  const bottom = fy - 32 - sticker; const cw = W - M - right;
  let overPhoto = false;
  if (img) {
    const [iw, ih] = dims(img); const small = iw < 620;
    const credit = s.credit ? fit(c, s.credit, { family: 'JetBrains Mono', weight: 400, size: 20, lh: 1.45 }, cw, 60, 14) : null;
    const src = s.kind === 'kapak' && s.source; const extra = (src ? 66 : 0) + (credit ? credit.h + 18 : 0);
    // Metin alta yaslanır, fotoğraf kalan yeri doldurur; küçük dosyalar büyütülmez, çerçeveli durur.
    const text = fit(c, s.title, s.kind === 'kapak' ? DISP(104) : { ...DISP(62), track: 0, lh: 1.18 }, cw, tall ? 430 : H * 0.34, 34);
    let ty = bottom - 44 - extra - text.h; const wide = iw > ih;
    if (small) {
      const y0 = top + 58; const bh = Math.min(ty - 60 - y0, 760); const bw = Math.min(cw, bh * (iw / ih)); const x = s.kind === 'kapak' ? M : M + (cw - bw) / 2;
      cover(c, img, s, x, y0, bw, bh); mark(o, 'photo', x, y0, bw, bh); if (s.kind === 'kapak' && !off.motif) { k.save(); k.beginPath(); k.rect(x + bw + 48, 0, W, H); k.clip(); motif(C, k, o); k.restore(); }
    } else {
      // Dikey biçimde yatay fotoğraf en çok 980 px yüksekliğe büyütülür (dosyalar 800 px; daha fazlası bulanıklaşır).
      overPhoto = true; let ph = Math.min(ty + (wide ? 0 : 120), Math.max(wide ? 780 : 0, ty - 36));
      if (tall && wide) { ph = Math.min(ph, 980); ty = Math.max(ph + 20, ty - Math.max(0, ty - ph - 20) / 2); }
      mark(o, 'photo', 0, 0, W, ph);
      out.back = (g, grow) => { g.save(); g.beginPath(); g.rect(0, 0, W, ph); g.clip(); cover(g, img, { ...s, zoom: s.zoom * grow }, 0, 0, W, ph); g.restore(); };
      if (!s.light) fade(C, k, 0, top + 112, 0.78, 0); fade(C, k, ph - (wide ? 190 : 340), ph + 1, 0, 1);
    }
    paint(C, c, text, M, ty); markText(o, 'title', text, M, ty);
    if (src) mark(o, 'source', M, ty + text.h + 26, mono(c, s.source, M, ty + text.h + 48, C.mute), 28);
    if (credit) { paint(C, c, credit, M, bottom - 22 - credit.h, C.dim); markText(o, 'credit', credit, M, bottom - 22 - credit.h); }
  } else if (s.kind === 'kapak') {
    if (!off.motif) motif(C, k, o); const t = fit(c, s.title, DISP(136), cw, H * (tall ? 0.42 : 0.52), 48); const y0 = Math.max(400, top + 90); const y = y0 + (bottom - y0 - t.h - 80) / 2;
    paint(C, c, t, M, y); markText(o, 'title', t, M, y); if (s.source) mark(o, 'source', M, y + t.h + 50, mono(c, s.source, M, y + t.h + 72, C.mute), 28);
  } else if (s.kind === 'konum' || s.kind === 'oyun') {
    const set = await loadPieces(); const play = s.kind === 'oyun' && s.line.length > 1;
    const heads = headsOf(s).map((t) => fit(c, t, DISP(tall ? 92 : 76), cw, tall ? 200 : 170, 36));
    const th = play ? Math.max(...heads.map((h) => h.h)) : heads[0].h;
    const src = s.source ? fit(c, s.source, { ...MONO, size: 22, track: 0.04, lh: 1.5 }, cw, 64, 14) : null; const sh = src ? src.h + 28 : 0; const y0 = top + 50;
    const size = Math.min(cw, bottom - 40 - sh - (y0 + th + 36)); const spare = Math.max(0, bottom - 40 - sh - size - (y0 + th + 36)) / 2.4;
    const ty = y0 + spare; const y = ty + th + 36; const x = M + (cw - size) / 2;
    if (src) { paint(C, c, src, M, y + size + 28, C.mute); markText(o, 'source', src, M, y + size + 28); }
    markText(o, 'title', { ...heads[0], h: th }, M, ty); mark(o, 'board', x, y, size, size); if (play && !off.timer) mark(o, 'timer', x, y - 14, size, 6);
    const view = viewOf(s);
    if (!play) { paint(C, c, heads[0], M, ty); board(c, view, set, x, y, size); }
    else out.play = playing(C, s, view, set, { x, y, size }, (g, m) => paint(C, g, heads[m], M, ty + (th - heads[m].h)));
  } else if (s.kind === 'liste') {
    const y0 = top + 50; const head = fit(c, s.title, DISP(tall ? 104 : 92), cw, 200, 40); const y1 = y0 + head.h + (head.h ? 40 : 0);
    paint(C, c, head, M, y0); markText(o, 'title', head, M, y0); contents(C, c, o, s, M, y1, cw, bottom - 34 - y1, tall ? 48 : 44, 21);
  } else if (s.kind === 'alinti') {
    if (!off.quote) { c.fillStyle = C.accent; setFont(c, { family: 'Fraunces', weight: 300, size: 300 }); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('“', M - 14, top + 282); mark(o, 'quote', M - 14, top + 72, 105, 85); }
    const src = s.source ? fit(c, `— ${s.source}`, { family: 'JetBrains Mono', weight: 400, size: 22, track: 0.02, lh: 1.6 }, cw, 150, 16) : null; const y0 = top + (off.quote ? 60 : 212);
    const room = bottom - 60 - y0 - (src ? src.h + 48 : 0); const t = fit(c, s.title, { ...PROSE(tall ? 74 : 68), lh: 1.3 }, cw, room, 26); const y = y0 + Math.max(0, (room - t.h) / 2.6);
    paint(C, c, t, M, y); markText(o, 'title', t, M, y); if (src) { paint(C, c, src, M, y + t.h + 48, C.mute); markText(o, 'source', src, M, y + t.h + 48); }
  } else {
    const y0 = top + 52; const t = fit(c, s.title, s.kind === 'kapanis' ? DISP(124) : { ...DISP(92), track: -0.005, lh: 1.14 }, cw, (bottom - y0) * (s.body ? 0.42 : 0.8), 34);
    const b = s.body ? fit(c, s.body, PROSE(46), cw, (bottom - y0) * 0.35, 26) : null; const bt = s.button; const src = s.kind === 'kapanis' && s.source;
    const total = t.h + (b ? 56 + b.h : 0) + (src ? 62 : 0) + (bt ? 150 : 0); let y = y0 + Math.max(0, (bottom - y0 - 40 - total) / 2);
    paint(C, c, t, M, y); markText(o, 'title', t, M, y); y += t.h; if (b) { y += 56; paint(C, c, b, M, y, C.fg); markText(o, 'body', b, M, y); y += b.h; }
    if (src) { y += 62; mark(o, 'source', M, y - 22, mono(c, s.source, M, y, C.mute), 28); }
    if (bt) { const f: Font = { family: 'JetBrains Mono', weight: 600, size: 26, track: 0.08 }; setFont(c, f); const w = c.measureText(bt).width; y += 60; c.fillStyle = C.accent; c.fillRect(M, y, w + 86, 88); mark(o, 'button', M, y, w + 86, 88); mono(c, bt, M + 44, y + 54, C.bg, false, f); }
  }
  // Etiketin zemini: dikey biçimlerde ve (fotoğrafın üstü karartılmadığı için) açık temada.
  if (overPhoto && (tall || s.light) && s.label && !off.labelBg) { setFont(k, MONO); k.fillStyle = `rgba(${C.rgb},${s.light ? 0.9 : 0.78})`; k.fillRect(M - 20, top - 40, k.measureText(s.label).width + 36, 64); }
  if (s.label) mark(o, 'label', M, top - 22, mono(k, s.label, M, top, overPhoto ? C.fg : C.accent), 28);
  if (sticker) mark(o, 'sticker', M, fy - 32 - sticker + 22, W - 2 * M, sticker - 44);
  foot(C, k, o, s, format, i, n);
  return out;
}

/** Yalnızca tahta (açılış ekranındaki fotoğrafsız yazıların kartı). */
export async function drawBoard(cv: HTMLCanvasElement, fen: string, flip: boolean, size = 640) {
  const set = await loadPieces(); cv.width = cv.height = size; board(cv.getContext('2d')!, { fen, last: '', arrows: '', flip }, set, 0, 0, size);
}
/** Bir slaydı durağan çizer, öğelerin yerlerini döndürür. `i`/`n`: karuseldeki sırası. */
export async function drawSlide(cv: HTMLCanvasElement, s: Slide, i: number, n: number, format: Format = 'post'): Promise<Hit[]> {
  const l = await layers(s, i, n, format);
  const { W: w, H } = boxOf(format); cv.width = w; cv.height = H; const c = cv.getContext('2d')!;
  c.fillStyle = themeOf(s).bg; c.fillRect(0, 0, w, H); l.back?.(c, 1); c.drawImage(l.chrome, 0, 0); c.drawImage(l.content, 0, 0); l.play?.(c, 0);
  return l.hits;
}

export async function slideBlob(s: Slide, i: number, n: number, format: Format = 'post'): Promise<Blob> {
  const cv = document.createElement('canvas'); await drawSlide(cv, s, i, n, format);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('PNG üretilemedi'))), 'image/png'));
}

/** Yalnızca önizlemede: hiç dokunulmamış boş kartın üstüne soluk örnek yazılar (`g`) çizer; PNG'ye girmez. */
export async function drawGhost(c: Ctx, g: Slide, i: number, n: number, format: Format): Promise<Hit[]> {
  const l = await layers(g, i, n, format); c.save(); c.globalAlpha = 0.38; c.drawImage(l.content, 0, 0);
  const at = l.hits.find((h) => h.part === 'label'); if (at) mono(c, g.label, at.x, boxOf(format).top, themeOf(g).accent, false, FORMAT[format].shape === 'wide' ? { ...MONO, size: 30 } : MONO);
  c.restore(); return l.hits;
}

/** Yalnızca önizlemede: hikâyede bağlantı çıkartmasının konacağı boş yer (PNG'ye girmez). */
export function stickerGuide(c: Ctx, s: Slide) {
  if (s.off?.sticker) return;
  const C = themeOf(s);
  const { foot: y, sticker } = SHAPES.story; c.save(); c.strokeStyle = C.accent; c.setLineDash([12, 10]); c.lineWidth = 3; c.strokeRect(M, y - 32 - sticker + 22, W - 2 * M, sticker - 44); c.restore();
  mono(c, 'BAĞLANTI ÇIKARTMASI BURAYA', M + 40, y - 32 - sticker / 2 + 8, C.accent);
}

// ---- Reel ----
export type Reel = { total: number; starts: number[]; /** O andaki öğelerin yerleri; hamleler oynanırken başlığın yeri hamlenin yazısınındır. */ hits: (t: number) => Hit[]; frame: (c: Ctx, t: number) => void };
/** Sahneleri hazırlar; `frame(c, t)` herhangi bir anın karesini çizer (önizleme ve MP4 aynı kareleri kullanır). */
export async function prepareReel(slides: Slide[], format: Format = 'reel'): Promise<Reel> {
  const ls = await Promise.all(slides.map((s, i) => layers(s, i, slides.length, format)));
  const durs = slides.map(sceneSec); const starts: number[] = []; let total = 0; for (const d of durs) { starts.push(total); total += d; }
  const { W: w, H } = boxOf(format);
  return {
    total, starts,
    hits(t) { let i = starts.length - 1; while (i && starts[i] > t) i--; const s = slides[i]; const run = s.kind === 'oyun' && t - starts[i] >= s.sec; return run ? ls[i].hits.filter((h) => h.part !== 'timer' && !(h.part === 'title' && s.off?.moves)).map((h) => (h.part === 'title' ? { ...h, part: 'moves' as const } : h)) : ls[i].hits; },
    frame(c, at) {
      const t = Math.min(Math.max(0, at), total - 0.001); let i = starts.length - 1; while (i && starts[i] > t) i--;
      const l = ls[i]; const lt = t - starts[i]; const left = durs[i] - lt;
      // İlk kare kapak görseli olarak da kullanılır: açılışta karartma/belirme yok. Son sahne kararmadan biter.
      const inn = i === 0 ? 1 : ease(lt / 0.5); const outn = i === ls.length - 1 ? 1 : ease(left / 0.3); const a = Math.min(inn, outn);
      c.globalAlpha = 1; c.fillStyle = themeOf(slides[i]).bg; c.fillRect(0, 0, w, H);
      c.globalAlpha = a; l.back?.(c, 1 + 0.07 * (lt / durs[i]));
      c.globalAlpha = 1; c.drawImage(l.chrome, 0, 0);
      c.save(); c.globalAlpha = a; c.translate(0, (1 - inn) * 36); c.drawImage(l.content, 0, 0); l.play?.(c, lt); c.restore();
    },
  };
}
