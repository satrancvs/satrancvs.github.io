// Slayt modeli ve bir yazıdan hazır karusel üretme. Saf modül: tests/studio-extract.test.js.
import { accentTitle, byline, corner, plain, sentences, type Board, type Entry, type Material, type Position } from './extract.ts';

export type Platform = 'instagram' | 'x' | 'facebook';
export type Format = 'post' | 'story' | 'reel' | 'xpost' | 'xvideo' | 'fbpost' | 'fbstory' | 'fbreel';
/** Çizim düzeni: Facebook Instagram'ın ölçülerini kullanır; X yataydır (16:9). */
export type Shape = 'post' | 'story' | 'reel' | 'wide';
type Info = { platform: Platform; name: string; shape: Shape; video: boolean; /** En çok slayt. */ max: number; /** Dosya adındaki ek. */ file: string; /** Video uzunluk uyarısı (sn). */ limit?: number };
export const FORMAT: Record<Format, Info> = {
  post: { platform: 'instagram', name: 'Post', shape: 'post', video: false, max: 20, file: 'post' },
  story: { platform: 'instagram', name: 'Story', shape: 'story', video: false, max: 20, file: 'story' },
  reel: { platform: 'instagram', name: 'Reel', shape: 'reel', video: true, max: 20, file: 'reel', limit: 90 },
  xpost: { platform: 'x', name: 'Görsel', shape: 'wide', video: false, max: 4, file: 'x' },
  xvideo: { platform: 'x', name: 'Video', shape: 'wide', video: true, max: 20, file: 'x-video', limit: 140 },
  fbpost: { platform: 'facebook', name: 'Post', shape: 'post', video: false, max: 20, file: 'facebook-post' },
  fbstory: { platform: 'facebook', name: 'Story', shape: 'story', video: false, max: 20, file: 'facebook-story' },
  fbreel: { platform: 'facebook', name: 'Reel', shape: 'reel', video: true, max: 20, file: 'facebook-reel', limit: 90 },
};
export const FORMATS = Object.keys(FORMAT) as Format[];
export const PLATFORM_NAME: Record<Platform, string> = { instagram: 'Instagram', x: 'X (Twitter)', facebook: 'Facebook' };
export const PLATFORMS = Object.keys(PLATFORM_NAME) as Platform[];

export type Kind = 'kapak' | 'metin' | 'alinti' | 'konum' | 'fotograf' | 'kapanis' | 'oyun' | 'liste';
export type Slide = {
  id: string; kind: Kind; /** Şeritteki ad (yoksa türün adı). */ name?: string; label: string; title: string; body: string; source: string;
  photo: string; credit: string; fx: number; fy: number; zoom: number;
  fen: string; flip: boolean; arrows: string; last: string; button: string;
  /** Açık tema (sitedeki krem zemin); her slayt için ayrı. */
  light: boolean;
  /** Reel: sahnenin süresi (sn). `oyun` sahnesinde sorunun ekranda kaldığı süre; ardından `line` hamleleri `moveSec` aralıkla oynanır. */
  sec: number; line: Position[]; moveSec: number; /** `oyun`: son hamleden sonra bekleme (sn). */ hold?: number;
  /** Gizlenen öğeler (metni silinmez, geri açılabilir). */
  off?: Partial<Record<Part, boolean>>;
  /** Alt bilgi: marka adı (`*…*` turuncu) ve sağdaki yazı; yoksa varsayılan / otomatik (`cornerText`). */
  brand?: string; corner?: string;
};
/** Görselde çizilen ve sağ panelden tek tek gizlenebilen öğeler. */
export type Part = 'label' | 'labelBg' | 'title' | 'body' | 'source' | 'button' | 'credit' | 'arrows' | 'motif' | 'quote' | 'coords' | 'last' | 'timer' | 'nums' | 'authors' | 'lines' | 'moves' | 'sticker' | 'rule' | 'logo' | 'brand' | 'corner';
export const FRAME: Part[] = ['rule', 'logo', 'brand', 'corner'];
export const BRAND = 'SATRANÇ *VS.*';
/** Sağ alttaki yazının otomatik hali: çok görselli gönderide sıra (Instagram karuselinin ilk slaydında KAYDIR), sonda ve öteki biçimlerde hesap adı. */
export const cornerText = (s: Slide, i: number, n: number, f: Format) => (!['post', 'xpost', 'fbpost'].includes(f) || s.kind === 'kapanis' || n < 2 ? '@SATRANCVS' : i === 0 && f === 'post' ? 'KAYDIR →' : `${i + 1} / ${n}`);
/** Bir slaydın alt bilgi ayarları (ötekilere uygulamak için). */
export const withFrame = (to: Slide, from: Slide): Slide => ({ ...to, brand: from.brand, corner: from.corner, off: { ...to.off, ...Object.fromEntries(FRAME.map((k) => [k, !!from.off?.[k]])) } });
export const KIND_NAME: Record<Kind, string> = { kapak: 'Kapak', metin: 'Metin', alinti: 'Alıntı', konum: 'Konum', fotograf: 'Fotoğraf', kapanis: 'Kapanış', oyun: 'Oynayan tahta', liste: 'İçindekiler' };

/** Slayt başlığının tek satır düz hali. */
export const plainTitle = (t: string) => t.replace(/\*/g, '').replace(/\s+/g, ' ').trim();

let n = 0;
export const blank = (kind: Kind, over: Partial<Slide> = {}): Slide => ({
  id: `s${Date.now().toString(36)}${n++}`, kind, label: '', title: '', body: '', source: '', photo: '', credit: '', fx: 0.5, fy: 0.5, zoom: 1,
  fen: '8/8/8/8/8/8/8/8 w - - 0 1', flip: false, arrows: '', last: '', button: '', light: false, sec: 3, line: [], moveSec: 1.2, ...over,
});

const FIG: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
/** SAN'daki taş harflerini sitedeki gibi taş simgesine çevirir (`8... Nf6` → `8... ♘f6`). */
export const figurine = (san: string) => san.replace(/[KQRBN]/g, (c) => FIG[c]);
export function boardFields(b: Board, ply = b.start): Partial<Slide> {
  const p = b.positions[ply];
  return { fen: p.fen, flip: b.flip, arrows: b.arrows, last: p.last?.join('') ?? '', source: ['Diyagram', 'Ana sayfa diyagramı', 'Oyun'].includes(b.name) ? '' : b.name, title: b.puzzle && ply === b.start ? `${p.fen.split(' ')[1] === 'b' ? 'Siyah' : 'Beyaz'} *ne oynamalı?*` : p.san ? `*${figurine(p.san)}*` : '' };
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
  out.push(blank('kapanis', { label: 'YAZININ TAMAMI', title: 'Yazının tamamı\nSatranç *vs*’de.', body: `${plain(a.title)}`, source: byline(a), button: 'BAĞLANTI BİYOGRAFİDE' }));
  return out;
}

/** Oynayan tahta sahnesi: `from` konumundan başlayarak `count` yarım hamle. Çok uzun başlangıç seçilmişse son hamlelere çekilir. */
export function playFields(b: Board, from = b.start, count = 8): Partial<Slide> {
  const end = b.positions.length - 1; const at = Math.max(0, Math.min(from, end - 1));
  const f = boardFields(b, at); const side = b.positions[at].fen.split(' ')[1] === 'b' ? 'Siyah' : 'Beyaz';
  return { ...f, title: `${side} *ne oynamalı?*`, line: b.positions.slice(at, at + count + 1) };
}

const playable = (m: Material) => m.boards.find((b) => b.puzzle && b.positions.length - 1 > b.start) ?? m.boards.find((b) => b.positions.length > 2);

/** Hikâye: duyuru, bulmaca ve cevabı (oyun varsa), alıntı ya da çarpıcı cümle. */
export function autoStory(a: Entry, m: Material): Slide[] {
  const [cover] = autoSlides(a, m); const out: Slide[] = [{ ...cover, label: `YENİ YAZI · ${cover.label}` }];
  const b = m.boards.find((x) => x.puzzle && x.positions.length - 1 > x.start);
  if (b) out.push(blank('konum', { label: 'HAMLE SİZDE', ...boardFields(b) }), blank('konum', { label: 'CEVAP', ...boardFields(b, b.start + 1), flip: b.flip }));
  else if (m.boards[0]) out.push(blank('konum', { label: 'TAHTADA', ...boardFields(m.boards[0]) }));
  const q = pick(m.quotes, (x) => x.text.length); const line = pick(m.lines, (x) => x.length); const dek = plain(a.dek ?? a.excerpt ?? '');
  if (q && q.text.length <= 420) out.push(blank('alinti', { label: 'YAZIDAN', title: q.text, source: q.source }));
  else if (line || dek) out.push(blank('metin', { label: 'YAZIDAN', title: line ?? dek }));
  return out;
}

/** Okuma süresi (sn): sn'de yaklaşık 18 karakter, 3–7 sn arası. */
const readSec = (t: string) => Math.round(Math.min(7, Math.max(3, t.length / 18 + 0.5)) * 2) / 2;
/** Reel: başlık, dek, oynayan tahta (oyun yoksa alıntı/fotoğraf), kapanış. */
export function autoReel(a: Entry, m: Material): Slide[] {
  const post = autoSlides(a, m); const b = playable(m); const by = (k: Kind) => post.filter((s) => s.kind === k);
  const out = [{ ...by('kapak')[0], sec: 3 }];
  const dek = post.find((s) => s.kind === 'metin'); if (dek) out.push({ ...dek, sec: readSec(dek.title) });
  if (b) out.push(blank('oyun', { label: 'HAMLE SİZDE', ...playFields(b), sec: 4 }));
  else for (const s of [...by('alinti'), ...by('fotograf')].slice(0, 2)) out.push({ ...s, sec: readSec(s.title) });
  out.push({ ...by('kapanis')[0], sec: 3 });
  return out;
}
/** X gönderisi (en çok 4 görsel): kapak, alıntı, konum, fotoğraf; eksik olanın yerine dek ya da kapanış gelir. */
export function autoX(a: Entry, m: Material): Slide[] {
  const all = autoSlides(a, m); const want: Kind[] = ['kapak', 'konum', 'alinti', 'fotograf', 'metin', 'kapanis'];
  const four = want.flatMap((k) => all.filter((s) => s.kind === k)).slice(0, 4);
  return all.filter((s) => four.includes(s));
}
/** Kapanış düğmesi: bağlantı Instagram'da biyografide, Facebook'ta ve X'te gönderinin metnindedir. */
export const forPlatform = (l: Slide[], p: Platform): Slide[] => (p === 'instagram' ? l : l.map((s) => (s.button === 'BAĞLANTI BİYOGRAFİDE' ? { ...s, button: p === 'x' ? 'BAĞLANTI GÖNDERİDE' : 'BAĞLANTI AÇIKLAMADA' } : s)));
/** Sahnenin toplam süresi (sn). */
export const sceneSec = (s: Slide) => (s.kind === 'oyun' ? s.sec + Math.max(0, s.line.length - 1) * s.moveSec + (s.hold ?? 1.4) : s.sec);

const HASH: Record<string, string> = { 'Satranç tarihi': '#satrançtarihi', 'Turnuva günlüğü': '#satrançturnuvası', 'Açılış dosyası': '#satrançaçılışları', 'Satranç dersleri': '#satrançdersleri', 'Literatür inceleme': '#satrançkitapları' };
export const SITE = 'https://satrancvs.com';
/** Yazının açık adresi; taslaklarınki paylaşılmaz (boş döner). */
export const linkOf = (a: Entry): string => (a.draft || !a.slug || a.slug.startsWith('taslak/') ? '' : `${SITE}/${a.slug}/`);

/** X'in saydığı uzunluk: bağlantı 23, Latin harfleri ve noktalama 1, öteki simgeler (…, ♘, emoji) 2. */
export const X_MAX = 280;
export function xLength(t: string): number {
  let n = 0;
  const rest = t.replace(/https?:\/\/\S+|(?<![\w@.-])[\w-]+\.(?:com|org|net)(?:\.tr)?\b/g, () => { n += 23; return ''; });
  for (const ch of rest) { const c = ch.codePointAt(0)!; n += c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2; }
  return n;
}
/** X metni: başlık, dek'in sığan cümleleri, yazar, bağlantı; hepsi 280 karaktere sığar. */
export function captionX(a: Entry): string {
  const url = linkOf(a); const end = `Yazan: ${a.author}\n${a.translator ? `Türkçesi: ${a.translator}\n` : ''}${url || `Yakında: ${SITE}`}`; const title = plain(a.title); const dek = sentences(plain(a.dek ?? a.excerpt ?? ''));
  for (let k = dek.length; k >= 0; k--) { const t = [title, dek.slice(0, k).join(' '), end].filter(Boolean).join('\n\n'); if (xLength(t) <= X_MAX) return t; }
  return end;
}
export function caption(a: Entry, slides: Slide[], m: Material, p: Platform = 'instagram'): string {
  if (p === 'x') return captionX(a);
  const used = [...new Set(slides.filter((s) => (s.kind === 'kapak' || s.kind === 'fotograf') && s.photo).map((s) => s.photo))].map((s) => m.photos.find((p) => p.src === s)).filter((p) => p?.caption);
  return [
    plain(a.title), plain(a.dek ?? a.excerpt ?? ''),
    `Yazan: ${a.author}${a.translator ? `\nTürkçesi: ${a.translator}` : ''}`,
    p === 'instagram' ? 'Yazının tamamı: biyografideki bağlantıda (satrancvs.com)' : linkOf(a) ? `Yazının tamamı: ${linkOf(a)}` : `Yakında: ${SITE}`,
    used.length ? `Görseller:\n${used.map((p) => `– ${p!.caption}`).join('\n')}` : '',
    ['#satranç', '#satrançvs', '#chess', ...(a.cats ?? [a.cat ?? '']).map((c) => HASH[c]).filter(Boolean)].join(' '),
  ].filter(Boolean).join('\n\n');
}
