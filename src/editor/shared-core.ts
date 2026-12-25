// Paylaşılan klasör: eşitleme planı (saf işlev; ağ yok). Uzak depo = GitHub'da `editor-files` dalındaki `editor-files/` klasörü.
import type { FNode, Meta } from './store';

export const SHARED_ROOT = 'shared-root';
export const SHARED_NAME = 'Paylaşılan';
export type Remote = { path: string; sha: string; msha?: string; base: string; baseMeta: string };
export type Tomb = { path: string; sha: string; msha?: string };
export type RemoteFile = { path: string; sha: string; msha?: string };

const stable = (v: unknown): unknown => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as object).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, stable(x)])) : v);
/** Üst bilgi (başlık, dek, yorumlar…) karşılaştırma için kararlı metin; boşsa ''. */
export const metaStr = (m?: Meta): string => { const s = m ? JSON.stringify(stable(m)) : ''; return s === '{}' ? '' : s; };

export const underShared = (nodes: FNode[], n: FNode): boolean => { let p = n.parentId; while (p) { if (p === SHARED_ROOT) return true; p = nodes.find((x) => x.id === p)?.parentId ?? null; } return false; };
/** Paylaşılan kökten itibaren yol: `Klasör/Yazı.md`. */
export function sharedPath(nodes: FNode[], n: FNode): string {
  const parts = [n.name]; let p = n.parentId;
  while (p && p !== SHARED_ROOT) { const x = nodes.find((y) => y.id === p); if (!x) break; parts.unshift(x.name); p = x.parentId; }
  return parts.join('/');
}
export const isDirty = (n: FNode, r: Remote) => n.content !== r.base || metaStr(n.meta) !== r.baseMeta;

export type Action =
  | { k: 'pullNew'; path: string; sha: string; msha?: string }
  | { k: 'pullUpdate'; id: string; path: string; sha: string; msha?: string }
  | { k: 'dropLocal'; id: string }
  | { k: 'detach'; id: string }
  | { k: 'push'; id: string; path: string; sha?: string; msha?: string; oldPath?: string; oldSha?: string; oldMsha?: string }
  | { k: 'pushDelete'; path: string; sha: string; msha?: string; id?: string }
  | { k: 'conflict'; id: string; path: string; why: 'both' | 'name' }
  | { k: 'forget'; path: string };

/** Yerel paylaşılan dosyalar ile uzak ağaç arasındaki farktan yapılacak işler. */
export function plan(nodes: FNode[], remote: RemoteFile[], tombs: Tomb[]): Action[] {
  const out: Action[] = [];
  const byPath = new Map(remote.map((r) => [r.path, r]));
  const files = nodes.filter((n) => n.type === 'file');
  const inShared = files.filter((n) => underShared(nodes, n));
  const localByRemotePath = new Map(files.filter((n) => n.remote).map((n) => [n.remote!.path, n]));
  const localCurrent = new Map(inShared.map((n) => [sharedPath(nodes, n), n]));

  // Yerelde silinmiş / paylaşılandan çıkarılmış dosyalar → uzaktan sil (git geçmişinde kalır).
  for (const t of tombs) {
    const r = byPath.get(t.path);
    if (!r) { out.push({ k: 'forget', path: t.path }); continue; }
    out.push({ k: 'pushDelete', path: t.path, sha: r.sha, msha: r.msha });
  }
  for (const n of files) if (n.remote && !underShared(nodes, n)) { const r = byPath.get(n.remote.path); if (r) out.push({ k: 'pushDelete', path: r.path, sha: r.sha, msha: r.msha, id: n.id }); else out.push({ k: 'detach', id: n.id }); }

  const tombPaths = new Set(tombs.map((t) => t.path));
  for (const r of remote) {
    if (tombPaths.has(r.path)) continue;
    const l = localByRemotePath.get(r.path);
    if (!l) {
      const same = localCurrent.get(r.path);
      if (same?.remote) continue;                 // yeniden adlandırılmış yerel dosya bu yolu istiyor: aşağıda çakışma olarak bildirilir
      if (same) out.push({ k: 'conflict', id: same.id, path: r.path, why: 'name' });
      else out.push({ k: 'pullNew', path: r.path, sha: r.sha, msha: r.msha });
      continue;
    }
    if (!underShared(nodes, l)) continue;
    const rm = l.remote!;
    const dirty = isDirty(l, rm), changed = r.sha !== rm.sha || (r.msha ?? '') !== (rm.msha ?? '');
    const cur = sharedPath(nodes, l);
    if (cur !== rm.path) {                       // yeniden adlandırma/taşıma: yeni yola yaz, eskiyi sil
      const clash = byPath.get(cur);
      if (clash || changed) { out.push({ k: 'conflict', id: l.id, path: cur, why: clash ? 'name' : 'both' }); continue; }
      out.push({ k: 'push', id: l.id, path: cur, oldPath: rm.path, oldSha: r.sha, oldMsha: r.msha });
      continue;
    }
    if (!changed) { if (dirty) out.push({ k: 'push', id: l.id, path: cur, sha: r.sha, msha: r.msha }); continue; }
    if (!dirty) out.push({ k: 'pullUpdate', id: l.id, path: r.path, sha: r.sha, msha: r.msha });
    else out.push({ k: 'conflict', id: l.id, path: r.path, why: 'both' });
  }
  for (const n of inShared) {
    if (!n.remote) { if ((n.content.trim() || metaStr(n.meta)) && !byPath.has(sharedPath(nodes, n))) out.push({ k: 'push', id: n.id, path: sharedPath(nodes, n) }); continue; }
    if (!byPath.has(n.remote.path)) out.push(isDirty(n, n.remote) ? { k: 'detach', id: n.id } : { k: 'dropLocal', id: n.id });
  }
  return out;
}

/** Uzak yoldan (`a/b/c.md`) yerel düğümleri kurar: eksik klasörleri ekler, dosyayı döndürür. */
export function ensureFolders(nodes: FNode[], path: string, uid: () => string): { nodes: FNode[]; parentId: string; name: string } {
  const segs = path.split('/'); const name = segs.pop()!;
  let parentId = SHARED_ROOT; const next = [...nodes];
  for (const s of segs) {
    let f = next.find((n) => n.type === 'folder' && n.parentId === parentId && n.name === s);
    if (!f) { f = { id: uid(), parentId, type: 'folder', name: s, content: '', updatedAt: Date.now() }; next.push(f); }
    parentId = f.id;
  }
  return { nodes: next, parentId, name };
}
