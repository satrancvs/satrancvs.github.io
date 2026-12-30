// Dosya → “Lichess Study’den al…”: Study'nin tamamını (ya da tek bölümünü) yeni bir yazı olarak ekler.
import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fetchStudy, LichessError } from './lichess';
import type { Study } from './study-core';

export default function StudyDialog({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (s: Study) => void }) {
  const [url, setUrl] = useState(''); const [board, setBoard] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [got, setGot] = useState<Study | null>(null);
  const close = () => { setUrl(''); setErr(''); setGot(null); onClose(); };
  const get = async () => {
    if (!url.trim() || busy) return; setBusy(true); setErr('');
    try { const s = await fetchStudy(url, { board }); onAdd(s); setGot(s); } catch (e) { setErr(e instanceof LichessError ? e.message : 'Study okunamadı.'); }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{got ? 'Yazı alındı' : 'Lichess Study’den al'}</DialogTitle>
          <DialogDescription>{got ? `“${got.title}” yeni bir yazı olarak eklendi ve açıldı.` : 'Study’nin ya da tek bir bölümünün bağlantısını yapıştırın. Tek seferlik bir kopya alınır; Study değişmez.'}</DialogDescription></DialogHeader>
        {!got ? <>
          <div className="ed-li-row">
            <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void get(); }} placeholder="https://lichess.org/study/…" aria-label="Lichess Study bağlantısı" autoFocus />
            <button className="ed-btn" disabled={!url.trim() || busy} onClick={get}>{busy ? 'Alınıyor…' : 'Getir'}</button>
          </div>
          <label className="ed-gd-opt"><input type="checkbox" checked={board} onChange={(e) => setBoard(e.target.checked)} /> Oyunlar Lichess’teki gibi tahtada izlensin</label>
          {err && <p className="ed-li-err" role="alert">{err}</p>}
        </> : <>
          <ul className="ed-gd">
            <li>{[`${got.chapters} bölüm`, got.games && `${got.games} oyun`, got.diagrams && `${got.diagrams} diyagram`].filter(Boolean).join(', ')} alındı.</li>
            {got.games > 0 && <li>Yorumlardaki hamle satırlarını “Sorunlar” sekmesinden denetleyin.</li>}
            {got.black > 0 && <li>{got.black} bölüm Siyah’ın tarafından gösteriliyordu; burada tahta Beyaz’ın tarafından çizilir.</li>}
            {got.lost > 0 && <li>{got.lost} bölümün başlangıç dizilişindeki oklar alınmadı.</li>}
            {got.variants > 0 && <li>{got.variants} bölüm standart satranç değil (Chess960 gibi); site bu oyunları gösteremeyebilir.</li>}
            <li>Dek, yazar ve dönem alanlarını sayfanın üstünde doldurun.</li>
          </ul>
          <DialogFooter><button className="ed-btn" onClick={close}>Tamam</button></DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  );
}
