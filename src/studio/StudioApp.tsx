import { useEffect, useMemo, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import data from '../data/articles.json';
import { loadBody } from '../editor/site-drafts';
import { download } from '../editor/export';
import { extract, type Entry, type Material } from './extract';
import { autoSlides, blank, boardFields, caption, KIND_NAME, type Kind, type Slide } from './slides';
import { drawSlide, kindOf, slideBlob } from './draw';
import './studio.css';

const ENTRIES = data as Entry[];
const GROUPS: [string, Entry[]][] = [['Yayında', ENTRIES.filter((a) => !a.draft && !a.unlisted)], ['Yayınlanmamış', ENTRIES.filter((a) => a.draft || a.unlisted)]];
const KEY = (id: string) => `sv-studio:${id}`;
type Saved = { slides: Slide[]; text: string };
const read = (id: string): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY(id)) ?? 'null'); } catch { return null; } };
const MAX = 20; // Instagram karusel sınırı

function Canvas({ s, i, n, w = 1080, onError }: { s: Slide; i: number; n: number; w?: number; onError?: (e: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null); const run = useRef(0);
  const key = JSON.stringify(s);
  useEffect(() => {
    const me = ++run.current; const t = setTimeout(async () => {
      const cv = document.createElement('canvas');
      try { await drawSlide(cv, s, i, n); } catch (e) { onError?.(String(e)); return; }
      const el = ref.current; if (me !== run.current || !el) return;
      el.width = w; el.height = Math.round((cv.height * w) / cv.width); const x = el.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, el.width, el.height); el.dataset.ready = '1';
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, i, n, w]);
  return <canvas ref={ref} width={w} height={w * 1.25} />;
}

const Field = ({ label, value, onChange, rows = 1, hint }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string }) => (
  <label className="st-field"><span>{label}</span>{rows > 1 ? <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} /> : <input value={value} onChange={(e) => onChange(e.target.value)} />}{hint && <small>{hint}</small>}</label>
);
const Range = ({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) => (
  <label className="st-range"><span>{label}</span><input type="range" min={min} max={max} step={0.01} value={value} onChange={(e) => onChange(+e.target.value)} /></label>
);

function Inspector({ s, m, set }: { s: Slide; m: Material; set: (p: Partial<Slide>) => void }) {
  const [bi, setBi] = useState(-1); const b = m.boards[bi];
  // Slayttaki konumun hangi oyundan geldiğini bul (hamle sürgüsü için).
  useEffect(() => { if (s.kind === 'konum') setBi(m.boards.findIndex((x) => x.positions.some((p) => p.fen === s.fen))); }, [s.id, s.kind, s.fen, m]);
  const ply = b ? b.positions.findIndex((p) => p.fen === s.fen) : -1;
  const hasPhoto = s.kind === 'kapak' || s.kind === 'fotograf';
  const upload = (f?: File) => {
    if (!f) return; const url = URL.createObjectURL(f); const im = new Image();
    im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); set({ photo: c.toDataURL('image/jpeg', 0.88), credit: '', fx: 0.5, fy: 0.5, zoom: 1 }); };
    im.onerror = () => { URL.revokeObjectURL(url); alert('Bu dosya bir görsel olarak açılamadı.'); }; im.src = url;
  };
  return (
    <div className="st-form">
      <Field label="Üst etiket" value={s.label} onChange={(label) => set({ label })} />
      <Field label={s.kind === 'alinti' ? 'Alıntı' : 'Başlık / metin'} rows={5} value={s.title} onChange={(title) => set({ title })} hint="*yıldız arası* turuncu italik olur. Punto metne göre kendiliğinden ayarlanır." />
      {s.kind === 'alinti' && m.quotes.length > 0 && (
        <details className="st-pick"><summary>Yazıdaki alıntılar ({m.quotes.length})</summary>{m.quotes.map((q, k) => <button key={k} onClick={() => set({ title: q.text, source: q.source })}>{q.text.replace(/\*/g, '')}<small>{q.source} · {q.text.length} karakter</small></button>)}</details>
      )}
      {(s.kind === 'metin' || s.kind === 'fotograf') && m.lines.length > 0 && (
        <details className="st-pick"><summary>Yazıdaki vurgulu cümleler ({m.lines.length})</summary>{m.lines.map((q, k) => <button key={k} onClick={() => set({ title: q })}>{q.replace(/\*/g, '')}</button>)}</details>
      )}
      {(s.kind === 'metin' || s.kind === 'kapanis') && <Field label="Alt metin" rows={3} value={s.body} onChange={(body) => set({ body })} />}
      {(s.kind === 'kapak' || s.kind === 'kapanis') && <Field label="Yazar satırı" value={s.source} onChange={(source) => set({ source })} />}
      {(s.kind === 'alinti' || s.kind === 'konum') && <Field label={s.kind === 'alinti' ? 'Kaynak' : 'Oyun bilgisi'} rows={2} value={s.source} onChange={(source) => set({ source })} />}
      {(s.kind === 'metin' || s.kind === 'kapanis') && <Field label="Düğme" value={s.button} onChange={(button) => set({ button })} />}
      {hasPhoto && <>
        <div className="st-photos">
          <button className={!s.photo ? 'on' : ''} onClick={() => set({ photo: '', credit: '' })}>Yok</button>
          {m.photos.map((p) => <button key={p.src} className={p.src === s.photo ? 'on' : ''} title={p.alt} onClick={() => set({ photo: p.src, credit: p.credit, fx: 0.5, fy: p.fy, zoom: 1 })}><img src={`/${p.src}`} alt={p.alt} loading="lazy" /></button>)}
          <label className="st-up">+ Yükle<input type="file" accept="image/*" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
        </div>
        {s.photo && <>
          {kindOf(s.photo) === 's' && <p className="st-note">Bu dosya küçük olduğu için bulanıklaşmasın diye çerçeveli çizilir.</p>}
          <Range label="Yatay konum" min={0} max={1} value={s.fx} onChange={(fx) => set({ fx })} /><Range label="Dikey konum" min={0} max={1} value={s.fy} onChange={(fy) => set({ fy })} /><Range label="Yakınlaştır" min={1} max={2.5} value={s.zoom} onChange={(zoom) => set({ zoom })} />
          <Field label="Görsel kredisi" rows={2} value={s.credit} onChange={(credit) => set({ credit })} />
          {!s.credit && <p className="st-note warn">Kredi boş. CC BY lisanslı fotoğraflarda ad ve lisans yazılmalıdır.</p>}
        </>}
      </>}
      {s.kind === 'konum' && <>
        <label className="st-field"><span>Yazıdaki oyun / diyagram</span><select value={bi} onChange={(e) => { const x = m.boards[+e.target.value]; if (x) set({ ...boardFields(x) }); }}><option value={-1} disabled>Seçin…</option>{m.boards.map((x, k) => <option key={k} value={k}>{k + 1}. {x.name}{x.positions.length > 1 ? ` (${x.positions.length - 1} yarım hamle)` : ''}</option>)}</select></label>
        {b && b.positions.length > 1 && <div className="st-ply"><button aria-label="Önceki hamle" disabled={ply < 1} onClick={() => set(boardFields(b, ply - 1))}>‹</button><input aria-label="Hamle" type="range" min={0} max={b.positions.length - 1} value={Math.max(0, ply)} onChange={(e) => set(boardFields(b, +e.target.value))} /><button aria-label="Sonraki hamle" disabled={ply >= b.positions.length - 1} onClick={() => set(boardFields(b, ply + 1))}>›</button><span>{b.positions[Math.max(0, ply)].san ?? 'Başlangıç'}</span></div>}
        <Field label="FEN" value={s.fen} onChange={(fen) => set({ fen, last: '' })} />
        <Field label="Oklar" value={s.arrows} onChange={(arrows) => set({ arrows })} hint="Örnek: e2e4 g1f3" />
        <label className="st-check"><input type="checkbox" checked={s.flip} onChange={(e) => set({ flip: e.target.checked })} /> Siyahın tarafından göster</label>
      </>}
    </div>
  );
}

export default function StudioApp() {
  const [id, setId] = useState(() => { const q = new URLSearchParams(location.search).get('yazi'); return ENTRIES.some((a) => a.id === q) ? q! : GROUPS[0][1][0].id; });
  const a = useMemo(() => ENTRIES.find((x) => x.id === id)!, [id]);
  const [m, setM] = useState<Material | null>(null);
  const [slides, setSlides] = useState<Slide[]>([]); const [text, setText] = useState(''); const [sel, setSel] = useState('');
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const loaded = useRef('');
  useEffect(() => {
    let live = true; setM(null); loaded.current = '';
    history.replaceState(null, '', `?yazi=${id}`);
    loadBody(a).then((md) => {
      if (!live) return; const mat = extract(a, md, (src) => (kindOf(src) ?? 'h') !== 'h'); const old = read(id); const sl = old?.slides?.length ? old.slides : autoSlides(a, mat);
      setM(mat); setSlides(sl); setText(old?.text ?? caption(a, sl, mat)); setSel(sl[0].id); loaded.current = id;
    }).catch(() => live && setMsg('Yazı yüklenemedi. Sayfayı yenileyin.'));
    return () => { live = false; };
  }, [id, a]);
  useEffect(() => {
    if (loaded.current !== id || !slides.length) return;
    const t = setTimeout(() => { try { localStorage.setItem(KEY(id), JSON.stringify({ slides, text })); } catch { setMsg('Tarayıcının depolama alanı dolu: değişiklikler kaydedilemedi, görselleri indirin.'); } }, 300);
    return () => clearTimeout(t);
  }, [id, slides, text]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 5000); return () => clearTimeout(t); }, [msg]);

  const at = Math.max(0, slides.findIndex((s) => s.id === sel)); const cur = slides[at];
  const set = (p: Partial<Slide>) => setSlides((l) => l.map((s) => (s.id === cur.id ? { ...s, ...p } : s)));
  const move = (d: number) => setSlides((l) => { const x = [...l]; const [s] = x.splice(at, 1); x.splice(at + d, 0, s); return x; });
  const add = (kind: Kind) => {
    if (!m) return; const base = autoSlides(a, m).find((s) => s.kind === kind);
    const s = base ?? blank(kind, { label: 'YAZIDAN', title: 'Metin' }); setSlides((l) => [...l.slice(0, at + 1), s, ...l.slice(at + 1)]); setSel(s.id);
  };
  const del = () => { const next = slides[at + 1] ?? slides[at - 1]; setSlides((l) => l.filter((s) => s.id !== cur.id)); setSel(next.id); };
  const reset = () => { if (!m || !confirm('Bu yazı için yaptığınız değişiklikler silinip slaytlar yeniden üretilsin mi?')) return; const sl = autoSlides(a, m); setSlides(sl); setText(caption(a, sl, m)); setSel(sl[0].id); };
  const name = (i: number) => `${id}-post-${String(i + 1).padStart(2, '0')}.png`;
  const work = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { if ((e as Error).name !== 'AbortError') setMsg(`Olmadı: ${(e as Error).message}`); } finally { setBusy(false); } };
  const one = () => work(async () => download(name(at), await slideBlob(cur, at, slides.length), 'image/png'));
  const all = () => work(async () => {
    const files: Record<string, Uint8Array> = { 'aciklama.txt': new TextEncoder().encode(text) };
    for (let i = 0; i < slides.length; i++) files[name(i)] = new Uint8Array(await (await slideBlob(slides[i], i, slides.length)).arrayBuffer());
    download(`${id}-post.zip`, new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }), 'application/zip');
  });
  // Telefonda görseller paylaşım menüsünden doğrudan Instagram'a gönderilebilir.
  const canShare = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
  const share = () => work(async () => { const files: File[] = []; for (let i = 0; i < slides.length; i++) files.push(new File([await slideBlob(slides[i], i, slides.length)], name(i), { type: 'image/png' })); await navigator.share({ files }); });
  const copy = () => navigator.clipboard.writeText(text).then(() => setMsg('Açıklama kopyalandı.'), () => setMsg('Kopyalanamadı; metni elle seçin.'));

  return (
    <div className="st">
      <header className="st-top">
        <strong>Paylaşım stüdyosu</strong>
        <select aria-label="Yazı" value={id} onChange={(e) => setId(e.target.value)}>{GROUPS.map(([g, l]) => <optgroup key={g} label={g}>{l.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</optgroup>)}</select>
        <span className="st-gap" />
        <button onClick={reset} disabled={!m}>Yeniden üret</button>
        {canShare && <button onClick={share} disabled={!m || busy}>Paylaş</button>}
        <button className="main" onClick={all} disabled={!m || busy}>{busy ? 'Hazırlanıyor…' : `Tümünü indir (${slides.length})`}</button>
      </header>
      {msg && <div className="st-msg" role="status">{msg}</div>}
      {!m || !cur ? <p className="st-wait">Yazı yükleniyor…</p> : <main className="st-main">
        <nav className="st-strip" aria-label="Slaytlar">
          {slides.map((s, i) => <button key={s.id} className={s.id === cur.id ? 'on' : ''} onClick={() => setSel(s.id)} aria-label={`${i + 1}. slayt: ${KIND_NAME[s.kind]}`}><Canvas s={s} i={i} n={slides.length} w={320} /><span>{i + 1} · {KIND_NAME[s.kind]}</span></button>)}
          <select className="st-add" aria-label="Slayt ekle" value="" disabled={slides.length >= MAX} onChange={(e) => add(e.target.value as Kind)}><option value="" disabled>+ Slayt ekle</option>{Object.entries(KIND_NAME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </nav>
        <section className="st-stage">
          <div className="st-tools"><button onClick={() => move(-1)} disabled={at === 0}>← Öne al</button><button onClick={() => move(1)} disabled={at === slides.length - 1}>Arkaya al →</button><button onClick={del} disabled={slides.length < 2}>Sil</button><button onClick={one} disabled={busy}>Bu slaydı indir</button></div>
          <Canvas s={cur} i={at} n={slides.length} onError={setMsg} />
        </section>
        <aside className="st-side">
          <h2>{at + 1}. slayt · {KIND_NAME[cur.kind]}</h2>
          <Inspector key={cur.id} s={cur} m={m} set={set} />
          <h2>Gönderi açıklaması</h2>
          <div className="st-form"><textarea aria-label="Gönderi açıklaması" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
            <p className={`st-note${text.length > 2200 ? ' warn' : ''}`}>{text.length} / 2200 karakter</p>
            <div className="st-tools"><button onClick={copy}>Kopyala</button><button onClick={() => setText(caption(a, slides, m))}>Slaytlara göre yenile</button></div></div>
        </aside>
      </main>}
    </div>
  );
}
