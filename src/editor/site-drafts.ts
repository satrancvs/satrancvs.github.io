// Sitedeki yazılar (yayınlanmamış = articles.json'da `unlisted`/`draft`, ve yayındakiler): editörde sol panelde listelenir, tıklayınca yerel bir kopya olarak açılır.
import data from '../data/articles.json';
import type { Meta, State } from './store';

type Entry = { id: string; slug: string; title: string; dek?: string; excerpt?: string; author?: string; translator?: string; cat?: string; date?: string; unlisted?: boolean; draft?: boolean };
// Gövdeler yalnızca açılınca yüklenir (ayrı parçalar).
const FILES = import.meta.glob('../content/**/*.md', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
// Dosya adı id'den farklı olanlar (bkz. src/data/articles.ts); kitap bölümleri adresten bulunur.
const NAME: Record<string, string> = {
  kapak: 'mar-del-plata-1982', mugla: 'amman-mugla', zebra: 'zebralar-icin-satranc', karlsruhe: 'karlsruhe-ve-yol-ayrimlari', atfil: 'at-ve-fil', aronian: 'aronian-caro-kann', palavan: 'selim-palavan', giris: 'ilk-sayi-ilk-hamle', 'ilk-adim': 'satranca-ilk-adim/index',
  gomori: 'eugen-gomori', muntehe: 'muntehe-mansubeleri', dergiler: 'eski-dergiler', philidor: 'buyuk-philidor', psikoloji: 'satranc-mucadelesinde-psikoloji' };
const fileOf = (a: { id: string; slug: string }) => { const b = a.slug.match(/^satranca-ilk-adim\/(.+)$/)?.[1]; return `../content/${b ? `satranca-ilk-adim/${b}` : NAME[a.id] ?? a.id}.md`; };

export type SiteDraft = { id: string; title: string; group: string; file: string; meta: Meta };
export const SITE_DRAFTS_ROOT = 'site-drafts-root';
export const SITE_DRAFTS_NAME = 'Site taslakları';
export const SITE_PUBLISHED_ROOT = 'site-published-root';
const PUBLISHED_GROUP = 'Yayındaki yazılar';
const groupOf = (a: Entry) => (a.slug.startsWith('taslak/') ? 'Taslaklar' : a.slug.startsWith('satranca-ilk-adim/') ? 'Satranca ilk adım (kitap bölümleri)' : 'Diğer');
const order = ['Taslaklar', 'Satranca ilk adım (kitap bölümleri)', 'Diğer'];

const hidden = (a: Entry) => !!(a.unlisted || a.draft);
const listOf = (want: (a: Entry) => boolean): SiteDraft[] => (data as Entry[])
  .filter((a) => want(a) && fileOf(a) in FILES)
  .map((a) => ({
    id: a.id, title: a.title, group: hidden(a) ? groupOf(a) : PUBLISHED_GROUP, file: fileOf(a),
    meta: { title: a.title, dek: a.dek ?? a.excerpt, author: a.author, translator: a.translator, cat: a.cat, date: a.date, slug: a.slug },
  }));

export const siteDrafts: SiteDraft[] = listOf(hidden)
  .sort((x, y) => order.indexOf(x.group) - order.indexOf(y.group));

export const sitePublished: SiteDraft[] = listOf((a) => !hidden(a));

/** Kopyanın konacağı klasör ve dosya adı. Yayındaki yazı `src/content`'teki dosyasının adını alır: İndir ile gelen dosya doğrudan onun yerine konabilir. */
export const copyTarget = (d: SiteDraft) => {
  const slug = d.meta.slug?.replace(/^.*\//, '') || d.id;
  if (d.group !== PUBLISHED_GROUP) return { root: SITE_DRAFTS_ROOT, folder: SITE_DRAFTS_NAME, name: `${slug}.md` };
  const base = d.file.replace(/^.*\//, '');
  return { root: SITE_PUBLISHED_ROOT, folder: PUBLISHED_GROUP, name: base === 'index.md' ? `${slug}.md` : base };
};

/** Dek'i hiç gelmemiş eski kopyaları (site kopyası ya da aynı başlıklı dosya) sitedeki dek'le tamamlar; elle silinen dek ('') olduğu gibi kalır. Editör açılırken çalışır. */
export const fillDeks = (s: State): State => {
  const all = [...siteDrafts, ...sitePublished];
  return { ...s, nodes: s.nodes.map((n) => {
    if (n.type !== 'file' || n.meta?.dek !== undefined) return n;
    const dek = all.find((d) => (n.draftId ? d.id === n.draftId : !!n.meta?.title && d.title === n.meta.title))?.meta.dek;
    return dek ? { ...n, meta: { ...n.meta, dek }, updatedAt: Date.now() } : n;
  }) };
};

/** Yayındaki yazının depodaki dosyası (editörden yayınlama); yayında değilse null. */
export const publishPath = (draftId?: string): string | null => { const d = sitePublished.find((x) => x.id === draftId); return d ? d.file.replace('../content/', 'src/content/') : null; };

/** Taslak olarak kaydedilecek dosya: sitedeki taslağın kendisi ya da (`fresh`) `newId` adıyla yeni bir yazı. Yayındaki yazıda null.
 *  Az önce kaydedilmiş taslak bu paketin listesinde henüz yoktur (site yeniden derlenip sayfa yenilenince gelir): adı id'sidir. */
export const draftPath = (draftId: string | undefined, newId: string): { id: string; path: string; fresh: boolean } | null => {
  if (publishPath(draftId)) return null; const d = siteDrafts.find((x) => x.id === draftId); const id = draftId ?? newId;
  return id ? { id, path: d ? d.file.replace('../content/', 'src/content/') : `src/content/${id}.md`, fresh: !draftId } : null;
};

/** `check-games.allow.json`'daki dosya adı (`src/content`'e göre): sitede izin verilmiş notlar kopyada da hata sayılmasın. */
export const contentName = (draftId?: string) => [...siteDrafts, ...sitePublished].find((x) => x.id === draftId)?.file.replace('../content/', '');

export const loadDraft = (d: SiteDraft): Promise<string> => FILES[d.file]();

/** Paylaşım stüdyosu (`/studyo/`): yayındaki ya da taslak herhangi bir yazının gövdesi (gövdesi yoksa boş). */
export const loadBody = async (a: { id: string; slug: string }): Promise<string> => (await FILES[fileOf(a)]?.()) ?? '';
