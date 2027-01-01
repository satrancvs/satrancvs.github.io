import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'path';
import { reactHmrGuard } from './plugins/react-hmr-guard';
import { toTypography } from './src/lib/curly.js';
import { proseBlocks, blocksHtml, wrap, jsonLd, articleLd, siteLd, rssFeed, periodStart, esc as escHtml } from './src/lib/prerender.js';

function ensureBuildOutDir() {
  let outDir = path.resolve(__dirname, 'dist');

  return {
    name: 'ensure-build-out-dir',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      fs.mkdirSync(outDir, { recursive: true });
    },
  };
}

const SITE_URL = 'https://satrancvs.com';

// Sitemap `lastmod`: dosyaya dokunan son commit'in günü (YYYY-MM-DD). Git yoksa ya da depo sığ klonsa (her dosya son commit'in tarihini alırdı) hiçbir tarih yazılmaz;
// deploy iş akışı bu yüzden tam geçmişi çeker (`fetch-depth: 0`).
const git = (...args: string[]) => execFileSync('git', args, { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
let shallow = true;
try { shallow = git('rev-parse', '--is-shallow-repository') !== 'false'; } catch { /* git yok */ }
const lastModified = (file: string): string | undefined => {
  if (shallow) return undefined;
  try { return git('log', '-1', '--format=%cs', '--', file) || undefined; } catch { return undefined; }
};

// Dosya adı id'den farklı olan yazıların gövde dosyaları (src/content altında); diğerleri `<id>.md`.
const BODY_FILE: Record<string, string> = {
  kapak: 'mar-del-plata-1982', mugla: 'amman-mugla', zebra: 'zebralar-icin-satranc', atfil: 'at-ve-fil', aronian: 'aronian-caro-kann',
  palavan: 'selim-palavan', giris: 'ilk-sayi-ilk-hamle', karlsruhe: 'karlsruhe-ve-yol-ayrimlari', 'ilk-adim': 'satranca-ilk-adim/index',
};
const bodyPath = (id: string) => path.resolve(__dirname, 'src/content', `${BODY_FILE[id] ?? id}.md`);
const readBody = (id: string) => {
  const f = bodyPath(id);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
};

// Her yazı için dist/<slug>/index.html üretir (yazıya özel başlık, açıklama ve paylaşım
// etiketleriyle) ve sitemap.xml'i yazı adresleriyle birlikte oluşturur.
function articlePages() {
  let outDir = path.resolve(__dirname, 'dist');
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const setMeta = (html: string, attr: string, key: string, value: string) =>
    html.replace(new RegExp(`(<meta[^>]*${attr}="${key}"[^>]*content=")[^"]*(")`), `$1${esc(value)}$2`);
  return {
    name: 'article-pages',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle: {
      order: 'post' as const,
      handler() {
        const articles = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'src/data/articles.json'), 'utf8')).filter((a: { draft?: boolean }) => !a.draft);
        const template = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
        const urls: { loc: string; lastmod?: string }[] = [];
        const feedItems: { title: string; url: string; description?: string; html: string; date?: Date; author?: string; category?: string; order: number }[] = [];
        for (const a of articles) {
          const hasOgImg = (id: string) => fs.existsSync(path.resolve(__dirname, 'public/og', `${id}.jpg`));
          const url = `${SITE_URL}/${a.slug}/`;
          const title = `${toTypography(a.title)} — Satranç vs.`;
          // Özeti (excerpt/dek) olmayan yazıda sitenin genel açıklaması kalır.
          const descRaw = a.excerpt ?? a.dek;
          let html = template.replace(/<title[^>]*>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
          if (descRaw) {
            const desc = toTypography(descRaw.replace(/[*_]/g, ''));
            html = setMeta(html, 'name', 'description', desc);
            html = setMeta(html, 'property', 'og:description', desc);
            html = setMeta(html, 'name', 'twitter:description', desc);
          }
          html = setMeta(html, 'property', 'og:title', title);
          html = setMeta(html, 'property', 'og:type', 'article');
          html = setMeta(html, 'name', 'twitter:title', title);
          // Kare fotoğraflı (200 px) yazılar küçük kartta kalır; varsayılan geniş görsel (1200 × 630) şablondaki summary_large_image'ı kullanır.
          if (hasOgImg(a.id)) html = html.replace('content="summary_large_image"', 'content="summary"');
          const extra = a.unlisted ? ['<meta name="robots" content="noindex, nofollow" />'] : [`<link rel="canonical" href="${url}" />`, `<meta property="og:url" content="${url}" />`];
          // Paylaşım görseli (kompakt kart): yazıdan kare fotoğraf (public/og/<id>.jpg, scripts/make-og.py), yoksa ortalanmış logo (og-logo.png; Facebook kareyi geniş karta kırparsa logo kesilmesin).
          const hasOg = hasOgImg(a.id);
          const img = `${SITE_URL}${hasOg ? `/og/${a.id}.jpg` : '/og-default.png'}`;
          const [iw, ih] = hasOg ? [200, 200] : [1200, 630];
          extra.push(`<meta property="og:image:width" content="${iw}" />`, `<meta property="og:image:height" content="${ih}" />`);
          extra.push(`<meta property="og:image" content="${img}" />`, `<meta name="twitter:image" content="${img}" />`);
          // Ana sayfa şablonundaki adres/görsel etiketlerini yazıya özel olanlarla değiştir (çift etiket olmasın).
          html = html.replace(/\s*<(meta property="og:(url|image(:\w+)?)"|meta name="twitter:image"|link rel="canonical")[^>]*>/g, '');
          if (!a.unlisted) {
            const plainDesc = descRaw ? toTypography(descRaw.replace(/[*_]/g, '')) : undefined;
            extra.push(jsonLd(articleLd({ site: SITE_URL, url, title: toTypography(a.title), description: plainDesc, author: a.author, image: img, date: a.date, section: a.cat })));
          }
          html = html.replace('</head>', `    ${extra.join('\n    ')}\n  </head>`);
          if (!a.unlisted) {
            const byline = [a.author, a.translator && `Türkçesi: ${a.translator}`, a.date].filter(Boolean).join(' · ');
            const body = blocksHtml(proseBlocks(readBody(a.id)));
            html = html.replace('<div id="root"></div>', `<div id="root">${wrap(`<article><h1>${escHtml(toTypography(a.title))}</h1>${a.dek ? `<p>${escHtml(toTypography(a.dek.replace(/[*_]/g, '')))}</p>` : ''}<p>${escHtml(byline)}</p>\n${body}</article>`)}</div>`);
          }
          const dir = path.join(outDir, a.slug);
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, 'index.html'), html);
          if (!a.unlisted) {
            const ps = periodStart(a.date);
            feedItems.push({ title: toTypography(a.title), url, description: descRaw ? toTypography(descRaw.replace(/[*_]/g, '')) : undefined, html: blocksHtml(proseBlocks(readBody(a.id))), date: ps ? new Date(`${ps}-01T00:00:00Z`) : undefined, author: a.author, category: a.cat, order: feedItems.length });
          }
          if (!a.unlisted) urls.push({ loc: url, lastmod: lastModified(bodyPath(a.id)) });
          // Eski adresler (`oldSlugs`): yeni adrese yönlendiren küçük bir sayfa (arama motorları için canonical, tarayıcı için refresh + script).
          for (const old of a.oldSlugs ?? []) {
            const oldDir = path.join(outDir, old);
            fs.mkdirSync(oldDir, { recursive: true });
            fs.writeFileSync(path.join(oldDir, 'index.html'), `<!doctype html>\n<html lang="tr"><head><meta charset="utf-8" /><title>${esc(title)}</title><link rel="canonical" href="${url}" /><meta http-equiv="refresh" content="0; url=/${a.slug}/" /><meta name="robots" content="noindex" /><script>location.replace(${JSON.stringify(`/${a.slug}/`)} + location.hash);</script></head><body><a href="${url}">${esc(title)}</a></body></html>\n`);
          }
        }
        // Ana sayfa: yazı listesi (düz bağlantılar) + Organization/WebSite JSON-LD. 404.html önce, değişmemiş şablondan yazılır.
        fs.writeFileSync(path.join(outDir, '404.html'), template);
        const siteDesc = (template.match(/name="description" content="([^"]*)"/) ?? [])[1] ?? '';
        const list = articles.filter((a: { unlisted?: boolean }) => !a.unlisted).map((a: { slug: string; title: string; excerpt?: string; dek?: string; author: string }) => `<li><a href="/${a.slug}/">${escHtml(toTypography(a.title))}</a> — ${escHtml(a.author)}${a.excerpt ?? a.dek ? `<br>${escHtml(toTypography((a.excerpt ?? a.dek).replace(/[*_]/g, '')))}` : ''}</li>`).join('\n');
        let home = template.replace('</head>', `    ${jsonLd(siteLd({ site: SITE_URL, description: siteDesc, logo: `${SITE_URL}/og-logo.png` }))}\n  </head>`);
        home = home.replace('<div id="root"></div>', `<div id="root">${wrap(`<h1>Satranç vs.</h1><p>${escHtml(siteDesc)}</p><ul>\n${list}\n</ul>`)}</div>`);
        fs.writeFileSync(path.join(outDir, 'index.html'), home);
        // Ana sayfa: listelenen yazıların en yeni tarihi.
        const newest = urls.map((u) => u.lastmod).filter(Boolean).sort().pop();
        urls.unshift({ loc: `${SITE_URL}/`, lastmod: newest });
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
        fs.writeFileSync(path.join(outDir, 'sitemap.xml'), xml);
        // RSS: yeni sayı üstte (dönem başlangıcı, sonra articles.json sırası).
        feedItems.sort((x, y) => (y.date?.getTime() ?? 0) - (x.date?.getTime() ?? 0) || x.order - y.order);
        fs.writeFileSync(path.join(outDir, 'feed.xml'), rssFeed({ site: SITE_URL, title: 'Satranç vs.', description: siteDesc, items: feedItems, updated: newest ? new Date(newest) : undefined }));
      },
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(() => {
  return {
    base: '/',
    plugins: [
      reactHmrGuard(),
      react(),
      ensureBuildOutDir(),
      articlePages(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      host: '0.0.0.0', // Listen on all network interfaces.
      port: parseInt(process.env.VITE_PORT || '3000'),
      watch: { usePolling: true, interval: 600 },
    },
    build: {
      rollupOptions: {
        // İkinci sayfa: yazı editörü (dist/editor/index.html → satrancvs.com/editor/). Ana siteden bağlantı verilmez, noindex.
        input: { main: path.resolve(__dirname, 'index.html'), editor: path.resolve(__dirname, 'editor/index.html'), editorPreview: path.resolve(__dirname, 'editor/preview.html'), studio: path.resolve(__dirname, 'studyo/index.html') },
        output: {
          manualChunks: {
            // Vendor chunks
            'react-vendor': ['react', 'react-dom'],
            'router-vendor': ['react-router-dom'],
            'ui-vendor': [
              '@radix-ui/react-accordion',
              '@radix-ui/react-alert-dialog',
              '@radix-ui/react-aspect-ratio',
              '@radix-ui/react-avatar',
              '@radix-ui/react-checkbox',
              '@radix-ui/react-collapsible',
              '@radix-ui/react-context-menu',
              '@radix-ui/react-dialog',
              '@radix-ui/react-dropdown-menu',
              '@radix-ui/react-hover-card',
              '@radix-ui/react-label',
              '@radix-ui/react-menubar',
              '@radix-ui/react-navigation-menu',
              '@radix-ui/react-popover',
              '@radix-ui/react-progress',
              '@radix-ui/react-radio-group',
              '@radix-ui/react-scroll-area',
              '@radix-ui/react-select',
              '@radix-ui/react-separator',
              '@radix-ui/react-slider',
              '@radix-ui/react-slot',
              '@radix-ui/react-switch',
              '@radix-ui/react-tabs',
              '@radix-ui/react-toast',
              '@radix-ui/react-toggle',
              '@radix-ui/react-toggle-group',
              '@radix-ui/react-tooltip',
            ],
            'form-vendor': ['react-hook-form', '@hookform/resolvers', 'zod'],
            'utils-vendor': [
              'axios',
              'clsx',
              'tailwind-merge',
              'class-variance-authority',
              'date-fns',
              'lucide-react',
            ],
            'query-vendor': ['@tanstack/react-query'],
          },
        },
      },
      chunkSizeWarningLimit: 1000,
    },
  };
});
