import { useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { BRANCH, DIR, REPO, checkToken, getToken, setToken } from './shared-api';
import type { Conflict, SharedStatus } from './useShared';

/** Paylaşılan klasör: GitHub anahtarı, eşitleme durumu ve çakışmaların çözümü. */
export default function SharedDialog({ open, onClose, status, nameOf, onSync, onResolve }: {
  open: boolean; onClose: () => void; status: SharedStatus; nameOf: (id: string) => string;
  onSync: () => void; onResolve: (id: string, how: 'remote' | 'mine') => void;
}) {
  const [tok, setTok] = useState('');
  const [msg, setMsg] = useState('');
  const has = !!getToken();
  const save = async () => {
    setToken(tok.trim()); setTok(''); setMsg('Denetleniyor…');
    const r = await checkToken();
    setMsg(r.ok ? (r.push ? 'Anahtar geçerli: paylaşılan dosyaları yazabilirsiniz.' : 'Anahtar geçerli ama bu depoya yazma izni yok (yalnızca okuma).') : r.error ?? '');
    onSync();
  };
  const remove = () => { setToken(''); setMsg('Anahtar bu tarayıcıdan silindi.'); onSync(); };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Paylaşılan klasör</DialogTitle></DialogHeader>
        <div className="ed-share">
          <p>“Paylaşılan” klasöründeki yazılar, <code>{REPO}</code> deposunun <code>{BRANCH}</code> dalında (<code>{DIR}/</code>) durur ve editöre giren herkes tarafından açılabilir. Kaydettiğiniz değişiklik birkaç saniye içinde gönderilir, başkalarınınkiler dakikada bir (ya da <b>Şimdi eşitle</b> ile) gelir.</p>
          <p className="ed-warn"><b>Dikkat:</b> depo herkese açıktır; bu dosyalar GitHub'da <b>herkes tarafından okunabilir</b>. Yayına hazır olmayan ya da gizli kalması gereken metinleri buraya koymayın.</p>
          <div className="ed-lbl">Durum</div>
          <p className={status.kind === 'err' ? 'ed-bad' : ''}>
            {status.kind === 'syncing' ? 'Eşitleniyor…' : status.kind === 'err' ? `Hata: ${status.detail}` : status.at ? `Eşitlendi · ${new Date(status.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}` : '—'}
            {status.unsent > 0 && ` · ${status.unsent} değişiklik gönderilmedi (anahtar gerekli)`}
          </p>
          {status.conflicts.length > 0 && (
            <div className="ed-conf">
              <div className="ed-lbl">Çakışmalar</div>
              {status.conflicts.map((c: Conflict) => (
                <div key={c.id} className="ed-conf-row">
                  <span>{nameOf(c.id)} — {c.why === 'name' ? 'aynı adlı dosya zaten var' : 'başkası da değiştirmiş'}</span>
                  <button className="ed-btn" onClick={() => onResolve(c.id, 'remote')} title="Paylaşılandaki sürümü al; sizinki Sürüm geçmişine konur">Paylaşılanı al</button>
                  <button className="ed-btn" onClick={() => onResolve(c.id, 'mine')} title="Sizin sürümünüzü gönder; öncekisi GitHub geçmişinde kalır">Benimkini gönder</button>
                </div>
              ))}
            </div>
          )}
          <div className="ed-lbl">GitHub erişim anahtarı {has && <em>(kayıtlı)</em>}</div>
          <p>Paylaşılan klasöre yazmak ve yazıları sitede yayınlamak için deponun sahibi olan GitHub hesabından (<code>satrancvs</code>) bir <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">ince ayarlı anahtar</a> oluşturun: yalnızca bu depo, izin <b>Contents: Read and write</b>. Anahtar yalnızca bu tarayıcıda saklanır, sitede ya da depoda yer almaz. Bu anahtarla site de değiştirilebilir; kimseyle paylaşmayın. Anahtarsız yalnızca okuyabilirsiniz.</p>
          <div className="ed-token">
            <input type="password" autoComplete="off" placeholder={has ? '•••••••• (değiştirmek için yenisini yapıştırın)' : 'github_pat_…'} value={tok} onChange={(e) => setTok(e.target.value)} aria-label="GitHub erişim anahtarı" />
            <button className="ed-btn" disabled={!tok.trim()} onClick={save}>Kaydet</button>
            {has && <button className="ed-btn" onClick={remove}>Sil</button>}
          </div>
          {msg && <p className="ed-hint">{msg}</p>}
        </div>
        <DialogFooter><button className="ed-btn" onClick={onSync}>Şimdi eşitle</button><button className="ed-btn" onClick={onClose}>Kapat</button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
