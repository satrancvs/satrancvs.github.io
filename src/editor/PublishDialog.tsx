import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { checkMarkdown } from '@/lib/check-markdown.js';
import allowList from '../../scripts/check-games.allow.json';
import imageMeta from '../data/image-meta-lite.json';
import { ApiError, getToken } from './shared-api';
import { ACTIONS_URL, SiteMoved, deployState, loadSite, publish, type SiteState } from './publish-api';
import { buildDraft, buildPlan, diffText, diffWords, elide, missingImages, type Seg, type SiteBase } from './publish-core';
import type { FNode } from './store';

export type PubState = { fileId: string; title: string; sha: string; draft?: string; phase: 'wait' | 'ok' | 'fail' | 'replaced' | 'unknown' };
const PHASE: Record<PubState['phase'], string> = {
  wait: 'Gönderildi, yayına alınıyor… Birkaç dakika sürer; bu pencereyi kapatabilirsiniz.',
  ok: 'Yayında. Sayfa sizde eski görünüyorsa yenileyin; tarayıcı eski hali 10 dakikaya kadar tutabilir.',
  fail: 'Yayın tamamlanamadı; site önceki haliyle duruyor. Değişikliğiniz depoda, ayrıntı GitHub Actions sayfasında.',
  replaced: 'Daha yeni bir yayın bunun yerini aldı; değişikliğiniz onunla birlikte yayına girer.',
  unknown: 'Değişiklik gönderildi ama yayının durumu öğrenilemedi. GitHub Actions sayfasından bakabilirsiniz.',
};

const DRAFT_PHASE: Partial<typeof PHASE> = { wait: 'Taslak depoya kaydedildi, siteye konuyor… Birkaç dakika sürer; bu pencereyi kapatabilirsiniz.', ok: 'Taslak sitede. Listelerde görünmez; adresini bilen açabilir:', fail: 'Taslak depoya kaydedildi ama site yenilenemedi; site önceki haliyle duruyor. Ayrıntı GitHub Actions sayfasında.' };

/** Son yayının durumu: pencere kapalıyken de izlenir. */
export function usePublishState() {
  const [pub, setPub] = useState<PubState | null>(null);
  useEffect(() => {
    if (pub?.phase !== 'wait') return;
    let stop = false, n = 0, bad = 0, id = 0;
    const set = (phase: PubState['phase']) => setPub((p) => (p && p.sha === pub.sha ? { ...p, phase } : p));
    const tick = async () => {
      let s: Awaited<ReturnType<typeof deployState>> = 'wait';
      try { s = await deployState(pub.sha); bad = 0; } catch { bad++; }
      if (stop) return;
      if (s !== 'wait') set(s);
      else if (++n > 36 || bad >= 3) set('unknown'); // ~12 dk
      else id = window.setTimeout(tick, 20000);
    };
    id = window.setTimeout(tick, 5000);
    return () => { stop = true; window.clearTimeout(id); };
  }, [pub?.sha, pub?.phase]);
  return [pub, setPub] as const;
}

const Diff = ({ row }: { row: Seg[] }) => (row.every((s) => !s.text.trim()) ? <p className="ed-diff">{row.some((s) => s.t === 'add') ? <ins>boş satır eklendi</ins> : <del>boş satır silindi</del>}</p> : <p className="ed-diff">{elide(row).map((s, i) => (s.t === 'del' ? <del key={i}>{s.text}</del> : s.t === 'add' ? <ins key={i}>{s.text}</ins> : <span key={i}>{s.text}</span>))}</p>);
const why = (e: unknown) => (e instanceof ApiError
  ? e.status === 401 ? 'GitHub anahtarı geçersiz ya da süresi dolmuş.' : e.status === 403 || e.status === 404 ? 'Anahtarın bu depoya yazma izni yok (Contents: Read and write) ya da istek sınırı aşıldı.' : `GitHub: ${e.message}`
  : 'GitHub’a bağlanılamadı.');

export default function PublishDialog({ open, onClose, file, path, draft, pub, onPublished, onKey }: {
  open: boolean; onClose: () => void; file: FNode; path: string; pub: PubState | null;
  /** Taslak kaydı: yazı yayına alınmaz, `unlisted` kalır; `fresh` = sitede henüz yok. */
  draft?: { id: string; fresh: boolean };
  onPublished: (p: PubState, base: SiteBase, id: string) => void; onKey: () => void;
}) {
  const [site, setSite] = useState<SiteState | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [ask, setAsk] = useState(false);
  const has = !!getToken();
  const fresh = !!draft?.fresh; const id = draft?.id ?? file.draftId!;
  const mine = pub?.fileId === file.id && !pub.draft === !draft ? pub : null;
  const load = async () => { setSite(null); setOver(false); try { setSite(await loadSite(path, fresh)); } catch (e) { setMsg(why(e)); } };
  useEffect(() => { if (open && has) { setMsg(''); void load(); } }, [open, file.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const plan = useMemo(() => site && (fresh ? buildDraft({ id, content: file.content, meta: file.meta, siteBody: site.body, siteJson: site.json }) : buildPlan({ id, content: file.content, meta: file.meta, base: file.site, siteBody: site.body, siteJson: site.json, draft: !!draft })), [site, file, id, fresh, !!draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (plan?.body != null ? diffText(plan.siteBody, plan.body) : []), [plan]);
  const noPhoto = useMemo(() => (plan?.body != null ? missingImages(plan.body, Object.keys(imageMeta)) : []), [plan]);
  // Dosya adı id'si olan taslakta eksik fotoğraf kaydı durdurmaz (tests/editor-publish.test.js aynı kuralı kullanır); oyun hatası hep durdurur, yoksa site derlenmez.
  const loose = !!draft && path === `src/content/${id}.md`;
  const errors = useMemo(() => (!plan ? [] : [
    ...plan.errors,
    ...(plan.body !== null ? (checkMarkdown(plan.body, path.replace('src/content/', ''), allowList).errors as string[]) : []),
    ...(loose ? [] : noPhoto.map((f) => `Fotoğraf sitede yok: images/${f}`)),
  ]), [plan, path, loose, noPhoto]);
  const changed = !!plan && (plan.body !== null || plan.fields.length > 0) && !(fresh && plan.errors.length);
  const can = changed && !errors.length && !busy && (!plan.conflict.length || over);

  const title = file.meta?.title?.trim() || file.name;

  const go = async () => {
    if (!site || !plan || !can) return;
    setBusy(true); setMsg('');
    try {
      const sha = await publish(path, site, plan, draft ? `Taslak ${fresh ? 'eklendi' : 'güncellendi'}: ${title}\n\nEditörden taslak olarak kaydedildi.` : `Yazı güncellendi: ${title}\n\nEditörden yayınlandı.`, fresh);
      const slug = (JSON.parse(plan.json ?? site.json) as { id: string; slug: string }[]).find((x) => x.id === id)?.slug ?? '';
      onPublished({ fileId: file.id, title, sha, phase: 'wait', ...(draft ? { draft: slug } : {}) }, { content: file.content, meta: { ...file.meta, ...(fresh ? { slug } : {}), comments: undefined } }, id);
      setSite({ ...site, body: plan.body ?? site.body, json: plan.json ?? site.json });
    } catch (e) {
      if (e instanceof SiteMoved) { await load(); setMsg('Bu arada site değişti; hiçbir şey gönderilmedi. Karşılaştırma yenilendi, yeniden bakıp onaylayın.'); } else setMsg(why(e));
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="ed-pub">
        <DialogHeader><DialogTitle>{draft ? 'Taslak olarak kaydet' : 'Sitede yayınla'}</DialogTitle></DialogHeader>
        <div className="ed-share ed-pub-body">
          {draft && !mine && <p>{fresh ? 'Yazı sitede yeni bir taslak olur' : 'Sitedeki taslak güncellenir'}, yayına alınmaz: listelerde ve aramalarda görünmez. Gizli de değildir; adresini bilen ve herkese açık GitHub deposuna bakan okuyabilir.</p>}
          {!has && <p>{draft ? 'Kaydetmek' : 'Yayınlamak'} için bu tarayıcıya GitHub anahtarı girilmeli: depo sahibinin (<code>satrancvs</code>) hesabından, izin <b>Contents: Read and write</b>.</p>}
          {mine && <p className={mine.phase === 'fail' ? 'ed-bad' : 'ed-pub-state'} role="status">{(mine.draft && DRAFT_PHASE[mine.phase]) || PHASE[mine.phase]} {mine.draft && mine.phase === 'ok' && <a href={`https://satrancvs.com/${mine.draft}/`} target="_blank" rel="noopener noreferrer">satrancvs.com/{mine.draft} ↗</a>} {mine.phase !== 'ok' && <a href={ACTIONS_URL} target="_blank" rel="noopener noreferrer">GitHub Actions ↗</a>}</p>}
          {has && !plan && !msg && <p>Sitedeki hali alınıyor…</p>}
          {plan && !changed && !plan.errors.length && !mine && <p>{draft ? 'Kaydedilecek' : 'Yayınlanacak'} bir değişiklik yok: bu kopyada, sitedeki yazıya göre değiştirdiğiniz bir şey bulunmuyor.</p>}
          {errors.length > 0 && <div className="ed-warn" role="alert"><b>Önce düzeltilmesi gerekenler:</b><ul>{errors.slice(0, 12).map((e, i) => <li key={i}>{e}</li>)}</ul>{errors.length > 12 && <p>…ve {errors.length - 12} sorun daha.</p>}</div>}
          {changed && plan.conflict.length > 0 && (
            <div className="ed-warn" role="alert">
              <b>Bu yazı, siz kopyayı açtıktan sonra sitede de değişmiş</b> ({plan.conflict.join(', ')}). {draft ? 'Kaydederseniz' : 'Yayınlarsanız'} sitedeki o değişiklik aşağıda çizili görünen haliyle silinir.
              <label className="ed-pub-over"><input type="checkbox" checked={over} onChange={(e) => setOver(e.target.checked)} /> Okudum, sitedeki değişikliğin üstüne yaz</label>
            </div>
          )}
          {loose && noPhoto.length > 0 && <p className="ed-warn">{noPhoto.length} fotoğraf sitede yok; taslak sayfasında boş görünür: {noPhoto.slice(0, 5).map((f) => `images/${f}`).join(', ')}{noPhoto.length > 5 && '…'}</p>}
          {plan?.notes.map((n) => <p key={n} className="ed-warn">{n}</p>)}
          {changed && fresh && (
            <>
              <p>Yeni taslağın adresi: <b>satrancvs.com/taslak/{id}</b></p>
              {plan.fields.map((f) => <div key={f.key}><div className="ed-lbl">{f.label}</div><p className="ed-diff">{f.to}</p></div>)}
              <div className="ed-lbl">Metin</div><p className="ed-diff">{plan.body!.trim().split(/\s+/).length.toLocaleString('tr-TR')} sözcük</p>
            </>
          )}
          {changed && !fresh && (
            <>
              <p>Sitede şunlar değişecek (<del className="ed-del">silinen</del>, <ins className="ed-ins">eklenen</ins>):</p>
              {plan.fields.map((f) => <div key={f.key}><div className="ed-lbl">{f.label}</div><Diff row={diffWords(f.from, f.to)} /></div>)}
              {plan.body !== null && <><div className="ed-lbl">Metin</div>{rows.map((r, i) => <Diff key={i} row={r} />)}</>}
            </>
          )}
          {msg && <p className="ed-bad" role="alert">{msg}</p>}
        </div>
        <DialogFooter>
          {!has && <button className="ed-btn" onClick={onKey}>Anahtar gir…</button>}
          {changed && <button className="ed-btn" disabled={!can} onClick={() => (draft ? void go() : setAsk(true))}>{busy ? 'Gönderiliyor…' : draft ? 'Taslağı kaydet' : 'Yayınla'}</button>}
          <button className="ed-btn ghost" disabled={busy} onClick={onClose}>{changed ? 'Vazgeç' : 'Kapat'}</button>
        </DialogFooter>
        {/* Son onay: hiçbir şey bu düğmeye basılmadan gönderilmez; odak “Vazgeç”te açılır. */}
        <AlertDialog open={ask} onOpenChange={setAsk}>
          <AlertDialogContent className="ed-ask">
            <AlertDialogHeader>
              <AlertDialogTitle>Sitede yayınlanacak, emin misiniz?</AlertDialogTitle>
              <AlertDialogDescription>“{title.replace(/\s+/g, ' ')}” yazısındaki değişiklikler birkaç dakika içinde satrancvs.com’da herkese görünür.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="ed-btn ghost">Vazgeç</AlertDialogCancel>
              <AlertDialogAction className="ed-btn" onClick={() => void go()}>Evet, yayınla</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
