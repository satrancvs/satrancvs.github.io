import { useState } from 'react';
import { PanelLeftClose, ChevronDown, ChevronRight, FilePlus2, FileText, Folder, FolderOpen, FolderPlus, Pencil, Trash2 } from 'lucide-react';
import { Cloud as CloudIcon } from 'lucide-react';
import { childrenOf, type FNode } from './store';
import { SHARED_ROOT } from './shared-core';
import { siteDrafts, sitePublished, type SiteDraft } from './site-drafts';

type Props = {
  nodes: FNode[]; openId: string | null; onOpen: (id: string) => void;
  onNew: (type: 'file' | 'folder', parentId: string | null) => void;
  onOpenDraft: (id: string) => void;
  onCollapse: () => void; onRename: (id: string) => void; onDelete: (id: string) => void; onMove: (id: string, parentId: string | null) => void;
};

export default function FileTree(p: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<string | null>(null); // yeni öğelerin ekleneceği klasör
  const [over, setOver] = useState<string | 'root' | null>(null);
  const toggle = (id: string) => setCollapsed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const row = (n: FNode, depth: number): JSX.Element => {
    const isFolder = n.type === 'folder';
    const closed = collapsed.has(n.id);
    const isRoot = n.id === SHARED_ROOT;
    return (
      <div key={n.id}>
        <div
          className={`ed-row${p.openId === n.id ? ' on' : ''}${over === n.id ? ' over' : ''}${target === n.id ? ' tgt' : ''}`}
          style={{ paddingLeft: 8 + depth * 14 }}
          draggable={!isRoot}
          onDragStart={(e) => e.dataTransfer.setData('text/node', n.id)}
          onDragOver={(e) => { if (isFolder) { e.preventDefault(); setOver(n.id); } }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/node'); if (isFolder && id && id !== n.id) p.onMove(id, n.id); }}
          onClick={() => { if (isFolder) { toggle(n.id); setTarget(n.id); } else { p.onOpen(n.id); setTarget(n.parentId); } }}
        >
          {isFolder ? (closed ? <ChevronRight size={14} /> : <ChevronDown size={14} />) : <span style={{ width: 14 }} />}
          {isRoot ? <CloudIcon size={15} /> : isFolder ? (closed ? <Folder size={15} /> : <FolderOpen size={15} />) : <FileText size={15} />}
          <span className="nm">{n.name}</span>
          {isRoot ? <span className="acts" /> : <span className="acts">
            <button title="Yeniden adlandır" onClick={(e) => { e.stopPropagation(); p.onRename(n.id); }}><Pencil size={13} /></button>
            <button title="Sil" onClick={(e) => { e.stopPropagation(); p.onDelete(n.id); }}><Trash2 size={13} /></button>
          </span>}
        </div>
        {isFolder && !closed && childrenOf(p.nodes, n.id).map((c) => row(c, depth + 1))}
      </div>
    );
  };
  const siteItem = (d: SiteDraft) => {
    const copy = p.nodes.find((n) => n.draftId === d.id);
    return (
      <button key={d.id} className={`ed-draft${copy && p.openId === copy.id ? ' on' : ''}`} onClick={() => p.onOpenDraft(d.id)} title={`${d.title}\n${copy ? 'Açık kopya var: açılır' : 'Yerel bir kopya olarak açılır (siteye dokunulmaz)'}`}>
        <FileText size={14} /> <span>{d.title}</span>{copy && <em>açık</em>}
      </button>
    );
  };
  return (
    <div className="ed-tree">
      <div className="ed-tree-head">
        <span>Yazılar</span>
        <span>
          <button title="Yazılar panelini daralt" aria-label="Yazılar panelini daralt" onClick={p.onCollapse}><PanelLeftClose size={16} /></button>
          <button title="Yeni yazı" onClick={() => p.onNew('file', target)}><FilePlus2 size={16} /></button>
          <button title="Yeni klasör" onClick={() => p.onNew('folder', target)}><FolderPlus size={16} /></button>
        </span>
      </div>
      <div
        className={`ed-tree-body${over === 'root' ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver('root'); }}
        onDragLeave={() => setOver(null)}
        onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/node'); if (id) p.onMove(id, null); }}
      >
        {childrenOf(p.nodes, null).map((n) => row(n, 0))}
      </div>
      <div className="ed-drafts">
        <div className="ed-drafts-h">Sitedeki yayınlanmamış yazılar</div>
        {[...new Set(siteDrafts.map((d) => d.group))].map((g, i) => (
          <details key={g} open={i === 0}>
            <summary>{g}</summary>
            {siteDrafts.filter((d) => d.group === g).map(siteItem)}
          </details>
        ))}
        <div className="ed-drafts-h pub">Sitedeki yayınlanmış yazılar</div>
        <div className="ed-published">{sitePublished.map(siteItem)}</div>
      </div>
      <div className="ed-tree-foot">{target ? 'Yeni öğe seçili klasöre eklenir' : 'Yeni öğe en üst düzeye eklenir'}</div>
    </div>
  );
}
