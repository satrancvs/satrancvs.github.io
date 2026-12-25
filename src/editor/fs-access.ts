// Bilgisayardaki bir klasörü açıp kaydetme (File System Access API; Chrome/Edge). Destek yoksa menü öğeleri gizlenir.
//
// Güvenlik kuralları (tests/editor-fs.test.js sınar):
//  • Hiçbir dosya ya da klasör SİLİNMEZ; yalnızca oluşturulur/güncellenir.
//  • Diskteki dosya, editörün son bildiği halinden farklıysa (başka program/git değiştirmiş) ÜZERİNE YAZILMAZ: çakışma olarak bildirilir.
//  • Yalnızca değişen dosyalar yazılır. Yazı bilgisi (meta) klasör kökündeki `.sv-editor.json` dosyasındadır, yazı klasörlerini kirletmez.
import { get, set, del } from 'idb-keyval';
import type { FNode, Meta } from './store';

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const fsSupported = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
export const META_FILE = '.sv-editor.json';

export type FileH = { getFile(): Promise<{ text(): Promise<string> }>; createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> };
export type Dir = {
  name: string;
  values(): AsyncIterable<{ kind: 'file' | 'directory'; name: string }>;
  getFileHandle(n: string, o?: { create: boolean }): Promise<FileH>;
  getDirectoryHandle(n: string, o?: { create: boolean }): Promise<Dir>;
  queryPermission?(o: { mode: 'readwrite' }): Promise<string>;
  requestPermission?(o: { mode: 'readwrite' }): Promise<string>;
};

/** Küçük, hızlı, kriptografik olmayan özet (yalnızca "değişti mi" için). */
export function hash(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36) + ':' + s.length;
}

export type Link = { handle: Dir; rootId: string; known: Record<string, string>; metaHash?: string };
const LINK_KEY = 'sv-editor-fslink-v1';
export const saveLink = (l: Link) => set(LINK_KEY, l).catch(() => {});
export const loadLink = async (): Promise<Link | null> => { try { return ((await get(LINK_KEY)) as Link | undefined) ?? null; } catch { return null; } };
export const clearLink = () => del(LINK_KEY).catch(() => {});

export async function permission(h: Dir, ask = false): Promise<boolean> {
  try {
    if (!h.queryPermission) return true;
    if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
    return ask && h.requestPermission ? (await h.requestPermission({ mode: 'readwrite' })) === 'granted' : false;
  } catch { return false; }
}

const relPath = (nodes: FNode[], n: FNode, rootId: string): string => {
  const parts = [n.name];
  let p = n.parentId;
  while (p && p !== rootId) { const x = nodes.find((y) => y.id === p); if (!x) break; parts.unshift(x.name); p = x.parentId; }
  return parts.join('/');
};

async function readText(dir: Dir, name: string): Promise<string | null> {
  try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch { return null; }
}

export async function openFolder(): Promise<{ link: Link; nodes: FNode[] } | null> {
  let handle: Dir;
  try { handle = await (window as never as { showDirectoryPicker: (o: object) => Promise<Dir> }).showDirectoryPicker({ mode: 'readwrite' }); } catch { return null; }
  return readFolder(handle);
}

/** Klasörü okur (editörün ağacını kurar); `known` = diskteki hali. */
export async function readFolder(handle: Dir, rootId = uid()): Promise<{ link: Link; nodes: FNode[] }> {
  const nodes: FNode[] = [{ id: rootId, parentId: null, type: 'folder', name: handle.name, content: '', updatedAt: Date.now() }];
  const known: Record<string, string> = {};
  let metaMap: Record<string, Meta> = {};
  let metaHash: string | undefined;
  const mt = await readText(handle, META_FILE);
  if (mt) { try { metaMap = JSON.parse(mt).files ?? {}; metaHash = hash(mt); } catch { /* bozuk dosya yok sayılır */ } }
  const walk = async (dir: Dir, parentId: string, prefix: string) => {
    for await (const e of dir.values()) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      if (e.kind === 'directory') {
        const id = uid();
        nodes.push({ id, parentId, type: 'folder', name: e.name, content: '', updatedAt: Date.now() });
        await walk(await dir.getDirectoryHandle(e.name), id, `${prefix}${e.name}/`);
      } else if (/\.(md|markdown|txt|pgn)$/i.test(e.name)) {
        const text = (await readText(dir, e.name)) ?? '';
        const id = uid();
        nodes.push({ id, parentId, type: 'file', name: e.name, content: text, updatedAt: Date.now(), meta: metaMap[`${prefix}${e.name}`] });
        known[id] = hash(text);
      }
    }
  };
  await walk(handle, rootId, '');
  return { link: { handle, rootId, known, metaHash }, nodes };
}

export type SyncResult = { written: string[]; conflicts: string[]; conflictIds: string[]; error?: string };

/** Değişen dosyaları (ve meta dosyasını) klasöre yazar. `link.known`/`link.metaHash` güncellenir. */
export async function saveFolder(link: Link, nodes: FNode[]): Promise<SyncResult> {
  const res: SyncResult = { written: [], conflicts: [], conflictIds: [] };
  const inScope = new Set<string>();
  const collect = (pid: string) => nodes.filter((n) => n.parentId === pid).forEach((n) => { inScope.add(n.id); if (n.type === 'folder') collect(n.id); });
  collect(link.rootId);
  const write = async (dir: Dir, parentId: string) => {
    for (const n of nodes.filter((x) => x.parentId === parentId)) {
      if (n.type === 'folder') { await write(await dir.getDirectoryHandle(n.name, { create: true }), n.id); continue; }
      const want = hash(n.content);
      if (link.known[n.id] === want) continue;                      // son bilinen disk haliyle aynı
      const disk = await readText(dir, n.name);
      if (disk !== null) {
        const dh = hash(disk);
        if (dh === want) { link.known[n.id] = want; continue; }       // zaten aynı
        if (link.known[n.id] === undefined || dh !== link.known[n.id]) { res.conflicts.push(relPath(nodes, n, link.rootId)); res.conflictIds.push(n.id); continue; } // diskte başkası değiştirmiş
      }
      const w = await (await dir.getFileHandle(n.name, { create: true })).createWritable();
      await w.write(n.content); await w.close();
      link.known[n.id] = want; res.written.push(relPath(nodes, n, link.rootId));
    }
  };
  try {
    await write(link.handle, link.rootId);
    const files: Record<string, Meta> = {};
    nodes.filter((n) => n.type === 'file' && inScope.has(n.id) && n.meta && Object.keys(n.meta).length).forEach((n) => { files[relPath(nodes, n, link.rootId)] = n.meta!; });
    const json = JSON.stringify({ version: 1, files }, null, 2) + '\n';
    if (Object.keys(files).length || link.metaHash) {
      const h = hash(json);
      if (h !== link.metaHash) {
        const w = await (await link.handle.getFileHandle(META_FILE, { create: true })).createWritable();
        await w.write(json); await w.close(); link.metaHash = h;
      }
    }
  } catch (e) { res.error = String((e as Error)?.message || e); }
  return res;
}
