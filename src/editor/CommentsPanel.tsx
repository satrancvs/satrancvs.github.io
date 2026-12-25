import { useState } from 'react';
import { Check, RotateCcw, Trash2 } from 'lucide-react';
import { isOrphan, type Cmt } from './comments-core';

const when = (t: number) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const cut = (s: string, n = 90) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s).replace(/\s+/g, ' ');

function Reply({ onSend, onCancel, label }: { onSend: (t: string) => void; onCancel?: () => void; label: string }) {
  const [t, setT] = useState('');
  const send = () => { if (t.trim()) { onSend(t.trim()); setT(''); } };
  return (
    <div className="ed-creply">
      <textarea rows={2} value={t} autoFocus={!!onCancel} placeholder={label} aria-label={label} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } }} />
      <div><button className="ed-btn" disabled={!t.trim()} onClick={send}>Gönder</button>{onCancel && <button className="ed-btn ghost" onClick={onCancel}>Vazgeç</button>}</div>
    </div>
  );
}

export type Draft = { from: number; to: number; quote: string };
type P = {
  comments: Cmt[]; draft: Draft | null; activeId: string | null;
  onSubmitDraft: (text: string) => void; onCancelDraft: () => void;
  onReply: (id: string, text: string) => void; onResolve: (id: string, resolved: boolean) => void; onDelete: (id: string) => void; onSelect: (id: string) => void;
};

export default function CommentsPanel(p: P) {
  const [replying, setReplying] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const open = p.comments.filter((c) => !c.resolved);
  const done = p.comments.filter((c) => c.resolved);
  const thread = (c: Cmt) => (
    <div key={c.id} id={`cmt-${c.id}`} className={`ed-cthread${p.activeId === c.id ? ' on' : ''}${c.resolved ? ' done' : ''}`} onClick={() => p.onSelect(c.id)}>
      <blockquote className={isOrphan(c) ? 'orphan' : ''}>{cut(c.quote)}{isOrphan(c) && <em> · metin silindi ya da değişti</em>}</blockquote>
      <p className="ed-ctext">{c.text}<time>{when(c.time)}</time></p>
      {(c.replies ?? []).map((r) => <p key={r.id} className="ed-ctext reply">{r.text}<time>{when(r.time)}</time></p>)}
      <div className="ed-cacts" onClick={(e) => e.stopPropagation()}>
        {!c.resolved && <button onClick={() => setReplying(replying === c.id ? null : c.id)}>Yanıtla</button>}
        <button onClick={() => p.onResolve(c.id, !c.resolved)}>{c.resolved ? <><RotateCcw size={13} /> Yeniden aç</> : <><Check size={13} /> Çözüldü</>}</button>
        <button title="Yorumu sil" aria-label="Yorumu sil" onClick={() => { if (window.confirm('Bu yorum ve yanıtları silinsin mi?')) p.onDelete(c.id); }}><Trash2 size={13} /></button>
      </div>
      {replying === c.id && <div onClick={(e) => e.stopPropagation()}><Reply label="Yanıt yazın (Ctrl+Enter gönderir)" onCancel={() => setReplying(null)} onSend={(t) => { p.onReply(c.id, t); setReplying(null); }} /></div>}
    </div>
  );
  return (
    <div className="ed-comments">
      {p.draft && (
        <div className="ed-cthread on draft">
          <blockquote>{cut(p.draft.quote)}</blockquote>
          <Reply label="Yorum ekleyin (Ctrl+Enter gönderir)" onCancel={p.onCancelDraft} onSend={p.onSubmitDraft} />
        </div>
      )}
      {!p.draft && open.length === 0 && <p className="ok">Açık yorum yok. Bir metni seçip <b>Ekle → Yorum</b> (Ctrl+Alt+M) deyin. Yorumlar yazıya girmez, siteye aktarılmaz; yalnızca bu editörde (ve bağlı klasörün <code>.sv-editor.json</code> dosyasında) durur.</p>}
      {open.map(thread)}
      {done.length > 0 && <button className="ed-cdone" onClick={() => setShowDone((x) => !x)}>{showDone ? '▾' : '▸'} Çözülenler ({done.length})</button>}
      {showDone && done.map(thread)}
    </div>
  );
}
