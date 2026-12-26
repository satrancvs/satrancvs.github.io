// Yazı dosyaları ve klasörleri tarayıcıda (IndexedDB) tutulur. Tek bir ağaç nesnesi, otomatik kayıt.
import { get, set } from 'idb-keyval';

import type { Cmt } from './comments-core';
export type Meta = { title?: string; dek?: string; author?: string; translator?: string; cat?: string; date?: string; slug?: string; comments?: Cmt[] };
import type { Remote, Tomb } from './shared-core';
import type { SiteBase } from './publish-core';
export type FNode = { id: string; parentId: string | null; type: 'folder' | 'file'; name: string; content: string; updatedAt: number; meta?: Meta; remote?: Remote; draftId?: string; site?: SiteBase };
export type State = { nodes: FNode[]; openId: string | null; sharedDeleted?: Tomb[] };

const KEY = 'sv-editor-tree-v1';
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const SAMPLE = `Bu bir örnek yazıdır. Soldaki ağaçtan yeni dosya ve klasör oluşturabilirsiniz.

### İlk bölüm

Metni Markdown ile yazın; ==vurgu== ve **kalın** çalışır. Aşağıda bir diyagram ve bir oyun var.

[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]

[Event "Örnek"]
[Site "Satranç vs."]
[Date "2026.01.01"]
[White "Beyaz Oyuncu"]
[Black "Siyah Oyuncu"]
[Result "*"]

1. e4 e5 2. Nf3 { Klasik hamle. [D] } 2... Nc6 ( 2... Nf6 { Rus Savunması. } ) 3. Bb5 *
`;

export function initialState(): State {
  const id = uid();
  return { nodes: [{ id, parentId: null, type: 'file', name: 'Yeni yazı.md', content: SAMPLE, updatedAt: Date.now() }], openId: id };
}

export async function loadState(): Promise<State> {
  try {
    const s = (await get(KEY)) as State | undefined;
    if (s && Array.isArray(s.nodes) && s.nodes.length) return s;
  } catch { /* depolama kapalı */ }
  return initialState();
}

export async function saveState(s: State) {
  try { await set(KEY, s); } catch { /* sessizce geç: durum çubuğu “kaydedilemedi” gösterir */ throw new Error('save'); }
}

export const childrenOf = (nodes: FNode[], parentId: string | null) =>
  nodes.filter((n) => n.parentId === parentId).sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'tr') : a.type === 'folder' ? -1 : 1));

export function pathOf(nodes: FNode[], n: FNode): string {
  const parts = [n.name];
  let p = n.parentId;
  while (p) { const x = nodes.find((y) => y.id === p); if (!x) break; parts.unshift(x.name); p = x.parentId; }
  return parts.join('/');
}

export function descendants(nodes: FNode[], id: string): string[] {
  const out = [id];
  nodes.filter((n) => n.parentId === id).forEach((c) => out.push(...descendants(nodes, c.id)));
  return out;
}
