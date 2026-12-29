// Google Docs bağlantısından yazı alma. Google, “bağlantıya sahip olan herkes” ile paylaşılan belgenin HTML çıktısını tarayıcıya verir (CORS açık, oturum ve anahtar gerekmez).
import { exportUrl, parseDocUrl, toMarkdown, type Block, type Imported, type Run } from './gdocs-core.ts';
import { slugify } from './export';

export type Photo = { file: string; data: Uint8Array };
export type Doc = Imported & { name: string; photos: Photo[]; lost: number; comments: number };
export class GDocError extends Error {}

const styleOf = (css: Map<string, string>, el: Element) => [...el.classList].map((c) => css.get(c) ?? '').join(';') + ';' + (el.getAttribute('style') ?? '');
const prop = (css: string, name: string) => [...css.matchAll(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'g'))].pop()?.[1].trim() ?? '';
/** Vurgulanmış mı (beyaz, gri ve siyah zemin sayılmaz)? */
const marked = (c: string) => { const m = c.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i); const v = m?.slice(1).map((x) => parseInt(x, 16)) ?? [0]; return Math.max(...v) - Math.min(...v) > 40; };
/** Google'ın yönlendirme adresinin içindeki gerçek adres. */
const realUrl = (h: string) => { try { const u = new URL(h); return u.hostname === 'www.google.com' && u.pathname === '/url' ? u.searchParams.get('q') ?? h : h; } catch { return h; } };

/** Belgenin HTML'ini bloklara ayırır. */
export function readHtml(html: string, name: string): Doc {
  const dom = new DOMParser().parseFromString(html, 'text/html'); const css = new Map<string, string>(); const base = slugify(name) || 'belge';
  for (const m of [...dom.querySelectorAll('style')].map((s) => s.textContent ?? '').join('').matchAll(/\.([\w-]+)\{([^}]*)\}/g)) css.set(m[1], m[2]);
  const blocks: Block[] = []; const photos: Photo[] = []; let lost = 0; let shots = 0; const seen = new Set<string>(); const count = new Map<string, number>();

  const image = (el: Element): Block => {
    const m = (el.getAttribute('src') ?? '').match(/^data:image\/([\w+]+);base64,(.*)$/s); const file = `${base}-${++shots}.${m ? m[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg') : 'jpg'}`;
    if (m) photos.push({ file, data: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) }); else lost++;
    return { kind: 'img', alt: el.getAttribute('alt') || el.getAttribute('title') || '', file };
  };
  const runsOf = (el: Element, pics: Block[]): Run[] => {
    const out: Run[] = [];
    const walk = (n: Node, f: Omit<Run, 't'>) => {
      if (n.nodeType === 3) { if (n.textContent) out.push({ ...f, t: n.textContent }); return; }
      if (!(n instanceof Element)) return; const tag = n.tagName;
      if (/^(P|H[1-6]|LI|TR|TD)$/.test(tag) && out.length && !out[out.length - 1].t.endsWith('\n')) out.push({ t: '\n' }); // hücre içindeki paragraflar
      if (tag === 'BR') { out.push({ ...f, t: '\n' }); return; } if (tag === 'IMG') { pics.push(image(n)); return; }
      const href = tag === 'A' ? n.getAttribute('href') ?? '' : '';
      if (href.startsWith('#cmnt')) { seen.add(href); return; } // belgedeki yorumun işareti
      if (/^#ftnt/.test(href)) { out.push({ sup: true, t: (n.textContent ?? '').replace(/[[\]]/g, '') }); return; }
      const s = styleOf(css, n); const w = prop(s, 'font-weight'); const bg = prop(s, 'background-color');
      const g = { ...f, ...(w ? { b: +w >= 600 || w === 'bold' } : {}), ...(prop(s, 'font-style') ? { i: prop(s, 'font-style') === 'italic' } : {}), ...(bg ? { mark: marked(bg) } : {}), ...(tag === 'SUP' || prop(s, 'vertical-align') === 'super' ? { sup: true } : {}), ...(href ? { href: realUrl(href) } : {}) };
      n.childNodes.forEach((c) => walk(c, g));
    };
    el.childNodes.forEach((c) => walk(c, {})); return out;
  };
  const visit = (el: Element) => {
    const tag = el.tagName; const pics: Block[] = [];
    if (/^H[1-6]$/.test(tag)) blocks.push({ kind: 'h', level: +tag[1], runs: runsOf(el, pics) });
    else if (tag === 'P') {
      const role = el.classList.contains('title') ? 'title' as const : el.classList.contains('subtitle') ? 'subtitle' as const : undefined;
      blocks.push({ kind: 'p', runs: runsOf(el, pics), role, quote: !role && parseFloat(prop(styleOf(css, el), 'margin-left')) >= 30 });
    } else if (tag === 'UL' || tag === 'OL') {
      const cls = [...el.classList].find((c) => c.startsWith('lst-')) ?? ''; const level = +(cls.match(/-(\d+)$/)?.[1] ?? 0); let k = el.classList.contains('start') || !count.has(cls) ? +(el.getAttribute('start') ?? 1) - 1 : count.get(cls)!;
      for (const li of el.children) { if (li.tagName !== 'LI') { visit(li); continue; } blocks.push({ kind: 'li', level, runs: runsOf(li, pics), ...(tag === 'OL' ? { n: ++k } : {}) }); }
      count.set(cls, k);
    } else if (tag === 'TABLE') {
      const rows = [...(el as HTMLTableElement).rows]; const one = rows.length === 1 && rows[0].cells.length === 1;
      if (one) { [...rows[0].cells[0].children].forEach(visit); return; }
      const grid: Run[][][] = rows.map(() => []); // birleşik hücrelerin kapladığı yerler boş kalır
      rows.forEach((r, y) => { let x = 0; for (const c of r.cells) { while (grid[y][x]) x++; const cell = runsOf(c, pics); for (let dy = 0; dy < c.rowSpan && grid[y + dy]; dy++) for (let dx = 0; dx < c.colSpan; dx++) grid[y + dy][x + dx] = dy || dx ? [] : cell; } });
      blocks.push({ kind: 'table', rows: grid.map((r) => Array.from(r, (c) => c ?? [])) });
    } else if (tag === 'HR') blocks.push({ kind: 'hr' });
    else if (tag === 'IMG') pics.push(image(el));
    else if (tag !== 'STYLE' && tag !== 'SCRIPT' && !el.querySelector('a[href^="#cmnt_ref"]')) { if (el.children.length && !/^(A|SPAN)$/.test(tag)) [...el.children].forEach(visit); else if (el.textContent?.trim()) blocks.push({ kind: 'p', runs: runsOf(el, pics) }); }
    blocks.push(...pics);
  };
  [...dom.body.children].forEach(visit);
  return { ...toMarkdown(blocks, name), name, photos, lost, comments: seen.size };
}

export async function fetchDoc(input: string, f: typeof fetch = fetch): Promise<Doc> {
  const d = parseDocUrl(input);
  if (!d) throw new GDocError(/document\/d\/e\//.test(input) ? 'Bu, “Web’de yayınla” bağlantısı. Belgeyi açıkken adres çubuğundaki ya da Paylaş → Bağlantıyı kopyala’daki adresi yapıştırın.' : 'Bu bir Google Docs belgesinin bağlantısına benzemiyor. Örnek: https://docs.google.com/document/d/…');
  let res: Response; const closed = 'Belge alınamadı. Google Docs’ta Paylaş → Genel erişim → “Bağlantıya sahip olan herkes” (Görüntüleyen) seçili olmalı. Seçiliyse internet bağlantınızı denetleyip yeniden deneyin.';
  try { res = await f(exportUrl(d), { credentials: 'omit' }); } catch { throw new GDocError(closed); }
  if (res.status === 404 || res.status === 410) throw new GDocError('Böyle bir belge yok ya da silinmiş. Bağlantıyı denetleyin.');
  if (res.status === 429) throw new GDocError('Google şu an çok istek aldığını söylüyor. Bir dakika sonra yeniden deneyin.');
  if (res.status === 401 || res.status === 403) throw new GDocError(closed);
  if (!res.ok) throw new GDocError(`Google hata döndürdü (${res.status}).`);
  const html = await res.text(); if (!/doc-content|lst-kix|<style type="text\/css">/.test(html)) throw new GDocError(closed); // oturum açma sayfası
  const cd = res.headers.get('content-disposition') ?? ''; let name = ''; try { name = decodeURIComponent(cd.match(/filename\*=UTF-8''([^;]+)/i)?.[1] ?? ''); } catch { /* ad okunamadı */ }
  const doc = readHtml(html, name.replace(/\.html$/i, '').replace(/\.docx?$/i, '')); if (!doc.md && !doc.title) throw new GDocError('Belge boş görünüyor.');
  return doc;
}
