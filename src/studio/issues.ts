// Bir sayının tamamı için post, story ve reel. Saf modül: tests/studio-issues.test.js.
import { LIST_ORDER } from '../data/list-order.ts';
import { byline, corner, accentTitle, plain, type Entry, type Material } from './extract.ts';
import { autoReel, autoSlides, autoStory, autoX, blank, boardFields, caption, FORMAT, forPlatform, SITE, X_MAX, xLength, type Format, type Platform, type Shape, type Slide } from './slides.ts';

/** Yazıların bir araya geldiği sayı; stüdyoda yazı gibi seçilir (`?yazi=sayi-1`). */
export type Issue = { no: number; period: string; /** articles.json sırası: ilki kapak yazısı. */ items: Entry[]; upcoming: boolean };
export type Part = { a: Entry; m: Material };
export type IssueEntry = Entry & { issue: number; whole: Issue };
export type IssueMaterial = Material & { parts: Part[] };
export const isIssue = (a: Entry): a is IssueEntry => 'whole' in a;

/** “Satranca ilk adım” kitabının bölümü: listelerde değil, kitabın kendi sayfasının altında durur. */
export const BOOK = 'ilk-adim';
export const isChapter = (a: Entry) => a.slug.startsWith('satranca-ilk-adim/');

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const when = (d: string) => +(d.match(/\d{4}/)?.[0] ?? 0) * 12 + Math.max(0, MONTHS.findIndex((x) => d.startsWith(x)));
/** Sayılar: yazının `issue` alanı (sitedeki kural), yoksa dönemi (`date`); dönemler eskiden yeniye 1, 2, 3… Kitap bölümleri sayılmaz. */
export function issuesOf(all: Entry[]): IssueEntry[] {
  const list = all.filter((a) => !isChapter(a) && (a.issue || a.date));
  const periods = [...new Set(list.filter((a) => !a.issue).map((a) => a.date!))].sort((x, y) => when(x) - when(y));
  const no = (a: Entry) => a.issue ?? periods.indexOf(a.date!) + 1;
  return [...new Set(list.map(no))].sort((x, y) => x - y).map((n) => {
    const items = list.filter((a) => no(a) === n); const period = periods[n - 1] ?? items[0].date ?? '';
    return { id: `sayi-${n}`, slug: '', title: `${n}. sayı`, author: 'Satranç vs.', date: period, issue: n, whole: { no: n, period, items, upcoming: items.every((a) => a.draft || a.unlisted) } };
  });
}

/** Sayının malzemesi: önce her yazının ilk fotoğrafı, sonra ötekiler. */
export function issueMaterial(parts: Part[]): IssueMaterial {
  const all = parts.map((p) => p.m); const photos = [...all.flatMap((m) => m.photos.slice(0, 1)), ...all.flatMap((m) => m.photos.slice(1))];
  return { parts, photos: photos.filter((p, i) => photos.findIndex((q) => q.src === p.src) === i), quotes: all.flatMap((m) => m.quotes), lines: all.flatMap((m) => m.lines), boards: all.flatMap((m) => m.boards) };
}

/** İçindekiler: satır başına “Başlık | Yazar”, sitedeki liste sırasıyla. */
const rank = (a: Entry) => { const i = LIST_ORDER.indexOf(a.id); return i < 0 ? 999 : i; };
const ordered = (s: Issue) => [...s.items].sort((x, y) => rank(x) - rank(y));
const name = (a: Entry) => plain(a.title);

/** Bir yazının tanıtım slaydı: fotoğrafı, yoksa oyunundan bir konum, o da yoksa desenli kapak. */
export function partSlide({ a, m }: Part, second = false): Slide {
  const [c] = autoSlides(a, m); const p = (second && m.photos[1]) || m.photos[0];
  if (p) return { ...c, name: 'Yazı', photo: p.src, credit: p.credit, fy: p.fy, sec: 2.5 };
  const b = m.boards.find((x) => x.puzzle) ?? m.boards[0];
  return b ? blank('konum', { ...boardFields(b), name: 'Yazı', label: corner(a), title: accentTitle(a), source: byline(a), sec: 2.5 }) : { ...c, name: 'Yazı', sec: 2.5 };
}

/** Elle seçilmiş kapak fotoğrafı; olmayan sayıda kapak yazısının ilk fotoğrafı kullanılır. `x`, `w`: açılıştaki kapakta gösterilen dilimin sol kenarı ve eni (fotoğrafın enine oranı, üstten başlar); `at`: slaytta biçime göre kadraj. */
export type CoverPhoto = { photo: string; x: number; w: number; at: Record<Shape, { fx: number; zoom: number }> };
const tall = { fx: 0.74, zoom: 2.25 }; // etiket gözün üstüne gelmesin
export const COVERS: Record<number, CoverPhoto> = { 2: { photo: 'images/dunya-fide-sindarov.jpg', x: 0.5, w: 0.405, at: { post: { fx: 0.84, zoom: 2.17 }, story: tall, reel: tall, wide: { fx: 0.67, zoom: 1.65 } } } };

const MOST = 20; // karusel sınırı
export function issueSlides(e: IssueEntry, m: IssueMaterial, f: Format): Slide[] {
  const s = e.whole; const up = s.upcoming; const tag = `SAYI ${s.no}`; const own = COVERS[s.no]; const p = (own && m.photos.find((x) => x.src === own.photo)) || m.photos[0]; const cut = own && p?.src === own.photo;
  const cover = blank('kapak', { label: up ? 'YAKINDA' : 'YENİ SAYI', title: `Satranç vs.\n*Sayı ${s.no}*`, source: s.period.toLocaleUpperCase('tr'), photo: p?.src ?? '', credit: p?.credit ?? '', fy: p?.fy ?? 0.5, sec: 3, ...(cut ? { ...own.at[FORMAT[f].shape], fy: 0, off: { credit: true } } : {}) });
  const list = blank('liste', { label: tag, title: up ? 'Gelecek *sayıda*' : 'Bu *sayıda*', body: ordered(s).map((a) => `${name(a)} | ${a.author}`).join('\n'), sec: 5 });
  const end = blank('kapanis', { label: tag, title: up ? 'Çok yakında\nSatranç *vs*’de.' : 'Sayının tamamı\nSatranç *vs*’de.', body: `${s.items.length} yazı`, source: s.period.toLocaleUpperCase('tr'), button: up ? 'TAKİPTE KALIN' : 'BAĞLANTI BİYOGRAFİDE', sec: 3 });
  const each = m.parts.map((x, i) => partSlide(x, i === 0 && x.m.photos[0]?.src === p?.src));
  if (f === 'xpost') return [cover, list, ...each.slice(0, 2)];
  if (FORMAT[f].shape === 'story') return [cover, list, ...each.slice(0, 3)];
  if (FORMAT[f].video) return [cover, ...each.slice(0, MOST - 3), list, end];
  return [cover, list, ...each.slice(0, MOST - 3), end];
}

/** X metni: sayı, sığdığı kadar yazı adı, bağlantı. */
function issueCaptionX(s: Issue): string {
  const all = ordered(s).map((a) => `– ${name(a)}`); const head = `Satranç vs. · Sayı ${s.no}${s.upcoming ? ' hazırlanıyor' : ' yayında'}.`;
  for (let k = all.length; ; k--) {
    const more = all.length - k; const list = [...all.slice(0, k), ...(more && k ? [`… ve ${more} yazı daha`] : [])];
    const t = [head, k ? `${s.upcoming ? 'Gelecek sayıda' : 'Bu sayıda'}:\n${list.join('\n')}` : `${all.length} yazı`, SITE].join('\n\n'); if (!k || xLength(t) <= X_MAX) return t;
  }
}
export function issueCaption(e: IssueEntry, slides: Slide[], m: IssueMaterial, p: Platform = 'instagram'): string {
  if (p === 'x') return issueCaptionX(e.whole);
  const s = e.whole; const used = new Set(slides.filter((x) => (x.kind === 'kapak' || x.kind === 'fotograf') && x.photo).map((x) => x.photo));
  // Açıklama 2200 karakterle sınırlı: künyenin kısa hali (konu + fotoğrafçı ve lisans).
  const pics = m.photos.filter((p) => used.has(p.src) && p.credit).map((p) => { const what = p.caption.split(' · ')[0]; return `– ${[p.credit.startsWith(what) ? '' : what, p.credit].filter(Boolean).join(' · ')}`; });
  return [
    `Satranç vs. · Sayı ${s.no}\n${s.period}`,
    `${s.upcoming ? 'Gelecek sayıda' : 'Bu sayıda'}:\n${ordered(s).map((a) => `– ${name(a)} (${a.author})`).join('\n')}`,
    p === 'facebook' ? `${s.upcoming ? 'Çok yakında' : 'Sayının tamamı'}: ${SITE}` : s.upcoming ? 'Çok yakında satrancvs.com’da.' : 'Sayının tamamı: biyografideki bağlantıda (satrancvs.com)',
    pics.length ? `Görseller:\n${pics.join('\n')}` : '', '#satranç #satrançvs #chess #satrançdergisi',
  ].filter(Boolean).join('\n\n');
}

const AUTO: Record<Format, (a: Entry, m: Material) => Slide[]> = { post: autoSlides, story: autoStory, reel: autoReel, xpost: autoX, xvideo: autoReel, fbpost: autoSlides, fbstory: autoStory, fbreel: autoReel };
const hasParts = (m: Material): m is IssueMaterial => 'parts' in m;
/** Yazı ya da sayı için hazır slaytlar ve gönderi açıklaması. */
export const slidesFor = (a: Entry, m: Material, f: Format): Slide[] => forPlatform(isIssue(a) && hasParts(m) ? issueSlides(a, m, f) : AUTO[f](a, m), FORMAT[f].platform);
export const captionFor = (a: Entry, slides: Slide[], m: Material, p: Platform = 'instagram'): string => (isIssue(a) && hasParts(m) ? issueCaption(a, slides, m, p) : caption(a, slides, m, p));
export const partsOf = (m: Material): Part[] => (hasParts(m) ? m.parts : []);
