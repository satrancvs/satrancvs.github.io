// Yazıdan (articles.json girdisi + markdown gövdesi) paylaşım malzemesi çıkarır: fotoğraflar, alıntılar, vurgulu cümleler, konumlar.
// Saf modül (DOM yok): tests/studio-extract.test.js.
import { Chess } from 'chess.js';
import { splitChunks } from '../lib/split-chunks.js';
import { toTypography } from '../lib/curly.js';

export type Entry = { id: string; slug: string; title: string; titleLines?: [string, string]; dek?: string; excerpt?: string; author: string; authorLang?: string; authorLabel?: string; translator?: string; cat?: string; cats?: string[]; date?: string; photo?: boolean; /** Yazının sayısı (sitedeki kural); yoksa döneminden bulunur. */ issue?: number; thumb?: string; thumbAlt?: string; diagram?: string; diagramOrientation?: 'white' | 'black'; draft?: boolean; unlisted?: boolean };
export type Photo = { src: string; alt: string; credit: string; caption: string; /** Dikey kırpma odağı (0 üst, 1 alt). */ fy: number };
export type Quote = { text: string; source: string };
export type Position = { fen: string; last?: [string, string]; san?: string };
export type Board = { name: string; positions: Position[]; start: number; puzzle: boolean; flip: boolean; arrows: string };
export type Material = { photos: Photo[]; quotes: Quote[]; lines: string[]; boards: Board[] };

/** Satır içi markdown/HTML'i düz metne çevirir. `keepMark` verilirse `==vurgu==` → `*vurgu*` (stüdyonun vurgu işareti). */
export function plain(s: string, keepMark = false): string {
  const t = s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
    .replace(/\*+/g, '').replace(/(^|[^\p{L}\p{N}])_+|_+(?=[^\p{L}\p{N}]|$)/gu, '$1')
    .replace(/==([^=]+)==/g, keepMark ? '*$1*' : '$1')
    .replace(/\s+/g, ' ').trim();
  return toTypography(t);
}

/** Fotoğraf künyesinden kısa kredi: fotoğrafçı/görsel sahibi + lisans (ikisi de yoksa boş). */
export function creditOf(caption: string): string {
  const parts = plain(caption).split(' · ');
  const who = parts.filter((p) => /^(Fotoğraf|Görsel|Gravür|Kare|Çizim|Heykeltıraş)\s*:/i.test(p));
  const lic = parts.filter((p) => /^Lisans\s*:/i.test(p)).map((p) => p.replace(/^Lisans\s*:\s*/i, ''));
  return [...who, ...lic].join(' · ');
}

const IMG = /!\[([^\]]*)\]\((\S+?)(?:\s+"([\s\S]*)")?\)\s*$/;

/** Hamle metninin ana hattı: yorumlar, varyantlar ve işaretler atılır; `[P]` işaretinin ve ilk `!`/`!!` hamlesinin yeri bulunur. */
export function mainline(moves: string): { sans: string[]; puzzle?: number; strong?: number } {
  const sans: string[] = []; let puzzle: number | undefined; let strong: number | undefined; let depth = 0;
  for (const m of moves.matchAll(/\{([^}]*)\}|(\()|(\))|\$(\d+)|([^\s(){}$]+)/g)) {
    if (m[1] !== undefined) { if (!depth && puzzle === undefined && /\[P\d*\]/.test(m[1])) puzzle = sans.length; }
    else if (m[2]) depth++;
    else if (m[3]) depth--;
    else if (depth) continue;
    else if (m[4]) { if ((m[4] === '1' || m[4] === '3') && strong === undefined) strong = sans.length - 1; }
    else {
      const t = m[5].replace(/^\d+(\.+|…)/, '');
      if (!t || /^(1-0|0-1|1\/2-1\/2|\*|\.+|…|\d+)$/.test(t)) continue;
      const san = t.replace(/[!?]+$/, '');
      if (!/^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=?[QRBN])?|O-O(-O)?)[+#]?$/.test(san)) continue;
      sans.push(san);
      if (/^!!?$/.test(t.slice(san.length)) && strong === undefined) strong = sans.length - 1;
    }
  }
  return { sans, puzzle, strong };
}

const tag = (h: string, k: string) => h.match(new RegExp(`\\[${k}\\s+"([^"]*)"\\]`, 'i'))?.[1] ?? '';
const nameOf = (s: string) => { const p = s.split(/,\s*/); return plain(p.length === 2 ? `${p[1]} ${p[0]}` : s); };
const arrowsOf = (s: string) => [...s.matchAll(/\[%cal\s([^\]]*)\]/g)].flatMap((m) => m[1].split(',')).map((a) => a.trim().slice(1)).filter((a) => /^([a-h][1-8]){2}$/.test(a)).join(' ');

function gameBoard(header: string, moves: string): Board | undefined {
  const fen = tag(header, 'FEN') || undefined;
  let g: Chess;
  try { g = new Chess(fen); } catch { return; }
  const { sans, puzzle, strong } = mainline(moves);
  const positions: Position[] = [{ fen: g.fen() }];
  for (const san of sans) {
    try {
      const no = `${g.moveNumber()}${g.turn() === 'w' ? '.' : '...'}`;
      const m = g.move(san);
      positions.push({ fen: g.fen(), last: [m.from, m.to], san: `${no} ${m.san}` });
    } catch { break; }
  }
  if (positions.length < 2 && !fen) return;
  const start = Math.min(puzzle ?? strong ?? positions.length - 1, positions.length - 1);
  const year = tag(header, 'Date').match(/^\d{4}/)?.[0];
  const asks = puzzle !== undefined || strong !== undefined;
  return {
    name: [[tag(header, 'White'), tag(header, 'Black')].filter(Boolean).map(nameOf).join(' – '), plain(tag(header, 'Event')), year && !tag(header, 'Event').includes(year) ? year : ''].filter(Boolean).join(' · '),
    positions, start, puzzle: asks, flip: asks && positions[start].fen.split(' ')[1] === 'b', arrows: '',
  };
}

/** `photo: true` olan yazının (Timman) en üstteki fotoğrafı gövdede değil sayfa kodundadır (`PhotoCredit.tsx`); künyesi değişirse burada da değişmeli (test eder). */
export const TOP_PHOTO = { src: 'images/jan-timman-1973.jpg', alt: 'Jan Timman, AVRO satranç turnuvası, 1973 (siyah-beyaz fotoğraf)', caption: 'Jan Timman, 1973 · Fotoğraf: Rob Mieremet / Anefo · Hollanda Ulusal Arşivi · Lisans: CC0 1.0 (Kamu Bağışı) · Kaynak: Wikimedia Commons' };

/** `tall`: dikey dosyalarda (portre) kırpma üstten başlar ki yüz kesilmesin. */
export function extract(a: Entry, md: string, tall: (src: string) => boolean = () => false): Material {
  const focus = (src: string) => (tall(src) ? 0.12 : 0.5);
  const out: Material = { photos: [], quotes: [], lines: [], boards: [] };
  if (a.photo) out.photos.push({ ...TOP_PHOTO, credit: creditOf(TOP_PHOTO.caption), fy: focus(TOP_PHOTO.src) });
  if (a.thumb) out.photos.push({ src: a.thumb.replace(/^\//, ''), alt: a.thumbAlt ?? '', credit: '', caption: '', fy: focus(a.thumb.replace(/^\//, '')) });
  const chunks: string[] = md.trim() ? splitChunks(md) : [];
  const seen = new Set<string>();
  const photo = (line: string) => {
    const m = line.trim().match(IMG); if (!m) return;
    const src = m[2].replace(/^\//, ''); const p = { src, alt: plain(m[1]), credit: creditOf(m[3] ?? ''), caption: plain(m[3] ?? ''), fy: focus(src) };
    const old = out.photos.find((x) => x.src === src);
    if (old) Object.assign(old, p); else out.photos.push(p);
  };
  const board = (b?: Board) => { if (!b) return; const k = `${b.positions.map((p) => p.fen).join()}`; if (!seen.has(k)) { seen.add(k); out.boards.push(b); } };
  const fens = (text: string) => {
    for (const m of text.matchAll(/^\s*\[FEN\s+"([^"]+)"\][^\n]*(\n\s*\{[^}]*\})?/gm)) {
      try { const f = new Chess(m[1]).fen(); board({ name: 'Diyagram', positions: [{ fen: f }], start: 0, puzzle: false, flip: false, arrows: arrowsOf(m[2] ?? '') }); }
      catch { board({ name: 'Diyagram', positions: [{ fen: m[1] }], start: 0, puzzle: false, flip: false, arrows: arrowsOf(m[2] ?? '') }); }
    }
  };
  if (a.diagram) board({ name: 'Ana sayfa diyagramı', positions: [{ fen: a.diagram }], start: 0, puzzle: false, flip: a.diagramOrientation === 'black', arrows: '' });
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i].trim();
    if (c.startsWith('[Event ')) {
      const head = c.match(/^(\s*\[\w+\s+"[^\n]*"\]\s*\n?)+/)?.[0] ?? c;
      let moves = c.slice(head.length);
      if (!moves.trim() && /^\s*(\d+\s*\.|\{|\()/.test(chunks[i + 1] ?? '')) moves = chunks[++i];
      if (moves.trim() || tag(head, 'FEN')) board(gameBoard(head, moves));
      for (const l of moves.split('\n')) photo(l);
      continue;
    }
    if (c.startsWith('>')) {
      const body = c.split('\n').map((l) => l.replace(/^>\s?/, ''));
      body.forEach(photo); fens(body.join('\n'));
      const paras = body.join('\n').split(/\n\s*\n/).filter((p) => p.trim() && !/^\s*(!\[|\[FEN|\[sağa|\[şiir|\*\*ÇALIŞMA)/.test(p));
      const src = paras.length && /^\s*—/.test(paras[paras.length - 1]) ? plain(paras.pop()!).replace(/^—\s*/, '') : '';
      // Uzun alıntılar paragraf paragraf önerilir; her biri kaynağıyla birlikte.
      for (const p of paras) { const text = plain(p, true); if (text) out.quotes.push({ text, source: src }); }
      continue;
    }
    if (/^(\[FEN)/.test(c)) { fens(c); continue; }
    if (/^!\[/.test(c)) { c.split('\n').forEach(photo); continue; }
    if (/^([#<|{[]|\d+\s*\.|[-*] )/.test(c)) continue;
    // Düzyazıdaki ==vurgu== geçen cümleler: karusel için hazır "çarpıcı cümle" adayları.
    if (c.includes('==')) for (const s of sentences(plain(c, true))) if (/\*[^*]+\*/.test(s) && !s.endsWith(':')) out.lines.push(s);
  }
  return out;
}

/** Cümlelere böler; `19.`, `Dr.` gibi noktalardan sonra küçük harf/rakam geliyorsa bölmez. */
export const sentences = (t: string) => t.split(/(?<=[^\d\s][.!?…]["”’*]?)\s+(?=[*“"‘]?\p{Lu})/u).map((s) => s.trim()).filter(Boolean);

/** Başlığın vurgulu (turuncu italik) hali: `titleLines` varsa ikinci satır, yoksa ": " sonrası, o da yoksa son sözcükler. */
export function accentTitle(a: Entry): string {
  const t = toTypography(a.titleLines?.join(' ') ?? a.title).replace(/\*/g, '');
  if (a.titleLines) return `${toTypography(a.titleLines[0])}\n*${toTypography(a.titleLines[1])}*`;
  if (/^[“"]/.test(t)) return `*${t}*`;
  const k = t.indexOf(': ');
  if (k > 0) return `${t.slice(0, k + 1)}\n*${t.slice(k + 2)}*`;
  const w = t.split(' ');
  if (w.length < 2) return t;
  const n = Math.floor(w.length / 2);
  return `${w.slice(0, n).join(' ')} *${w.slice(n).join(' ')}*`;
}

const tr = (s: string) => s.toLocaleUpperCase('tr');
/** Yazar satırı (BÜYÜK HARF); yabancı adlarda Türkçe İ kullanılmaz. */
export const byline = (a: Entry) => (a.authorLang && a.authorLang !== 'tr' ? a.author.toUpperCase() : tr(a.author));
export const corner = (a: Entry) => tr((a.cats?.[0] ?? a.cat) ?? 'Satranç vs.');
