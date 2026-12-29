// Dosya → “Google Docs’tan al…”: bağlantıdaki belgeyi yeni bir yazı olarak ekler.
import { useState } from 'react';
import { zipSync } from 'fflate';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { download, slugify } from './export';
import { fetchDoc, GDocError, type Doc } from './gdocs';

export default function GDocDialog({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (d: Doc) => void }) {
  const [url, setUrl] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [doc, setDoc] = useState<Doc | null>(null);
  const close = () => { setUrl(''); setErr(''); setDoc(null); onClose(); };
  const get = async () => {
    if (!url.trim() || busy) return; setBusy(true); setErr('');
    try { const d = await fetchDoc(url); onAdd(d); setDoc(d); } catch (e) { setErr(e instanceof GDocError ? e.message : 'Belge okunamadı.'); }
    setBusy(false);
  };
  const photos = () => download(`${slugify(doc!.name) || 'belge'}-fotograflar.zip`, new Blob([zipSync(Object.fromEntries(doc!.photos.map((p) => [p.file, [p.data, { level: 0 }]])))]), 'application/zip');
  const n = doc ? doc.photos.length + doc.lost : 0;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{doc ? 'Yazı alındı' : 'Google Docs’tan al'}</DialogTitle>
          <DialogDescription>{doc ? `“${doc.title || doc.name || 'Belge'}” yeni bir yazı olarak eklendi ve açıldı.` : 'Belge “Bağlantıya sahip olan herkes” ile paylaşılmış olmalı. Tek seferlik bir kopya alınır; belge değişmez.'}</DialogDescription></DialogHeader>
        {!doc ? <>
          <div className="ed-li-row">
            <input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void get(); }} placeholder="https://docs.google.com/document/d/…" aria-label="Google Docs bağlantısı" autoFocus />
            <button className="ed-btn" disabled={!url.trim() || busy} onClick={get}>{busy ? 'Alınıyor…' : 'Getir'}</button>
          </div>
          {err && <p className="ed-li-err" role="alert">{err}</p>}
        </> : <>
          <ul className="ed-gd">
            {doc.games > 0 && <li>{doc.games} oyun bulundu. Hatalı hamle varsa “Sorunlar” sekmesinde görünür.</li>}
            {n > 0 && <li>{n} fotoğrafın yeri metinde işaretlendi (<code>images/…</code>), ama fotoğraflar siteye yüklenmedi.{doc.lost > 0 && ` ${doc.lost} tanesi belgeden alınamadı.`}</li>}
            {doc.comments > 0 && <li>Belgedeki {doc.comments} yorum alınmadı.</li>}
            {doc.toc && <li>Belgedeki içindekiler listesi alınmadı; site kendisi çizer.</li>}
            <li>Yazar ve dönem alanlarını sayfanın üstünde doldurun.</li>
          </ul>
          <DialogFooter>{doc.photos.length > 0 && <button className="ed-btn" onClick={photos}>Fotoğrafları indir (.zip)</button>}<button className="ed-btn" onClick={close}>Tamam</button></DialogFooter>
        </>}
      </DialogContent>
    </Dialog>
  );
}
