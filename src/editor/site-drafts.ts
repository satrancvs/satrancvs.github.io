// Sitede yayınlanmamış yazılar (articles.json'da `unlisted`/`draft`): editörde sol panelde listelenir, tıklayınca yerel bir kopya olarak açılır.
import data from '../data/articles.json';
import type { Meta } from './store';

type Entry = { id: string; slug: string; title: string; dek?: string; author?: string; translator?: string; cat?: string; date?: string; unlisted?: boolean; draft?: boolean };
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
const groupOf = (a: Entry) => (a.slug.startsWith('taslak/') ? 'Taslaklar' : a.slug.startsWith('satranca-ilk-adim/') ? 'Satranca ilk adım (kitap bölümleri)' : 'Diğer');
const order = ['Taslaklar', 'Satranca ilk adım (kitap bölümleri)', 'Diğer'];

export const siteDrafts: SiteDraft[] = (data as Entry[])
  .filter((a) => (a.unlisted || a.draft) && fileOf(a) in FILES)
  .map((a) => ({
    id: a.id, title: a.title, group: groupOf(a), file: fileOf(a),
    meta: { title: a.title, dek: a.dek, author: a.author, translator: a.translator, cat: a.cat, date: a.date, slug: a.slug },
  }))
  .sort((x, y) => order.indexOf(x.group) - order.indexOf(y.group));

export const loadDraft = (d: SiteDraft): Promise<string> => FILES[d.file]();

/** Paylaşım stüdyosu (`/studyo/`): yayındaki ya da taslak herhangi bir yazının gövdesi (gövdesi yoksa boş). */
export const loadBody = async (a: { id: string; slug: string }): Promise<string> => (await FILES[fileOf(a)]?.()) ?? '';
