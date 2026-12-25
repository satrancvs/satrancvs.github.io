import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { ApiError, META_SUFFIX, deleteFile, ensureBranch, getToken, listRemote, putFile, readBlob } from './shared-api';
import { SHARED_NAME, SHARED_ROOT, ensureFolders, isDirty, metaStr, plan, sharedPath, type Action } from './shared-core';
import { snapshot } from './history';
import { uid, type FNode, type Meta, type State } from './store';

export type Conflict = { id: string; path: string; why: 'both' | 'name' };
export type SharedStatus = { kind: 'idle' | 'syncing' | 'ok' | 'err'; at?: number; detail?: string; unsent: number; conflicts: Conflict[]; hasToken: boolean };

const parseMeta = (s: string | undefined): Meta | undefined => { if (!s) return undefined; try { return JSON.parse(s) as Meta; } catch { return undefined; } };
const rootNode = (): FNode => ({ id: SHARED_ROOT, parentId: null, type: 'folder', name: SHARED_NAME, content: '', updatedAt: Date.now() });

/** Paylaşılan klasörün GitHub ile eşitlenmesi: açılışta, 3 sn sessizlikten sonra, düzenli aralıkla ve pencereye dönünce. */
export function useShared(stRef: MutableRefObject<State | null>, setSt: Dispatch<SetStateAction<State | null>>, writer: boolean, ready: boolean) {
  const [status, setStatus] = useState<SharedStatus>({ kind: 'idle', unsent: 0, conflicts: [], hasToken: !!getToken() });
  const running = useRef(false), again = useRef(false);
  const mut = useCallback((fn: (s: State) => State) => setSt((s) => (s ? fn(s) : s)), [setSt]);

  const sync = useCallback(async () => {
    if (running.current) { again.current = true; return; }
    if (!stRef.current) return;
    running.current = true;
    const hasToken = !!getToken();
    setStatus((p) => ({ ...p, kind: 'syncing', hasToken }));
    let detail = '', retry = false;
    try {
      if (!stRef.current.nodes.some((n) => n.id === SHARED_ROOT)) mut((s) => (s.nodes.some((n) => n.id === SHARED_ROOT) ? s : { ...s, nodes: [rootNode(), ...s.nodes] }));
      const { files, exists } = await listRemote();
      const cur = stRef.current!;
      const actions = plan(cur.nodes, files, cur.sharedDeleted ?? []);
      const conflicts: Conflict[] = [];
      let unsent = 0;

      for (const a of actions) {
        if (a.k === 'conflict') conflicts.push({ id: a.id, path: a.path, why: a.why });
        else if (a.k === 'forget') mut((s) => ({ ...s, sharedDeleted: (s.sharedDeleted ?? []).filter((t) => t.path !== a.path) }));
        else if (a.k === 'detach') mut((s) => ({ ...s, nodes: s.nodes.map((n) => (n.id === a.id ? { ...n, remote: undefined } : n)) }));
        else if (a.k === 'dropLocal') mut((s) => {
          const nodes = s.nodes.filter((n) => !(n.id === a.id && n.remote && !isDirty(n, n.remote)));
          return { ...s, nodes, openId: s.openId === a.id ? nodes.find((n) => n.type === 'file')?.id ?? null : s.openId };
        });
        else if (a.k === 'pullNew' || a.k === 'pullUpdate') {
          const content = await readBlob(a.sha);
          const ms = a.msha ? await readBlob(a.msha) : '';
          mut((s) => {
            if (a.k === 'pullUpdate') {
              const n = s.nodes.find((x) => x.id === a.id);
              if (!n?.remote || isDirty(n, n.remote)) return s;                     // bu arada yerelde değişmiş: sonraki turda çakışma olarak görünür
              return { ...s, nodes: s.nodes.map((x) => (x.id === a.id ? { ...x, content, meta: parseMeta(ms), updatedAt: Date.now(), remote: { path: a.path, sha: a.sha, msha: a.msha, base: content, baseMeta: metaStr(parseMeta(ms)) } } : x)) };
            }
            if (s.nodes.some((x) => x.remote?.path === a.path)) return s;
            const e = ensureFolders(s.nodes, a.path, uid);
            const meta = parseMeta(ms);
            return { ...s, nodes: [...e.nodes, { id: uid(), parentId: e.parentId, type: 'file', name: e.name, content, meta, updatedAt: Date.now(), remote: { path: a.path, sha: a.sha, msha: a.msha, base: content, baseMeta: metaStr(meta) } }] };
          });
        }
      }

      const sends = actions.filter((a): a is Extract<Action, { k: 'push' | 'pushDelete' }> => a.k === 'push' || a.k === 'pushDelete');
      if (sends.length && !hasToken) unsent = sends.length;
      else if (sends.length) {
        if (!exists) await ensureBranch();
        for (const a of sends) {
          try {
            if (a.k === 'pushDelete') {
              await deleteFile(a.path, a.sha);
              if (a.msha) await deleteFile(a.path + META_SUFFIX, a.msha);
              mut((s) => ({ ...s, sharedDeleted: (s.sharedDeleted ?? []).filter((t) => t.path !== a.path), nodes: s.nodes.map((n) => (n.id === a.id ? { ...n, remote: undefined } : n)) }));
              continue;
            }
            const n = stRef.current!.nodes.find((x) => x.id === a.id);
            if (!n) continue;
            const content = n.content, ms = metaStr(n.meta), r = n.remote, samePath = !a.oldPath;
            let sha = r && samePath ? r.sha : undefined, msha = r && samePath ? r.msha : undefined;
            if (a.sha) sha = a.sha;
            if (a.msha !== undefined) msha = a.msha;
            if (!(r && samePath && content === r.base)) sha = await putFile(a.path, content, samePath ? a.sha : undefined);
            if (ms && !(r && samePath && ms === r.baseMeta)) msha = await putFile(a.path + META_SUFFIX, ms, samePath ? a.msha : undefined);
            else if (!ms && msha && samePath) { await deleteFile(a.path + META_SUFFIX, msha); msha = undefined; }
            if (a.oldPath) { await deleteFile(a.oldPath, a.oldSha!); if (a.oldMsha) await deleteFile(a.oldPath + META_SUFFIX, a.oldMsha); }
            mut((s) => ({ ...s, nodes: s.nodes.map((x) => (x.id === a.id ? { ...x, remote: { path: a.path, sha: sha!, msha, base: content, baseMeta: ms } } : x)) }));
          } catch (e) {
            if (e instanceof ApiError && (e.status === 409 || e.status === 422)) retry = true;   // araya biri girdi: yeniden planla, çakışma görünür
            else throw e;
          }
        }
      }
      setStatus({ kind: 'ok', at: Date.now(), unsent, conflicts, hasToken, detail });
    } catch (e) {
      detail = e instanceof ApiError ? (e.status === 401 ? 'Anahtar geçersiz' : e.status === 403 ? 'İzin yok ya da istek sınırı' : e.message) : 'Bağlantı kurulamadı';
      setStatus((p) => ({ ...p, kind: 'err', detail, hasToken }));
    } finally {
      running.current = false;
      if (again.current || retry) { again.current = false; window.setTimeout(sync, retry ? 800 : 0); }
    }
  }, [mut, stRef]);

  const syncRef = useRef(sync); syncRef.current = sync;
  const stamp = ready ? 1 : 0;
  useEffect(() => { if (stamp && writer) void syncRef.current(); }, [stamp, writer]);
  // Düzenleme durunca (3 sn), düzenli aralıkla ve pencereye dönünce eşitle.
  useEffect(() => {
    if (!stamp || !writer) return;
    const iv = window.setInterval(() => { if (!document.hidden) void syncRef.current(); }, getToken() ? 60000 : 120000);
    const on = () => { if (!document.hidden) void syncRef.current(); };
    window.addEventListener('focus', on); document.addEventListener('visibilitychange', on);
    return () => { window.clearInterval(iv); window.removeEventListener('focus', on); document.removeEventListener('visibilitychange', on); };
  }, [stamp, writer]);

  /** Çakışma: `remote` = uzaktakini al (yerel sürüm geçmişe), `mine` = benimkini gönder (uzaktaki git geçmişinde kalır). */
  const resolve = useCallback(async (id: string, how: 'remote' | 'mine') => {
    const n = stRef.current?.nodes.find((x) => x.id === id);
    if (!n) return;
    const { files } = await listRemote();
    const path = n.remote?.path ?? sharedPath(stRef.current!.nodes, n);
    const r = files.find((f) => f.path === path) ?? files.find((f) => f.path === sharedPath(stRef.current!.nodes, n));
    if (!r) { mut((s) => ({ ...s, nodes: s.nodes.map((x) => (x.id === id ? { ...x, remote: undefined } : x)) })); void sync(); return; }
    if (how === 'remote') {
      snapshot(n, 'conflict');
      const content = await readBlob(r.sha), ms = r.msha ? await readBlob(r.msha) : '', meta = parseMeta(ms);
      mut((s) => ({ ...s, nodes: s.nodes.map((x) => (x.id === id ? { ...x, content, meta, updatedAt: Date.now(), remote: { path: r.path, sha: r.sha, msha: r.msha, base: content, baseMeta: metaStr(meta) } } : x)) }));
    } else {
      mut((s) => ({ ...s, nodes: s.nodes.map((x) => (x.id === id ? { ...x, remote: { path: r.path, sha: r.sha, msha: r.msha, base: '\u0000', baseMeta: '\u0000' } } : x)) }));
    }
    void sync();
  }, [mut, stRef, sync]);

  return { status, sync, resolve };
}
