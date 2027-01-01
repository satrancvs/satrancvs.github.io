// Derleme sırasında (vite.config.ts) her sayfanın HTML'ine yazılan düz metin özeti ve JSON-LD.
// React açılınca #root içeriğini zaten değiştirir; bu metin JS çalıştırmayan tarayıcılar, arama botları ve bağlantı önizlemeleri içindir.
import { splitChunks } from './split-chunks.js';
import { toTypography } from './curly.js';

export const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Satır içi Markdown/HTML'i düz metne indirir.
const inline = (s) =>
  toTypography(
    s
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/==|\*\*|__/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|[.,;:!?)]|$)/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim(),
  );

// Oyun metni, PGN başlığı, FEN, tablo, fotoğraf, ham HTML ve işaret satırlarını atar; düz yazıyı ve ### başlıklarını tutar.
export function proseBlocks(md) {
  const out = [];
  for (const chunk of splitChunks(md)) {
    const c = chunk.trim();
    if (!c || /^(\[|\{|<|\||!\[|\d+\s*\.|\*\*\*|---)/.test(c)) continue;
    const h = c.match(/^#{3,5}\s+(.+)$/m);
    if (h && !c.includes('\n')) {
      out.push({ h: inline(h[1]) });
      continue;
    }
    if (c.includes('\n') && /^\s*[-*]\s|^\s*\d+\.\s/m.test(c)) {
      const items = c.split('\n').map((l) => l.replace(/^\s*([-*]|\d+\.)\s+/, '')).map(inline).filter(Boolean);
      if (items.length) out.push({ ul: items });
      continue;
    }
    if (c.startsWith('>')) {
      const t = inline(c.split('\n').filter((l) => !/\[FEN|\[sağa/.test(l)).map((l) => l.replace(/^>\s?/, '')).join(' '));
      if (t) out.push({ q: t });
      continue;
    }
    const t = inline(c.replace(/\n/g, ' '));
    if (t.length > 1) out.push({ p: t });
  }
  return out;
}

export function blocksHtml(blocks) {
  return blocks
    .map((b) => (b.h ? `<h2>${esc(b.h)}</h2>` : b.ul ? `<ul>${b.ul.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : b.q ? `<blockquote>${esc(b.q)}</blockquote>` : `<p>${esc(b.p)}</p>`))
    .join('\n');
}

const MONTHS = { ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6, temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12 };
// "Ekim–Kasım–Aralık 2026" → "2026-10" (sayının ilk ayı). Belirsizse undefined; uydurma gün yazılmaz.
export function periodStart(date) {
  const m = String(date ?? '').match(/^([^\d–-]+?)(?:[–-].*)?\s(\d{4})$/u);
  const mo = m && MONTHS[m[1].trim().toLocaleLowerCase('tr')];
  return mo ? `${m[2]}-${String(mo).padStart(2, '0')}` : undefined;
}

// Yalnızca gövde içeriğini (makale ya da ana sayfa) saran, ekranda görünmeyen ama metni okunabilir blok.
export const wrap = (inner) =>
  `<div id="prerender" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">${inner}</div>`;

export const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

export function articleLd({ site, url, title, description, author, image, date, section }) {
  const published = periodStart(date);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: title,
        ...(description ? { description } : {}),
        author: { '@type': 'Person', name: author },
        publisher: { '@id': `${site}/#org` },
        mainEntityOfPage: url,
        image,
        inLanguage: 'tr',
        ...(published ? { datePublished: published } : {}),
        ...(section ? { articleSection: section } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Satranç vs.', item: `${site}/` },
          { '@type': 'ListItem', position: 2, name: title, item: url },
        ],
      },
    ],
  };
}

export function siteLd({ site, description, logo }) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${site}/#org`, name: 'Satranç vs.', url: `${site}/`, logo },
      { '@type': 'WebSite', '@id': `${site}/#site`, name: 'Satranç vs.', url: `${site}/`, description, inLanguage: 'tr', publisher: { '@id': `${site}/#org` } },
    ],
  };
}
