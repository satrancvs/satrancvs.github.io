import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { redo, undo } from '@codemirror/commands';
import { PanelLeftOpen, PanelRightOpen, AlertTriangle, CheckCircle2, Cloud, FileDown, FolderSync, Send, Users } from 'lucide-react';
import { Menubar, MenubarContent, MenubarItem, MenubarMenu, MenubarSeparator, MenubarShortcut, MenubarTrigger, MenubarCheckboxItem } from '@/components/ui/menubar';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import allowList from '../../scripts/check-games.allow.json';
import CodeEditor, { applyFix, type CodeEditorHandle, type Problem } from './CodeEditor';
import FileTree from './FileTree';
import Preview from './Preview';
import GameEditor from './GameEditor';
import FenEditor from './FenEditor';
import Ribbon, { type Actions } from './Ribbon';
import { outlineOf, refAt } from './doc-chunks';
import { LichessError, fetchLichess } from './lichess';
import { BLOCKS, insertAtCursor, insertBlock, linePrefix, wrap } from './md-commands';
import { descendants, initialState, loadState, saveState, uid, type FNode, type Meta, type State } from './store';
import { download, exportTreeZip } from './export';
import SharedDialog from './SharedDialog';
import PublishDialog, { usePublishState } from './PublishDialog';
import { copyTarget, fillDeks, contentName, loadDraft, publishPath, siteDrafts, sitePublished } from './site-drafts';
import { useShared } from './useShared';
import { SHARED_ROOT, sharedPath, underShared } from './shared-core';
import { clearLink, fsSupported, loadLink, openFolder, permission, saveFolder, saveLink, type Link } from './fs-access';
import HistoryDialog from './HistoryDialog';
import TitleBlock from './TitleBlock';
import { lock as lockEditor } from './Gate';
import { cmtRanges } from './comments-ext';
import CommentsPanel, { type Draft } from './CommentsPanel';
import { applyRanges, newId, reanchor, type CRange, type Cmt } from './comments-core';
import { recordAuto, snapshot, trashNodes, untrash, type TrashItem } from './history';
import type { Snap } from './history-core';
import { useWriterLock } from './useWriterLock';
import './editor.css';

const CATS = ['Satranç dersleri', 'Satranç tarihi', 'Turnuva günlüğü', 'Analizli oyun', 'Açılış dosyası', 'Özel dosya', 'Söyleşi', 'Literatür inceleme'];

export default function EditorApp() {
  const [st, setSt] = useState<State | null>(null);
  const [save, setSave] = useState<'ok' | 'dirty' | 'err'>('ok');
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const [problems, setProblems] = useState<Problem[]>([]);
  const flag = (k: string, d: boolean) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } };
  const [showTree, setShowTree] = useState(() => flag('sv-ed-drawer-tree', false));
  // Şerit her açılışta kapalıdır; sekmeye tıklayınca açılır, metne tıklanınca ya da yazılınca kapanır.
  const [ribbonOpen, setRibbonOpen] = useState(false);
  useEffect(() => { try { localStorage.setItem('sv-ed-drawer-tree', showTree ? '1' : '0'); } catch { /* depolama kapalı */ } }, [showTree]);
  const [rw, setRw] = useState(() => { try { return Math.min(900, Math.max(320, parseInt(localStorage.getItem('sv-ed-rw') || '', 10) || 460)); } catch { return 460; } });
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX, start = rw;
    document.body.classList.add('ed-resizing');   // iframe (önizleme) sürükleme olaylarını yutmasın
    const move = (ev: PointerEvent) => setRw(Math.min(900, Math.max(320, start + (startX - ev.clientX))));
    const up = () => { document.body.classList.remove('ed-resizing'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setRw((w) => { try { localStorage.setItem('sv-ed-rw', String(w)); } catch { /* depolama kapalı */ } return w; }); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const [showRight, setShowRight] = useState(() => flag('sv-ed-drawer-right', false));
  useEffect(() => { try { localStorage.setItem('sv-ed-drawer-right', showRight ? '1' : '0'); } catch { /* depolama kapalı */ } }, [showRight]);
  const [followPrev, setFollowPrev] = useState(() => flag('sv-ed-follow', true));
  useEffect(() => { try { localStorage.setItem('sv-ed-follow', followPrev ? '1' : '0'); } catch { /* depolama kapalı */ } }, [followPrev]);
  const [tab, setTab] = useState<'onizleme' | 'tahta' | 'sorunlar' | 'anahat' | 'yorumlar'>('onizleme');
  // Önizleme teması (varsayılan koyu); seçim hatırlanır
  const [light, setLight] = useState(() => { try { return localStorage.getItem('sv-ed-light') === '1'; } catch { return false; } });
  useEffect(() => { try { localStorage.setItem('sv-ed-light', light ? '1' : '0'); } catch { /* depolama kapalı */ } }, [light]);
  const [dlg, setDlg] = useState<null | 'info' | 'pgn' | 'help' | 'hist' | 'share' | 'pub'>(null);
  const [pgnText, setPgnText] = useState('');
  const [liUrl, setLiUrl] = useState('');
  const [liBusy, setLiBusy] = useState(false);
  const [liErr, setLiErr] = useState('');
  const [spell, setSpell] = useState(() => flag('sv-ed-spell', false));
  useEffect(() => { try { localStorage.setItem('sv-ed-spell', spell ? '1' : '0'); } catch { /* depolama kapalı */ } }, [spell]);
  const getFromLichess = async () => {
    setLiBusy(true); setLiErr('');
    try { setPgnText(await fetchLichess(liUrl)); }
    catch (e) { setLiErr(e instanceof LichessError ? e.message : 'Beklenmeyen bir hata oluştu.'); }
    finally { setLiBusy(false); }
  };
  const [pub, setPub] = usePublishState();
  const editor = useRef<CodeEditorHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const lock = useWriterLock();
  const writer = lock.state === 'writer';
  // Bağlı bilgisayar klasörü (otomatik kayıt): durum çubuğunda gösterilir.
  const linkRef = useRef<Link | null>(null);
  const [fs, setFs] = useState<null | { name: string; kind: 'ok' | 'perm' | 'saving' | 'err' | 'conflict'; detail?: string }>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [histTab, setHistTab] = useState<'surum' | 'silinen'>('surum');

  useEffect(() => { loadState().then((s) => setSt(fillDeks(s))); }, []);
  // Tarayıcının depolamayı kendiliğinden silmesini engellemek için kalıcı depolama iste.
  useEffect(() => { navigator.storage?.persist?.().then(setPersisted).catch(() => setPersisted(false)); }, []);
  // Otomatik kayıt (IndexedDB) + sürüm geçmişi. Yalnızca "yazar" sekme kaydeder.
  useEffect(() => {
    if (!st || !writer) return;
    setSave('dirty');
    const id = window.setTimeout(() => saveState(st).then(() => { setSave('ok'); setSavedAt(Date.now()); recordAuto(st.nodes); }).catch(() => setSave('err')), 500);
    return () => window.clearTimeout(id);
  }, [st, writer]);
  // Önceki oturumdan bağlı klasör varsa yeniden bağla (izin için tıklama gerekebilir).
  useEffect(() => {
    if (!st || linkRef.current) return;
    loadLink().then(async (l) => {
      if (!l || !st.nodes.some((n) => n.id === l.rootId)) return;
      linkRef.current = l;
      setFs({ name: l.handle.name, kind: (await permission(l.handle)) ? 'ok' : 'perm' });
    });
  }, [!!st]); // eslint-disable-line react-hooks/exhaustive-deps
  const stRef = useRef(st);
  stRef.current = st;
  const shared = useShared(stRef, setSt, writer, !!st);
  // Paylaşılan dosyalar: düzenleme durunca 3 sn sonra GitHub ile eşitle.
  useEffect(() => {
    if (!st || !writer) return;
    const id = window.setTimeout(() => void shared.sync(), 3000);
    return () => window.clearTimeout(id);
  }, [st, writer]); // eslint-disable-line react-hooks/exhaustive-deps
  const syncNow = useCallback(async () => {
    const link = linkRef.current, cur = stRef.current;
    if (!link || !cur) return;
    if (!(await permission(link.handle))) { setFs({ name: link.handle.name, kind: 'perm' }); return; }
    setFs({ name: link.handle.name, kind: 'saving' });
    const r = await saveFolder(link, cur.nodes);
    saveLink(link);
    if (r.error) setFs({ name: link.handle.name, kind: 'err', detail: r.error });
    else if (r.conflicts.length) {
      // Editördeki hali sürüm olarak sakla; diskteki dosyaya dokunulmadı.
      cur.nodes.filter((n) => r.conflictIds.includes(n.id)).forEach((n) => snapshot(n, 'conflict'));
      setFs({ name: link.handle.name, kind: 'conflict', detail: r.conflicts.join(', ') });
    } else setFs({ name: link.handle.name, kind: 'ok', detail: r.written.length ? `${r.written.length} dosya yazıldı` : undefined });
  }, []);
  useEffect(() => {
    if (!st || !writer || !linkRef.current) return;
    const id = window.setTimeout(syncNow, 2000);
    return () => window.clearTimeout(id);
  }, [st, writer, syncNow]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (save === 'dirty') { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [save]);

  const file = st?.nodes.find((n) => n.id === st.openId && n.type === 'file') ?? null;
  const content = file?.content ?? '';
  const update = useCallback((fn: (nodes: FNode[]) => FNode[], openId?: string | null) => setSt((s) => (s ? { ...s, nodes: fn(s.nodes), openId: openId === undefined ? s.openId : openId } : s)), []);
  const setContent = useCallback((v: string) => update((ns) => ns.map((n) => (n.id === file?.id ? { ...n, content: v, updatedAt: Date.now() } : n))), [file?.id, update]);
  // ---- Yorumlar (meta.comments) ----
  const comments: Cmt[] = file?.meta?.comments ?? [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [activeCmt, setActiveCmt] = useState<string | null>(null);
  const rangeTimer = useRef(0);
  useEffect(() => { setDraft(null); setActiveCmt(null); }, [st?.openId]);
  const patchComments = useCallback((fid: string, fn: (c: Cmt[]) => Cmt[]) => setSt((s) => {
    if (!s) return s;
    let changed = false;
    const nodes = s.nodes.map((n) => {
      if (n.id !== fid) return n;
      const cur = n.meta?.comments ?? [];
      const next = fn(cur);
      if (next === cur) return n;
      changed = true;
      return { ...n, meta: { ...n.meta, comments: next } };
    });
    return changed ? { ...s, nodes } : s;
  }), []);
  const onRanges = (r: CRange[]) => {
    const fid = file?.id;
    if (!fid) return;
    window.clearTimeout(rangeTimer.current);
    rangeTimer.current = window.setTimeout(() => patchComments(fid, (c) => applyRanges(c, r)), 700);
  };
  const openComments = () => { setShowRight(true); setTab('yorumlar'); };
  const startComment = () => {
    const v = V();
    if (!v) return;
    let { from, to } = v.state.selection.main;
    if (from === to) { const w = v.state.wordAt(from); if (!w) { window.alert('Önce yorum yapmak istediğiniz metni seçin.'); return; } from = w.from; to = w.to; }
    setDraft({ from, to, quote: v.state.sliceDoc(from, to) });
    openComments();
  };
  const submitDraft = (text: string) => {
    if (!draft || !file) return;
    const doc = V()?.state.doc.toString() ?? content;
    const at = reanchor(doc, draft) ?? { from: draft.from, to: draft.to };
    const c: Cmt = { id: newId(), from: at.from, to: at.to, quote: draft.quote, text, time: Date.now() };
    patchComments(file.id, (l) => [...l, c]);
    setDraft(null); setActiveCmt(c.id);
  };
  const selectComment = (id: string) => {
    setActiveCmt(id);
    const c = comments.find((x) => x.id === id);
    const v = V();
    const live = v && cmtRanges(v.state).find((r) => r.id === id);   // editörün bildiği (kaymış) konum
    if (c && v && live && live.from >= 0) { v.dispatch({ selection: { anchor: Math.min(live.from, v.state.doc.length) }, scrollIntoView: true }); }
  };
  const clickComment = (id: string) => { setActiveCmt(id); openComments(); window.setTimeout(() => document.getElementById(`cmt-${id}`)?.scrollIntoView({ block: 'nearest' }), 60); };
  const editComments = (fn: (l: Cmt[]) => Cmt[]) => file && patchComments(file.id, fn);

  const setMeta = (m: Meta) => update((ns) => ns.map((n) => (n.id === file?.id ? { ...n, meta: { ...n.meta, ...m } } : n)));

  const ref = useMemo(() => refAt(content, cursor), [content, cursor]);
  const inRef = !!ref;
  useEffect(() => { setTab((t) => (inRef ? 'tahta' : t === 'tahta' ? 'onizleme' : t)); }, [inRef]);

  // Oyun/FEN düzenleyicisinin metni: yazım doğrudan CodeMirror'a yapılır (tek doğru kaynak).
  const replace = (from: number, to: number, text: string) => {
    const v = editor.current?.view();
    if (!v) return;
    v.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from } });
  };

  const V = () => editor.current?.view() ?? null;
  const withView = (fn: (v: NonNullable<ReturnType<typeof V>>) => void) => () => { const v = V(); if (v) fn(v); };
  const askSlug = () => '';
  void askSlug;

  const newItem = (type: 'file' | 'folder', parentId: string | null) => {
    const name = window.prompt(type === 'file' ? 'Yazı adı' : 'Klasör adı', type === 'file' ? 'Yeni yazı' : 'Yeni klasör');
    if (!name?.trim()) return;
    const id = uid();
    const nm = type === 'file' && !/\.(md|markdown|txt)$/i.test(name) ? `${name.trim()}.md` : name.trim();
    update((ns) => [...ns, { id, parentId, type, name: nm, content: '', updatedAt: Date.now() }], type === 'file' ? id : undefined);
  };
  const renameItem = (id: string) => {
    const n = st?.nodes.find((x) => x.id === id);
    if (id === SHARED_ROOT) return;
    const name = n && window.prompt('Yeni ad', n.name);
    if (name?.trim()) update((ns) => ns.map((x) => (x.id === id ? { ...x, name: name.trim() } : x)));
  };
  const deleteItem = (id: string) => {
    const n = st?.nodes.find((x) => x.id === id);
    if (!n || n.id === SHARED_ROOT) return;
    const gone = new Set(descendants(st!.nodes, id));
    const sharedGone = st!.nodes.filter((x) => gone.has(x.id) && x.remote);
    if (!window.confirm(`“${n.name}” silinsin mi?${n.type === 'folder' ? ' (içindekilerle birlikte)' : ''}${sharedGone.length ? '\n\nPaylaşılan klasördeki dosyalar herkes için silinir (GitHub geçmişinde kalır).' : ''}`)) return;
    trashNodes(st!.nodes.filter((x) => gone.has(x.id)));
    setSt((s) => {
      if (!s) return s;
      const nodes = s.nodes.filter((x) => !gone.has(x.id));
      const tombs = sharedGone.filter((x) => x.remote).map((x) => ({ path: x.remote!.path, sha: x.remote!.sha, msha: x.remote!.msha }));
      return { ...s, nodes, sharedDeleted: [...(s.sharedDeleted ?? []), ...tombs], openId: s.openId && gone.has(s.openId) ? nodes.find((x) => x.type === 'file')?.id ?? null : s.openId };
    });
  };
  // Sitedeki yayınlanmamış yazı: ilk açılışta yerel bir kopya (başlık/dek/yazar dahil) "Site taslakları" klasörüne konur; sonra aynı kopya açılır.
  const openDraft = async (id: string) => {
    const copy = stRef.current?.nodes.find((n) => n.draftId === id);
    if (copy) { update((n) => n, copy.id); setShowTree(false); return; }
    const d = [...siteDrafts, ...sitePublished].find((x) => x.id === id);
    if (!d) return;
    const content = await loadDraft(d);
    const to = copyTarget(d);
    const nid = uid();
    update((ns) => [
      ...(ns.some((n) => n.id === to.root) ? ns : [...ns, { id: to.root, parentId: null, type: 'folder' as const, name: to.folder, content: '', updatedAt: Date.now() }]),
      { id: nid, parentId: to.root, type: 'file' as const, name: to.name, content, meta: d.meta, draftId: d.id, site: { content, meta: d.meta }, updatedAt: Date.now() },
    ], nid);
    setShowTree(false);
  };
  const moveItem = (id: string, parentId: string | null) => {
    if (id === SHARED_ROOT || (parentId && descendants(st!.nodes, id).includes(parentId))) return;
    update((ns) => ns.map((x) => (x.id === id ? { ...x, parentId } : x)));
  };
  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: FNode[] = [];
    for (const f of Array.from(files)) added.push({ id: uid(), parentId: null, type: 'file', name: f.name, content: await f.text(), updatedAt: Date.now() });
    update((ns) => [...ns, ...added], added[0].id);
  };
  const openDir = async () => {
    const r = await openFolder();
    if (!r) return;
    const old = linkRef.current;
    if (old && !window.confirm('Önceki bağlı klasör ağaçtan çıkarılır (diskteki dosyalara dokunulmaz). Devam?')) return;
    const gone = new Set(old ? descendants(st!.nodes, old.rootId) : []);
    linkRef.current = r.link;
    saveLink(r.link);
    setFs({ name: r.link.handle.name, kind: 'ok' });
    setSt((s) => (s ? { ...s, nodes: [...s.nodes.filter((n) => !gone.has(n.id)), ...r.nodes], openId: r.nodes.find((n) => n.type === 'file')?.id ?? null } : s));
  };
  const saveDir = async () => {
    if (!linkRef.current) { window.alert('Önce “Bilgisayardan klasör aç” ile bir klasör açın.'); return; }
    await syncNow();
  };
  const reconnect = async () => {
    const l = linkRef.current;
    if (l && (await permission(l.handle, true))) { setFs({ name: l.handle.name, kind: 'ok' }); update((n) => n); }
  };
  const unlink = () => { linkRef.current = null; clearLink(); setFs(null); };
  const restoreSnap = (sn: Snap) => {
    if (!file) return;
    snapshot(file, 'restore');
    update((ns) => ns.map((n) => (n.id === file.id ? { ...n, content: sn.content, meta: sn.meta, updatedAt: Date.now() } : n)));
  };
  const restoreTrash = (it: TrashItem) => {
    untrash(it.t);
    const ids = new Set(it.nodes.map((n) => n.id));
    const exist = new Set(st!.nodes.map((n) => n.id));
    const back = it.nodes.filter((n) => !exist.has(n.id)).map((n) => (n.parentId && !ids.has(n.parentId) && !exist.has(n.parentId) ? { ...n, parentId: null } : n));
    update((ns) => [...ns, ...back], back.find((n) => n.type === 'file')?.id);
  };

  const a: Actions = {
    undo: withView((v) => { undo(v); v.focus(); }), redo: withView((v) => { redo(v); v.focus(); }),
    bold: withView((v) => wrap(v, '**')), italic: withView((v) => wrap(v, '*')), highlight: withView((v) => wrap(v, '==')), code: withView((v) => wrap(v, '`')),
    h3: withView((v) => linePrefix(v, '### ')), h4: withView((v) => linePrefix(v, '#### ')), ul: withView((v) => linePrefix(v, '- ')), ol: withView((v) => linePrefix(v, '1. ')), quoteLine: withView((v) => linePrefix(v, '> ')),
    link: withView((v) => { const url = window.prompt('Adres', 'https://'); if (url) wrap(v, '[', `](${url})`, 'bağlantı metni'); }),
    insQuote: withView((v) => insertBlock(v, BLOCKS.quote)), insExercise: withView((v) => insertBlock(v, BLOCKS.exercise)), insImage: withView((v) => insertBlock(v, BLOCKS.image)), insMore: withView((v) => insertBlock(v, BLOCKS.more)),
    insFen: withView((v) => insertBlock(v, BLOCKS.fen)),
    insGame: withView((v) => insertBlock(v, BLOCKS.game)), insPlayer: withView((v) => insertBlock(v, BLOCKS.player)), insStudy: withView((v) => insertBlock(v, BLOCKS.study)),
    insD: withView((v) => insertAtCursor(v, ' [D] ')), insP: withView((v) => insertAtCursor(v, ' [P] ')),
    addComment: () => startComment(),
    pastePgn: () => { setPgnText(''); setLiUrl(''); setLiErr(''); setDlg('pgn'); },
    problems: () => { setShowRight(true); setTab('sorunlar'); },
    toggleTree: () => setShowTree((x) => !x), togglePreview: () => setShowRight((x) => !x), toggleTheme: () => setLight((x) => !x),
  };

  const insertPgn = () => {
    const text = pgnText.trim();
    if (!text) { setDlg(null); return; }
    const v = V();
    if (v) {
      // Başlık ile hamle metni arasında boş satır, oyunlar arasında da boş satır olacak biçime getir.
      const norm = text.replace(/\r/g, '').replace(/(\]\s*)\n+(?=\s*(1\.|\{))/, '$1\n\n');
      insertBlock(v, norm);
    }
    setDlg(null);
  };

  const jump = (p: Problem) => {
    const v = V();
    if (!v) return;
    v.dispatch({ selection: { anchor: Math.min(p.from, v.state.doc.length) }, scrollIntoView: true });
    v.focus();
  };

  // [D] / [P] yalnızca bir oyunun hamle metnindeki { yorum } içinde anlamlıdır.
  const inComment = useMemo(() => {
    if (!ref || ref.kind !== 'game' || !ref.moves || cursor < ref.moves.from || cursor > ref.moves.to) return false;
    const before = content.slice(ref.moves.from, cursor);
    return (before.match(/\{/g) || []).length > (before.match(/\}/g) || []).length;
  }, [ref, content, cursor]);
  const outline = useMemo(() => outlineOf(content), [content]);
  const curOutline = outline.reduce((acc, o, i) => (o.from <= cursor ? i : acc), -1);
  const allow = useMemo(() => { const f = contentName(file?.draftId); return f ? allowList.filter((x) => x.file === f).map((x) => ({ ...x, file: 'yazı.md' })) : []; }, [file?.draftId]);
  const pubPath = publishPath(file?.draftId);
  const words = content.trim() ? content.trim().split(/\s+/).length : 0;
  const errs = problems.filter((p) => p.severity === 'error').length;
  const warns = problems.length - errs;

  if (!st) return <div className="ed-loading">Yükleniyor…</div>;

  const treeDrawer = showTree && (
    <>
      <div className="ed-backdrop" onClick={() => setShowTree(false)} />
      <aside className="ed-drawer left" aria-label="Yazılar" onKeyDown={(e) => { if (e.key === 'Escape') setShowTree(false); }}>
        <FileTree nodes={st.nodes} openId={st.openId} onOpen={(id) => { update((n) => n, id); setShowTree(false); }} onNew={newItem} onOpenDraft={(id) => void openDraft(id)} onCollapse={() => setShowTree(false)} onRename={renameItem} onDelete={deleteItem} onMove={moveItem} />
      </aside>
    </>
  );

  return (
    <div className="ed-root" onKeyDown={(e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (writer) { saveState(st).then(() => { setSave('ok'); setSavedAt(Date.now()); }); if (file) snapshot(file, 'manual'); syncNow(); } }
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.code === 'KeyM') { e.preventDefault(); startComment(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'b') { e.preventDefault(); a.bold(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'i') { e.preventDefault(); a.italic(); }
    }}>
      <input ref={fileInput} type="file" accept=".md,.markdown,.txt" multiple hidden onChange={(e) => { importFiles(e.target.files); e.target.value = ''; }} />
      <header className="ed-top">
        <img src={`${import.meta.env.BASE_URL}favicon-32.png`} alt="" width={28} height={28} />
        <div className="ed-titlebox">
          <input className="ed-title" value={file?.name ?? ''} disabled={!file} onChange={(e) => update((ns) => ns.map((n) => (n.id === file?.id ? { ...n, name: e.target.value } : n)))} aria-label="Dosya adı" />
          <Menubar className="ed-menubar">
            <MenubarMenu>
              <MenubarTrigger>Dosya</MenubarTrigger>
              <MenubarContent>
                <MenubarItem onSelect={() => newItem('file', null)}>Yeni yazı</MenubarItem>
                <MenubarItem onSelect={() => newItem('folder', null)}>Yeni klasör</MenubarItem>
                <MenubarSeparator />
                <MenubarItem onSelect={() => fileInput.current?.click()}>İçe aktar (.md)…</MenubarItem>
                {fsSupported && <MenubarItem onSelect={openDir}>Bilgisayardan klasör aç…</MenubarItem>}
                {fsSupported && <MenubarItem onSelect={saveDir}>Klasöre şimdi kaydet</MenubarItem>}
                {fsSupported && fs && <MenubarItem onSelect={unlink}>Klasör bağlantısını kes</MenubarItem>}
                <MenubarItem onSelect={() => setDlg('share')}>Paylaşılan klasör ve GitHub anahtarı…</MenubarItem>
                <MenubarSeparator />
                <MenubarItem disabled={!file} onSelect={() => { setHistTab('surum'); setDlg('hist'); }}>Sürüm geçmişi…</MenubarItem>
                <MenubarItem onSelect={() => { setHistTab('silinen'); setDlg('hist'); }}>Silinenler…</MenubarItem>
                <MenubarSeparator />
                <MenubarItem disabled={!pubPath || !writer} onSelect={() => setDlg('pub')}>Sitede yayınla…</MenubarItem>
                <MenubarItem disabled={!file} onSelect={() => file && download(file.name, file.content)}>İndir (.md)</MenubarItem>
                <MenubarSeparator />
                <MenubarItem onSelect={lockEditor}>Kilitle (parolayı unut)</MenubarItem>
                <MenubarItem onSelect={() => exportTreeZip(st.nodes)}>Tümünü indir (.zip)</MenubarItem>
                <MenubarItem disabled={!file} onSelect={() => setDlg('info')}>Yazı bilgisi…</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Düzen</MenubarTrigger>
              <MenubarContent>
                <MenubarItem onSelect={a.undo}>Geri al <MenubarShortcut>Ctrl+Z</MenubarShortcut></MenubarItem>
                <MenubarItem onSelect={a.redo}>Yinele <MenubarShortcut>Ctrl+Y</MenubarShortcut></MenubarItem>
                <MenubarSeparator />
                <MenubarItem onSelect={() => editor.current?.openSearch()}>Bul ve değiştir <MenubarShortcut>Ctrl+F</MenubarShortcut></MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Görünüm</MenubarTrigger>
              <MenubarContent>
                <MenubarCheckboxItem checked={showTree} onCheckedChange={setShowTree}>Dosya paneli</MenubarCheckboxItem>
                <MenubarCheckboxItem checked={showRight} onCheckedChange={setShowRight}>Önizleme / tahta paneli</MenubarCheckboxItem>
                <MenubarCheckboxItem checked={followPrev} onCheckedChange={setFollowPrev}>Önizleme imleci izlesin</MenubarCheckboxItem>
                <MenubarCheckboxItem checked={spell} onCheckedChange={setSpell}>Yazım denetimi (Türkçe)</MenubarCheckboxItem>
                <MenubarCheckboxItem checked={light} onCheckedChange={setLight}>Açık tema önizleme</MenubarCheckboxItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Ekle</MenubarTrigger>
              <MenubarContent>
                <MenubarItem onSelect={a.h3}>Başlık (###)</MenubarItem>
                <MenubarItem onSelect={a.insQuote}>Alıntı kutusu</MenubarItem>
                <MenubarItem onSelect={a.insExercise}>Çalışma kutusu</MenubarItem>
                <MenubarItem onSelect={a.insImage}>Fotoğraf</MenubarItem>
                <MenubarSeparator />
                <MenubarItem onSelect={a.insFen}>FEN diyagramı</MenubarItem>
                <MenubarItem onSelect={a.insGame}>Oyun (PGN)</MenubarItem>
                <MenubarItem onSelect={a.pastePgn}>PGN yapıştır / Lichess’ten al…</MenubarItem>
                <MenubarItem onSelect={a.insMore}>“Devamı gelecek”</MenubarItem>
                <MenubarSeparator />
                <MenubarItem onSelect={a.addComment}>Yorum ekle <MenubarShortcut>Ctrl+Alt+M</MenubarShortcut></MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Biçim</MenubarTrigger>
              <MenubarContent>
                <MenubarItem onSelect={a.bold}>Kalın <MenubarShortcut>Ctrl+B</MenubarShortcut></MenubarItem>
                <MenubarItem onSelect={a.italic}>İtalik <MenubarShortcut>Ctrl+I</MenubarShortcut></MenubarItem>
                <MenubarItem onSelect={a.highlight}>Vurgu (==)</MenubarItem>
                <MenubarItem onSelect={a.code}>Kod</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Araçlar</MenubarTrigger>
              <MenubarContent>
                <MenubarItem onSelect={a.problems}>Oyun denetimi ({errs} hata, {warns} uyarı)</MenubarItem>
                <MenubarItem disabled={!file} onSelect={() => setDlg('info')}>Yazı bilgisi…</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Yardım</MenubarTrigger>
              <MenubarContent><MenubarItem onSelect={() => setDlg('help')}>Biçim rehberi</MenubarItem></MenubarContent>
            </MenubarMenu>
          </Menubar>
        </div>
        <button className={`ed-fs ed-share-chip ${shared.status.kind === 'err' || shared.status.conflicts.length ? 'warn' : ''}`} onClick={() => setDlg('share')}
          title={shared.status.kind === 'err' ? `Paylaşılan klasör: ${shared.status.detail}` : 'Paylaşılan klasör: durum ve GitHub anahtarı'}>
          <Users size={15} /> Paylaşılan: {shared.status.conflicts.length ? `${shared.status.conflicts.length} çakışma` : shared.status.kind === 'syncing' ? 'eşitleniyor…' : shared.status.kind === 'err' ? 'bağlantı yok' : shared.status.unsent ? 'anahtar gerekli' : shared.status.kind === 'ok' ? 'eşit' : '…'}
        </button>
        {fs && (
          <div className={`ed-fs ${fs.kind === 'err' ? 'bad' : fs.kind === 'conflict' || fs.kind === 'perm' ? 'warn' : ''}`}
            title={fs.kind === 'conflict' ? `Diskte başkası değiştirmiş, üzerine yazılmadı: ${fs.detail}. Editördeki hali sürüm geçmişinde saklandı.` : fs.detail ?? ''}>
            <FolderSync size={15} /> {fs.name}: {fs.kind === 'ok' ? 'kaydedildi' : fs.kind === 'saving' ? 'yazılıyor…' : fs.kind === 'perm' ? 'izin gerekli' : fs.kind === 'conflict' ? 'diskte değişiklik var, yazılmadı' : 'yazılamadı'}
            {fs.kind === 'perm' && <button className="ed-fsbtn" onClick={reconnect}>Yeniden bağlan</button>}
          </div>
        )}
        <div className="ed-save" title={save === 'err' ? 'Tarayıcı depolaması kullanılamıyor: yazıyı .md olarak indirin' : persisted === false ? 'Tarayıcı depolamayı gerekirse silebilir: yedek için klasör bağlayın ya da Dosya → Tümünü indir' : 'Tarayıcı depolaması kalıcı'}>
          <Cloud size={15} /> {save === 'ok' ? `Tarayıcıda kaydedildi${savedAt ? ' · ' + new Date(savedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : ''}` : save === 'dirty' ? 'Kaydediliyor…' : 'Kaydedilemedi!'}
        </div>
        <button className="ed-export pub" disabled={!pubPath || !writer} title={pubPath ? 'Değişiklikleri sitede yayınla (önce karşılaştırma gösterilir)' : 'Yalnızca “Sitedeki yayınlanmış yazılar” listesinden açılan yazılar yayınlanabilir'} onClick={() => setDlg('pub')}><Send size={15} /> {pub?.phase === 'wait' ? 'Yayına alınıyor…' : 'Yayınla'}</button>
        <button className="ed-export" disabled={!file} title="Yazıyı .md dosyası olarak indir" onClick={() => file && download(file.name, file.content)}><FileDown size={15} /> İndir</button>
      </header>
      <Ribbon a={a} flags={{ preview: showRight, tree: showTree, light, inComment }} collapsed={!ribbonOpen} onToggle={() => setRibbonOpen((x) => !x)} />
      <div className="ed-main">
        {!showTree && <button className="ed-rail" title="Yazılar panelini aç" aria-label="Yazılar panelini aç" onClick={() => setShowTree(true)}><PanelLeftOpen size={18} /></button>}
        <div className="ed-desk">
              {file ? (
                <div className="ed-page" onPointerDownCapture={() => setRibbonOpen(false)} onKeyDownCapture={(e) => { if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) setRibbonOpen(false); }}>
                  <TitleBlock meta={file.meta} onChange={setMeta} onMore={() => setDlg('info')} />
                  <CodeEditor ref={editor} spellcheck={spell} comments={comments} activeComment={activeCmt} onRanges={onRanges} onCommentClick={clickComment} docKey={file.id} value={content} onChange={setContent} onCursor={setCursor} onProblems={setProblems} allow={allow} />
                </div>
              ) : <div className="ed-empty">Soldan bir yazı seçin ya da yenisini oluşturun.</div>}
            </div>
        {!showRight && <button className="ed-rail right" title="Önizleme, tahta, anahat ve sorunlar panelini aç" aria-label="Sağ paneli aç" onClick={() => setShowRight(true)}><PanelRightOpen size={18} /></button>}
        {treeDrawer}
        {showRight && (
          <aside className="ed-dock right" style={{ width: rw }} aria-label="Önizleme ve araçlar" onKeyDown={(e) => { if (e.key === 'Escape') setShowRight(false); }}>
                <div className="ed-resize" role="separator" aria-orientation="vertical" aria-label="Paneli yeniden boyutlandır" onPointerDown={startResize} />
            <div className="ed-right">
                  <div className="ed-rtabs">
                    <button className={tab === 'anahat' ? 'on' : ''} onClick={() => setTab('anahat')}>Anahat</button>
                    <button className={tab === 'yorumlar' ? 'on' : ''} onClick={() => setTab('yorumlar')}>Yorumlar{comments.filter((c) => !c.resolved).length ? ` (${comments.filter((c) => !c.resolved).length})` : ''}</button>
                    <button className={tab === 'tahta' ? 'on' : ''} onClick={() => setTab('tahta')} disabled={!ref}>Tahta</button>
                    <button className={tab === 'onizleme' ? 'on' : ''} onClick={() => setTab('onizleme')}>Önizleme</button>
                    <button className={tab === 'sorunlar' ? 'on' : ''} onClick={() => setTab('sorunlar')}>Sorunlar{problems.length ? ` (${problems.length})` : ''}</button>
                    <button className="ed-close" title="Paneli kapat" aria-label="Paneli kapat" onClick={() => setShowRight(false)}>×</button>
                  </div>
                  <div className="ed-rbody">
                    {/* Önizleme sekme değişince yeniden kurulmasın diye gizlenir, kaldırılmaz. */}
                    <div style={{ display: tab === 'onizleme' ? 'block' : 'none', height: '100%' }}><Preview md={content} meta={file?.meta} light={light} onLight={setLight} cursor={cursor} follow={followPrev && tab === 'onizleme'} /></div>
                    {tab === 'tahta' && ref?.kind === 'game' && <GameEditor gref={ref} onReplace={replace} />}
                    {tab === 'tahta' && ref?.kind === 'fen' && <FenEditor fref={ref} onReplace={replace} />}
                    {tab === 'yorumlar' && (
                      <CommentsPanel comments={comments} draft={draft} activeId={activeCmt} onSubmitDraft={submitDraft} onCancelDraft={() => setDraft(null)} onSelect={selectComment}
                        onReply={(id, text) => editComments((l) => l.map((c) => (c.id === id ? { ...c, replies: [...(c.replies ?? []), { id: newId(), text, time: Date.now() }] } : c)))}
                        onResolve={(id, resolved) => editComments((l) => l.map((c) => (c.id === id ? { ...c, resolved } : c)))}
                        onDelete={(id) => { editComments((l) => l.filter((c) => c.id !== id)); if (activeCmt === id) setActiveCmt(null); }} />
                    )}
                    {tab === 'anahat' && (
                      <div className="ed-outline">
                        {outline.length === 0 && <p className="ok">Henüz başlık (###) ya da oyun yok.</p>}
                        {outline.map((o, i) => (
                          <button key={i} className={`${o.kind}${i === curOutline ? ' cur' : ''}`} style={{ paddingLeft: 10 + (o.kind === 'heading' ? (o.level - 1) * 14 : 28) }} onClick={() => jump({ from: o.from, to: o.to, message: '', severity: 'warning' })}>
                            {o.kind === 'game' ? '♞ ' : ''}{o.title}
                          </button>
                        ))}
                      </div>
                    )}
                    {tab === 'sorunlar' && (
                      <div className="ed-problems">
                        {problems.length === 0 && <p className="ok"><CheckCircle2 size={16} /> Oyunlarda sorun bulunmadı.</p>}
                        {problems.map((p, i) => (
                          <div key={i} className="ed-prow">
                            <button className={p.severity} onClick={() => jump(p)}>
                              <AlertTriangle size={14} /> <span>{p.message}</span>
                            </button>
                            {p.fix && <button className="ed-fsbtn" title="Tek tıkla düzelt" onClick={() => { if (!applyFix(V(), p.fix!)) window.alert('Metin bu arada değişti; sorun listesi yenilenince tekrar deneyin.'); }}>{p.fix.label}</button>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
          </aside>
        )}
      </div>
      <footer className="ed-status">
        <span>{words} sözcük</span>
        <span className={errs ? 'bad' : ''}>{errs} hata · {warns} uyarı</span>
        <span>{file ? file.meta?.title || file.name : ''}</span>
      </footer>

      <HistoryDialog open={dlg === 'hist'} onClose={() => setDlg(null)} file={file} tab={histTab} onTab={setHistTab} onRestore={restoreSnap}
        onSnapshot={() => file && snapshot(file, 'manual')} onUntrash={restoreTrash} />
      {lock.state === 'blocked' && (
        <div className="ed-lock" role="alertdialog" aria-modal="true">
          <div>
            <p><b>Editör başka bir sekmede açık.</b></p>
            <p>İki sekme aynı kayda yazarsa biri ötekinin değişikliklerini siler. Bu sekmede yazmak için buraya geçebilirsiniz; öteki sekme salt-okunur kalır ve kaydetmez. (Bu sekmede görünen yazılar eski olabilir; geçişte son kayıt yeniden yüklenir.)</p>
            <button className="ed-btn" onClick={() => loadState().then((s) => { setSt(fillDeks(s)); lock.takeOver(); })}>Bu sekmede devam et</button>
          </div>
        </div>
      )}
      {file && pubPath && (
        <PublishDialog open={dlg === 'pub'} onClose={() => setDlg(null)} file={file} path={pubPath} pub={pub} onKey={() => setDlg('share')}
          onPublished={(p, base) => { setPub(p); snapshot(file, 'manual'); update((ns) => ns.map((n) => (n.id === p.fileId ? { ...n, site: base } : n))); }} />
      )}
      <SharedDialog open={dlg === 'share'} onClose={() => setDlg(null)} status={shared.status} nameOf={(id) => { const n = st.nodes.find((x) => x.id === id); return n ? sharedPath(st.nodes, n) : id; }} onSync={() => void shared.sync()} onResolve={(id, how) => void shared.resolve(id, how)} />
      <Dialog open={dlg === 'info'} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yazı bilgisi</DialogTitle></DialogHeader>
          <div className="ed-form">
            {([['title', 'Başlık'], ['dek', 'Giriş (dek)'], ['author', 'Yazar'], ['translator', 'Çevirmen'], ['date', 'Dönem (ör. Ocak–Şubat–Mart 2027)'], ['slug', 'Adres (boşsa başlıktan)']] as const).map(([k, l]) => (
              <label key={k}><span>{l}</span>{k === 'dek' ? <textarea rows={3} value={file?.meta?.[k] ?? ''} onChange={(e) => setMeta({ [k]: e.target.value })} /> : <input value={file?.meta?.[k] ?? ''} onChange={(e) => setMeta({ [k]: e.target.value })} />}</label>
            ))}
            <label><span>Köşe</span><select value={file?.meta?.cat ?? ''} onChange={(e) => setMeta({ cat: e.target.value })}><option value="">—</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          <DialogFooter><button className="ed-btn" onClick={() => setDlg(null)}>Tamam</button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={dlg === 'pgn'} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>PGN yapıştır ya da Lichess’ten al</DialogTitle></DialogHeader>
          <div className="ed-li-row">
            <input value={liUrl} onChange={(e) => setLiUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && liUrl.trim() && !liBusy) void getFromLichess(); }} placeholder="Lichess oyun, Study ya da Study bölümü bağlantısı" aria-label="Lichess bağlantısı" />
            <button className="ed-btn" disabled={!liUrl.trim() || liBusy} onClick={getFromLichess}>{liBusy ? 'Alınıyor…' : 'Getir'}</button>
          </div>
          {liErr && <p className="ed-li-err" role="alert">{liErr}</p>}
          <textarea className="ed-pgn" rows={12} value={pgnText} onChange={(e) => setPgnText(e.target.value)} placeholder={'[Event "…"]\n[White "…"]\n[Black "…"]\n\n1. e4 e5 …'} />
          <DialogFooter><button className="ed-btn" onClick={insertPgn}>Ekle</button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={dlg === 'help'} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Biçim rehberi</DialogTitle></DialogHeader>
          <div className="ed-help">
            <p><code>### Başlık</code> · <code>**kalın**</code> · <code>==vurgu==</code> · <code>&gt; alıntı</code> + <code>&gt; — Kaynak</code></p>
            <p><code>[FEN "…"]</code> tek başına bir paragraf = diyagram; sonuna <code>(crop: top-half)</code> eklenebilir.</p>
            <p><code>[Event "…"]</code> başlığı + boş satır + hamle metni = oyun. <code>[View "player"]</code> oynatıcı, <code>[View "study"]</code> çalışma görünümü.</p>
            <p>Yorumlarda <code>[D]</code> diyagram, <code>[P]</code> bulmaca; hamle satırları gerçek varyant olmalı: <code>( 12. Ne2 f5 )</code>.</p>
            <p>İmleç bir oyunun içindeyken sağdaki <b>Tahta</b> sekmesi açılır: tahtada hamle oynayın, yorum ve işaret ekleyin; metin kendiliğinden güncellenir.</p>
            <p>Dosyalar bu tarayıcıda saklanır. Yedek için <b>Dosya → Tümünü indir</b>.</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
