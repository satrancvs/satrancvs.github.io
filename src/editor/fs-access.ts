// Bilgisayardaki bir klasörü açıp kaydetme (File System Access API; Chrome/Edge). Destek yoksa menü öğeleri gizlenir.
import { uid, type FNode } from './store';

export const fsSupported = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
type Dir = { name: string; values(): AsyncIterable<{ kind: 'file' | 'directory'; name: string }>; getFileHandle(n: string, o?: { create: boolean }): Promise<{ getFile(): Promise<File>; createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>; getDirectoryHandle(n: string, o?: { create: boolean }): Promise<Dir> };

export async function openFolder(): Promise<{ handle: Dir; rootId: string; nodes: FNode[] } | null> {
  let handle: Dir;
  try { handle = await (window as never as { showDirectoryPicker: (o: object) => Promise<Dir> }).showDirectoryPicker({ mode: 'readwrite' }); } catch { return null; }
  const nodes: FNode[] = [];
  const rootId = uid();
  nodes.push({ id: rootId, parentId: null, type: 'folder', name: handle.name, content: '', updatedAt: Date.now() });
  const walk = async (dir: Dir, parentId: string) => {
    for await (const e of dir.values()) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      if (e.kind === 'directory') {
        const id = uid();
        nodes.push({ id, parentId, type: 'folder', name: e.name, content: '', updatedAt: Date.now() });
        await walk(await dir.getDirectoryHandle(e.name), id);
      } else if (/\.(md|markdown|txt|pgn)$/i.test(e.name)) {
        const text = await (await (await dir.getFileHandle(e.name)).getFile()).text();
        nodes.push({ id: uid(), parentId, type: 'file', name: e.name, content: text, updatedAt: Date.now() });
      }
    }
  };
  await walk(handle, rootId);
  return { handle, rootId, nodes };
}

export async function saveFolder(handle: Dir, rootId: string, nodes: FNode[]) {
  const write = async (dir: Dir, parentId: string) => {
    for (const n of nodes.filter((x) => x.parentId === parentId)) {
      if (n.type === 'folder') await write(await dir.getDirectoryHandle(n.name, { create: true }), n.id);
      else { const w = await (await dir.getFileHandle(n.name, { create: true })).createWritable(); await w.write(n.content); await w.close(); }
    }
  };
  await write(handle, rootId);
}
