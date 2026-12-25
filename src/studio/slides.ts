// Slayt modeli ve bir yazıdan hazır karusel üretme. Saf modül: tests/studio-extract.test.js.
import { accentTitle, byline, corner, plain, type Board, type Entry, type Material } from './extract.ts';

export type Kind = 'kapak' | 'metin' | 'alinti' | 'konum' | 'fotograf' | 'kapanis';
export type Slide = {
  id: string; kind: Kind; label: string; title: string; body: string; source: string;
  photo: string; credit: string; fx: number; fy: number; zoom: number;
  fen: string; flip: boolean; arrows: string; last: string; button: string;
};
export const KIND_NAME: Record<Kind, string> = { kapak: 'Kapak', metin: 'Metin', alinti: 'Alıntı', konum: 'Konum', fotograf: 'Fotoğraf', kapanis: 'Kapanış' };

let n = 0;
export const blank = (kind: Kind, over: Partial<Slide> = {}): Slide => ({
  id: `s${Date.now().toString(36)}${n++}`, kind, label: '', title: '', body: '', source: '', photo: '', credit: '', fx: 0.5, fy: 0.5, zoom: 1,
  fen: '8/8/8/8/8/8/8/8 w - - 0 1', flip: false, arrows: '', last: '', button: '', ...over,
});

export function boardFields(b: Board, ply = b.start): Partial<Slide> {
  const p = b.positions[ply];
  return { fen: p.fen, flip: b.flip, arrows: b.arrows, last: p.last?.join('') ?? '', source: b.name === 'Diyagram' || b.name === 'Ana sayfa diyagramı' ? '' : b.name, title: b.puzzle && ply === b.start ? `${p.fen.split(' ')[1] === 'b' ? 'Siyah' : 'Beyaz'} *ne oynamalı?*` : p.san ?? '' };
}

/** Kaydırılınca okunabilecek uzunluktaki (60–260 karakter) ilk aday; yoksa en kısası. */
export const pick = <T,>(list: T[], len: (x: T) => number): T | undefined => list.find((x) => len(x) >= 60 && len(x) <= 260) ?? [...list].sort((a, b) => len(a) - len(b))[0];

export function autoSlides(a: Entry, m: Material): Slide[] {
  const dek = plain(a.dek ?? a.excerpt ?? '');
  const [p0, p1] = m.photos;
  const out = [blank('kapak', { label: corner(a), title: accentTitle(a), source: byline(a), photo: p0?.src ?? '', credit: p0?.credit ?? '', fy: p0?.fy ?? 0.5 })];
  if (dek) out.push(blank('metin', { label: 'YAZI HAKKINDA', title: dek }));
  const q = pick(m.quotes, (x) => x.text.length);
  if (q && q.text.length <= 420) out.push(blank('alinti', { label: 'YAZIDAN', title: q.text, source: q.source }));
  const b = m.boards.find((x) => x.puzzle) ?? m.boards[0];
  if (b) out.push(blank('konum', { label: 'TAHTADA', ...boardFields(b) }));
  const line = pick(m.lines, (x) => x.length);
  if (p1) out.push(blank('fotograf', { label: corner(a), photo: p1.src, credit: p1.credit, fy: p1.fy, title: line && line.length <= 200 ? line : plain(p1.caption.split(' · ')[0] || p1.alt) }));
  else if (line && line.length <= 300) out.push(blank('metin', { label: 'YAZIDAN', title: line }));
  out.push(blank('kapanis', { label: 'YAZININ TAMAMI', title: 'Yazının tamamı\n*satrancvs.com’da.*', body: `${plain(a.title)}`, source: byline(a), button: 'BAĞLANTI BİYOGRAFİDE' }));
  return out;
}

const HASH: Record<string, string> = { 'Satranç tarihi': '#satrançtarihi', 'Turnuva günlüğü': '#satrançturnuvası', 'Açılış dosyası': '#satrançaçılışları', 'Satranç dersleri': '#satrançdersleri', 'Literatür inceleme': '#satrançkitapları' };
export function caption(a: Entry, slides: Slide[], m: Material): string {
  const used = [...new Set(slides.filter((s) => (s.kind === 'kapak' || s.kind === 'fotograf') && s.photo).map((s) => s.photo))].map((s) => m.photos.find((p) => p.src === s)).filter((p) => p?.caption);
  return [
    plain(a.title), plain(a.dek ?? a.excerpt ?? ''),
    `Yazan: ${a.author}${a.translator ? `\nTürkçesi: ${a.translator}` : ''}`,
    'Yazının tamamı: biyografideki bağlantıda (satrancvs.com)',
    used.length ? `Görseller:\n${used.map((p) => `– ${p!.caption}`).join('\n')}` : '',
    ['#satranç', '#satrançvs', '#chess', ...(a.cats ?? [a.cat ?? '']).map((c) => HASH[c]).filter(Boolean)].join(' '),
  ].filter(Boolean).join('\n\n');
}
