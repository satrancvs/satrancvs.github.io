import { zipSync, strToU8 } from 'fflate';
import type { FNode, Meta } from './store';

export const slugify = (s: string) =>
  s.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function download(name: string, data: Blob | string, type = 'text/markdown;charset=utf-8') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = type.startsWith('text/markdown') && !/\.(md|markdown)$/i.test(name) ? `${name}.md` : name;
  a.style.display = 'none';
  document.body.appendChild(a);   // bazı tarayıcılar sayfada olmayan bağlantıdan indirirken dosya adını kaybeder
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function articleEntry(file: FNode): { id: string; entry: Record<string, unknown>; name: string } {
  const m: Meta = file.meta ?? {};
  const base = slugify(m.slug || m.title || file.name.replace(/\.md$/i, '')) || 'yeni-yazi';
  const entry: Record<string, unknown> = { id: base, slug: base, cat: m.cat || 'Analizli oyun', title: m.title || file.name.replace(/\.md$/i, ''), dek: m.dek || '', author: m.author || '', date: m.date || '', body: [] };
  if (m.translator) entry.translator = m.translator;
  if (!m.dek) delete entry.dek;
  return { id: base, entry, name: base };
}

/** Siteye aktarma paketi: src/content/<ad>.md + articles.json girdisi + ekleme talimatı. */
export function exportZip(file: FNode) {
  const { id, entry, name } = articleEntry(file);
  const json = JSON.stringify(entry, null, 2);
  const how = `Satranç vs. — yazıyı siteye ekleme

1. ${name}.md dosyasını depodaki src/content/ klasörüne koyun.
2. articles-entry.json içeriğini src/data/articles.json dizisine ekleyin (yeni yazı ilk dört kayıttan biriyse kapakta/“Öne çıkanlar”da görünür; taslak için "unlisted": true ve "slug": "taslak/${name}" kullanın).
3. Başka bir şey gerekmez: src/data/articles.ts, src/content/${name}.md dosyasını articles.json'daki "id" ("${id}") eşleşmesiyle kendisi bulur.
   "Tüm yazılar" listesinde belirli bir yerde görünsün istiyorsanız id'yi src/data/articles.ts içindeki LIST_ORDER dizisine ekleyin (yoksa listenin sonuna eklenir).
4. pnpm check:games && pnpm build && pnpm preview, sonra pnpm check:render (CHROMIUM_PATH=/opt/pw-browsers/chromium).
`;
  const zip = zipSync({ [`src/content/${name}.md`]: strToU8(file.content), 'articles-entry.json': strToU8(json + '\n'), 'NASIL-EKLENIR.txt': strToU8(how) });
  download(`${name}.zip`, new Blob([zip], { type: 'application/zip' }), 'application/zip');
}

export function exportTreeZip(nodes: FNode[]) {
  const files: Record<string, Uint8Array> = {};
  const path = (n: FNode): string => (n.parentId ? `${path(nodes.find((x) => x.id === n.parentId)!)}/${n.name}` : n.name);
  nodes.filter((n) => n.type === 'file').forEach((n) => { files[path(n)] = strToU8(n.content); });
  download('satranc-vs-yazilar.zip', new Blob([zipSync(files)], { type: 'application/zip' }), 'application/zip');
}
