import { LIST_ORDER } from './list-order';
import { splitChunks } from '@/lib/split-chunks.js';
import { toTypography } from '@/lib/curly';
import data from './articles.json';

export type Article = {
  id: string; slug: string; oldSlugs?: string[]; cat?: string; cats?: string[]; listLabel?: string; listNo?: string; title: string; dek?: string; author: string; authorLang?: string; authorLabel?: string; translator?: string; credit?: { text: string; href: string };
  excerpt?: string; date?: string; photo?: boolean; thumb?: string; thumbAlt?: string; thumbPosition?: string; diagram?: string; diagramAlt?: string; diagramCaption?: string; titleLines?: [string, string]; note?: string; diagramOrientation?: 'white' | 'black'; diagramBadge?: { square: string; glyph: string }; diagramArrow?: { from: string; to: string }; draft?: boolean; unlisted?: boolean; issue?: number; body: string[];
};

// Yazı gövdeleri yalnızca yazı sayfası açılınca yüklenir (ana sayfa yalnızca üst bilgileri ister: paketi küçük kalır).
// Dosya adı id'den farklı olan yazılar burada (id -> src/content altındaki ad); diğerleri `<id>.md`, kitap bölümleri `satranca-ilk-adim/<ad>.md`.
const BODY_FILE: Record<string, string> = {
  kapak: 'mar-del-plata-1982', mugla: 'amman-mugla', zebra: 'zebralar-icin-satranc', karlsruhe: 'karlsruhe-ve-yol-ayrimlari', gomori: 'eugen-gomori',
  atfil: 'at-ve-fil', aronian: 'aronian-caro-kann', palavan: 'selim-palavan', giris: 'ilk-sayi-ilk-hamle', muntehe: 'muntehe-mansubeleri',
  dergiler: 'eski-dergiler', philidor: 'buyuk-philidor', psikoloji: 'satranc-mucadelesinde-psikoloji', 'ilk-adim': 'satranca-ilk-adim/index',
};
const BODIES = import.meta.glob('@/content/**/*.md', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const bodyKey = (a: Article) => `/src/content/${BODY_FILE[a.id] ?? a.slug.match(/^satranca-ilk-adim\/.+$/)?.[0] ?? a.id}.md`;
export const hasChunks = (a: Article) => bodyKey(a) in BODIES;
export const loadChunks = async (a: Article): Promise<string[] | undefined> => { const load = BODIES[bodyKey(a)]; return load ? splitChunks(await load()) : undefined; };

// Makale metinleri/üst bilgileri articles.json'da (build sırasında prerender de bunu okur);
// gövde markdown dosyalarından `loadChunks` ile gelir.
// Başlık, alt başlık, özet ve kısa metinlerde düz tırnaklar kıvrık tırnağa çevrilir (makale gövdesi ArticleBody'de çevrilir).
const typo = (a: Article): Article => ({
  ...a,
  title: toTypography(a.title),
  dek: a.dek && toTypography(a.dek),
  excerpt: a.excerpt && toTypography(a.excerpt),
  body: (a.body ?? []).map(toTypography),
});

export const ARTICLES: Article[] = (data as Article[]).map(typo);

// `draft`: henüz yayımlanmamış yazı. Yalnızca ana sayfadaki "Öne çıkanlar" kartında görünür (tıklanmaz); sayfası, sitemap kaydı, listesi ve
// bildirimi yoktur. Yazı hazır olunca `draft` kaldırılır.
export const PUBLISHED = ARTICLES.filter((a) => !a.draft && !a.unlisted);
// `unlisted`: sayfası var (adresi bilen açar) ama ana sayfada, listede, sekmelerde ve sitemap'te yoktur; arama motorlarına `noindex` verilir (vite.config.ts).
const REACHABLE = ARTICLES.filter((a) => !a.draft);

// Listenin sırası: list-order.ts (stüdyo da kullanır).
const rank = (a: Article) => { const i = LIST_ORDER.indexOf(a.id); return i >= 0 ? i : LIST_ORDER.length + ARTICLES.indexOf(a); };
export const LISTED = [...PUBLISHED].sort((x, y) => rank(x) - rank(y));
// `issue` (articles.json): yazının hangi sayıda göründüğü; yoksa Sayı 1. "Tüm yazılar" listesindeki Sayı 1 / Sayı 2 sekmeleri buna göre süzer.
export const issueOf = (a: Article): number => a.issue ?? 1;

export const articleBySlug = (slug?: string) => REACHABLE.find((a) => a.slug === slug);
// Adresi değişen yazının eski adresi (articles.json `oldSlugs`): ziyaretçi yeni adrese yönlendirilir (Post.tsx), vite.config.ts de dist/<eski>/index.html yönlendirme sayfası yazar.
export const articleByOldSlug = (slug?: string) => REACHABLE.find((a) => slug && a.oldSlugs?.includes(slug));
export const articlePath = (a: Article) => `/${a.slug}/`;

// Bir yazı birden çok köşede görünebilir: `cats` (articles.json) verilmişse hepsi, yoksa `cat`. Etiket olarak köşe adları " · " ile birleştirilir.
export const catsOf = (a: Article): string[] => a.cats ?? (a.cat ? [a.cat] : []);
export const catLabel = (a: Article): string => catsOf(a).join(' · ');
