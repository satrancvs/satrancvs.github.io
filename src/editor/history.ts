// Sürüm geçmişi + silinenler (çöp). IndexedDB'de ayrı bir anahtarda tutulur; yalnızca "yazar" sekme yazar.
import { get, set } from 'idb-keyval';
import { addSnapshot, type Snap } from './history-core';
import type { FNode } from './store';

export type TrashItem = { t: number; nodes: FNode[] };
type Store = { files: Record<string, Snap[]>; trash: TrashItem[] };
const KEY = 'sv-editor-history-v1';
const MAX_TRASH = 30;
let cache: Store | null = null;
let timer = 0;

async function load(): Promise<Store> {
  if (!cache) { try { cache = ((await get(KEY)) as Store | undefined) ?? { files: {}, trash: [] }; } catch { cache = { files: {}, trash: [] }; } }
  return cache;
}
const persist = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { if (cache) set(KEY, cache).catch(() => {}); }, 800); };

/** Kayıttan sonra çağrılır: içeriği değişmiş her dosya için (en az 5 dakikada bir) otomatik sürüm. */
export async function recordAuto(nodes: FNode[]) {
  const s = await load();
  let changed = false;
  for (const f of nodes) {
    if (f.type !== 'file' || !f.content.trim()) continue;
    const cur = s.files[f.id] ?? [];
    const next = addSnapshot(cur, { t: Date.now(), content: f.content, meta: f.meta, why: 'auto' });
    if (next !== cur) { s.files[f.id] = next; changed = true; }
  }
  if (changed) persist();
}

export async function snapshot(f: FNode, why: Snap['why']) {
  const s = await load();
  const cur = s.files[f.id] ?? [];
  const next = addSnapshot(cur, { t: Date.now(), content: f.content, meta: f.meta, why });
  if (next !== cur) { s.files[f.id] = next; persist(); }
}

export const historyOf = async (id: string): Promise<Snap[]> => [...((await load()).files[id] ?? [])].reverse();

export async function trashNodes(nodes: FNode[]) {
  const s = await load();
  for (const n of nodes) if (n.type === 'file') { const cur = s.files[n.id] ?? []; s.files[n.id] = addSnapshot(cur, { t: Date.now(), content: n.content, meta: n.meta, why: 'delete' }); }
  s.trash = [{ t: Date.now(), nodes }, ...s.trash].slice(0, MAX_TRASH);
  persist();
}
export const trashList = async (): Promise<TrashItem[]> => [...(await load()).trash];
export async function untrash(t: number) { const s = await load(); s.trash = s.trash.filter((x) => x.t !== t); persist(); }
