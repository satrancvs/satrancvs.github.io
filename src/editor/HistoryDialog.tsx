import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { historyOf, trashList, type TrashItem } from './history';
import type { Snap } from './history-core';
import type { FNode } from './store';

const WHY: Record<Snap['why'], string> = { auto: 'Otomatik', manual: 'Elle kaydedildi', restore: 'Geri yüklemeden önce', delete: 'Silinmeden önce', conflict: 'Disk çakışması' };
const fmt = (t: number) => new Date(t).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });

export default function HistoryDialog({ open, onClose, file, tab, onTab, onRestore, onSnapshot, onUntrash }: {
  open: boolean; onClose: () => void; file: FNode | null; tab: 'surum' | 'silinen'; onTab: (t: 'surum' | 'silinen') => void;
  onRestore: (s: Snap) => void; onSnapshot: () => void; onUntrash: (t: TrashItem) => void;
}) {
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [view, setView] = useState<number | null>(null);
  const reload = () => { if (file) historyOf(file.id).then(setSnaps); trashList().then(setTrash); };
  useEffect(() => { if (open) { setView(null); reload(); } }, [open, file?.id, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{tab === 'surum' ? `Sürüm geçmişi${file ? ` — ${file.name}` : ''}` : 'Silinenler'}</DialogTitle></DialogHeader>
        <div className="ed-chips" style={{ marginBottom: 8 }}>
          <button className={tab === 'surum' ? 'on' : ''} onClick={() => onTab('surum')}>Sürümler</button>
          <button className={tab === 'silinen' ? 'on' : ''} onClick={() => onTab('silinen')}>Silinenler ({trash.length})</button>
        </div>
        {tab === 'surum' && (
          <div className="ed-hist">
            <button className="ed-btn" disabled={!file} onClick={() => { onSnapshot(); setTimeout(reload, 300); }}>Şimdi sürüm kaydet</button>
            {snaps.length === 0 && <p className="ed-hint">Henüz sürüm yok. Yazı kaydedildikçe en az 5 dakikada bir otomatik sürüm alınır.</p>}
            {snaps.map((s, i) => {
              const prev = snaps[i + 1];
              const d = prev ? s.content.length - prev.content.length : 0;
              return (
                <div key={s.t} className="ed-hrow">
                  <div><b>{fmt(s.t)}</b> <span>{WHY[s.why]} · {s.content.length.toLocaleString('tr-TR')} karakter{prev ? ` (${d >= 0 ? '+' : ''}${d.toLocaleString('tr-TR')})` : ''}</span></div>
                  <div className="ed-hbtn">
                    <button onClick={() => setView(view === i ? null : i)}>{view === i ? 'Gizle' : 'Göster'}</button>
                    <button onClick={() => { if (window.confirm(`Yazı, ${fmt(s.t)} sürümüne döndürülsün mü? Şimdiki hali de sürüm olarak saklanır.`)) { onRestore(s); onClose(); } }}>Geri yükle</button>
                  </div>
                  {view === i && <textarea readOnly rows={8} value={s.content} />}
                </div>
              );
            })}
          </div>
        )}
        {tab === 'silinen' && (
          <div className="ed-hist">
            {trash.length === 0 && <p className="ed-hint">Silinmiş yazı yok.</p>}
            {trash.map((x) => (
              <div key={x.t} className="ed-hrow">
                <div><b>{fmt(x.t)}</b> <span>{x.nodes.filter((n) => n.type === 'file').map((n) => n.name).join(', ') || x.nodes[0]?.name}</span></div>
                <div className="ed-hbtn"><button onClick={() => { onUntrash(x); onClose(); }}>Geri getir</button></div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
