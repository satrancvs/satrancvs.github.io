import { ArrowLeft, ArrowRight, Download, Eye as EyeIcon, EyeOff, LayoutGrid, Moon, Plus, Sun, Trash2 } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import data from '../data/articles.json';
import { loadBody } from '../editor/site-drafts';
import { download } from '../editor/export';
import { extract, type Entry, type Material } from './extract';
import { toTypography } from '../lib/curly.js';
import { BOOK, captionFor, isChapter, isIssue, issueMaterial, issuesOf, partSlide, partsOf, slidesFor } from './issues';
import { blank, boardFields, BRAND, cornerText, FORMAT, FORMATS, KIND_NAME, PLATFORM_NAME, PLATFORMS, playFields, sceneSec, withFrame, X_MAX, xLength, type Format, type Kind, type Part, type Platform, type Shape, type Slide } from './slides';
import { emptyCard, ghostOf, isScratch, newScratch, scratchEntry, scratchMaterial, scratchSlides, untouched } from './scratch';
import { boxOf, drawGhost, drawSlide, hitAt, isSmall, kindOf, prepareReel, slideBlob, stickerGuide, type Hit, type Reel, type Spotted } from './draw';
import Gallery from './Gallery';
import './studio.css';

/** Metinsiz düğme: adı ipucunda ve ekran okuyucuda. */
const Icon = ({ label, children, ...p }: { label: string; children: React.ReactNode; onClick: () => void; disabled?: boolean }) => <button type="button" title={label} aria-label={label} {...p}>{children}</button>;

const ARTICLES = data as Entry[];
const ISSUES = issuesOf(ARTICLES).reverse(); // yeniden eskiye
const ENTRIES: Entry[] = [...ISSUES, ...ARTICLES];
const CHAPTERS = ARTICLES.filter(isChapter);
const GROUPS: [string, Entry[]][] = [['Sayılar', ISSUES], ...ISSUES.map((x): [string, Entry[]] => [x.title, x.whole.items]), ['Satranca ilk adım: bölümler', CHAPTERS]];
const KEY = (id: string) => `sv-studio:${id}`;
type Sets = Record<Format, Slide[]>;
type Texts = Record<Platform, string>;
/** `text`: yalnızca Instagram varken kaydedilmiş açıklama. */
type Saved = { sets: Partial<Sets>; texts?: Texts; text?: string; /** Boş kartlarla başlanan çalışmada yapıştırılan oyunlar. */ pgn?: string; /** Son kayıt ve bırakılan yer (biçim, slayt). */ at?: number; view?: { format: Format; slide: number } };
const unit = (f: Format) => (FORMAT[f].video ? 'sahne' : ({ post: 'slayt', story: 'kare', wide: 'görsel', reel: 'sahne' } as Record<Shape, string>)[FORMAT[f].shape]);
const make = (a: Entry, m: Material): Sets => Object.fromEntries(FORMATS.map((f) => [f, isScratch(a.id) ? scratchSlides(f) : slidesFor(a, m, f)])) as Sets;
const EMPTY = Object.fromEntries(FORMATS.map((f) => [f, []])) as unknown as Sets;
const textsOf = (a: Entry, s: Sets, m: Material): Texts => (isScratch(a.id) ? { instagram: '', x: '', facebook: '' } : { instagram: captionFor(a, s.post, m), x: captionFor(a, s.xpost, m, 'x'), facebook: captionFor(a, s.fbpost, m, 'facebook') });
/** Platform değişince karşılığı olan biçim: post ↔ görsel, reel ↔ video. */
const sameIn = (p: Platform, f: Format) => { const l = FORMATS.filter((x) => FORMAT[x].platform === p); return l.find((x) => FORMAT[x].shape === FORMAT[f].shape) ?? l.find((x) => FORMAT[x].video === FORMAT[f].video)!; };
const materialOf = async (a: Entry) => extract(a, await loadBody(a), (src) => (kindOf(src) ?? 'h') !== 'h');
/** Yazının malzemesi; sayıda bütün yazılarınki bir arada. */
const load = async (a: Entry): Promise<Material> => (isIssue(a) ? issueMaterial(await Promise.all(a.whole.items.map(async (x) => ({ a: x, m: await materialOf(x) })))) : materialOf(a));
const secs = (n: number) => n.toLocaleString('tr', { maximumFractionDigits: 1 });
const clock = (t: number) => new Date(t).toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' });
const read = (id: string): Saved | null => { try { return JSON.parse(localStorage.getItem(KEY(id)) ?? 'null'); } catch { return null; } };

/** Önizlemede imlecin altındaki öğe çerçevelenir; tıklanınca `onPick` onun ayarını açar. Çerçeve sayfadadır, görsele girmez. */
function useHot(hits: () => Hit[], key: string, onPick?: (p: Spotted) => void) {
  const [box, setBox] = useState<React.CSSProperties | null>(null);
  useEffect(() => setBox(null), [key]); // slayt değişince eski çerçeve kalmasın
  if (!onPick) return { on: {}, frame: null };
  const find = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget; const r = el.getBoundingClientRect(); const k = r.width / el.width; const h = hitAt(hits(), (e.clientX - r.left) / k, (e.clientY - r.top) / k);
    // Çerçeve tuvalin dışına taşmaz.
    const x0 = h ? Math.max(0, h.x * k - 5) : 0; const y0 = h ? Math.max(0, h.y * k - 5) : 0;
    setBox(h ? { left: el.offsetLeft + x0, top: el.offsetTop + y0, width: Math.min(r.width, (h.x + h.w) * k + 5) - x0, height: Math.min(r.height, (h.y + h.h) * k + 5) - y0 } : null); return h;
  };
  return { on: { onPointerMove: find, onPointerLeave: () => setBox(null), onClick: (e: React.MouseEvent<HTMLCanvasElement>) => { const h = find(e); if (h) onPick(h.part); }, style: { cursor: box ? 'pointer' : undefined } }, frame: box && <span className="st-hit" style={box} /> };
}

function Canvas({ s, i, n, f, w = boxOf(f).W, guide, ghost, onError, onPick }: { s: Slide; i: number; n: number; f: Format; w?: number; guide?: boolean; ghost?: boolean; onError?: (e: string) => void; onPick?: (p: Spotted) => void }) {
  const ref = useRef<HTMLCanvasElement>(null); const run = useRef(0); const hits = useRef<Hit[]>([]);
  const key = JSON.stringify(s); const hot = useHot(() => hits.current, key, onPick);
  useEffect(() => {
    const me = ++run.current; const t = setTimeout(async () => {
      const cv = document.createElement('canvas'); let spots: Hit[];
      try { spots = await drawSlide(cv, s, i, n, f); if (ghost && untouched(s)) spots = [...spots, ...await drawGhost(cv.getContext('2d')!, ghostOf(s), i, n, f)]; if (guide) stickerGuide(cv.getContext('2d')!, s); } catch (e) { onError?.(String(e)); return; }
      const el = ref.current; if (me !== run.current || !el) return;
      hits.current = spots;
      el.width = w; el.height = Math.round((cv.height * w) / cv.width); const x = el.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, el.width, el.height); el.dataset.ready = '1';
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, i, n, w, f, guide]);
  return <><canvas ref={ref} width={w} height={(w * boxOf(f).H) / boxOf(f).W} {...hot.on} />{hot.frame}</>;
}

/** Reel önizlemesi: MP4 ile aynı kareler. Sahne seçilince o sahnenin yerleşmiş hali gösterilir. */
function Player({ slides, at, f, onScene, onError, onPick }: { slides: Slide[]; at: number; f: Format; onScene: (i: number) => void; onError: (e: string) => void; onPick: (p: Spotted) => void }) {
  const ref = useRef<HTMLCanvasElement>(null); const reel = useRef<Reel | null>(null); const [t, setT] = useState(0); const [total, setTotal] = useState(0); const [on, setOn] = useState(false);
  const now = useRef(0); const hot = useHot(() => reel.current?.hits(now.current) ?? [], `${at}${JSON.stringify(slides)}`, (p) => { setOn(false); onPick(p); }); const scene = useRef(at); const key = JSON.stringify(slides);
  const show = (x: number) => { now.current = x; const c = ref.current?.getContext('2d'); if (c && reel.current) reel.current.frame(c, x); setT(x); };
  const sceneAt = (x: number) => { const s = reel.current?.starts ?? [0]; let i = s.length - 1; while (i && s[i] > x) i--; return i; };
  const settle = (i: number) => (reel.current ? reel.current.starts[i] + Math.min(0.8, sceneSec(slides[i]) / 2) : 0);
  useEffect(() => {
    let live = true; const h = setTimeout(() => prepareReel(slides, f).then((r) => { if (!live) return; reel.current = r; setTotal(r.total); const i = scene.current; show(sceneAt(now.current) === i && now.current ? Math.min(now.current, r.total) : settle(i)); if (ref.current) ref.current.dataset.ready = '1'; }, (e) => live && onError(String(e))), 80);
    return () => { live = false; clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Şeritten sahne seçilince oraya git (oynatma sırasında ilerleyen seçim buraya takılmaz: `scene`).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (scene.current !== at) { scene.current = at; setOn(false); show(settle(at)); } }, [at]);
  const go = (x: number) => { show(x); const i = sceneAt(x); if (i !== scene.current) { scene.current = i; onScene(i); } };
  useEffect(() => {
    if (!on) return; let id = 0; const t0 = performance.now() - now.current * 1000;
    const tick = () => { const x = (performance.now() - t0) / 1000; if (!reel.current || x >= reel.current.total) { go(Math.max(0, (reel.current?.total ?? 0) - 0.001)); setOn(false); return; } go(x); id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick); return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  return <>
    <canvas ref={ref} width={boxOf(f).W} height={boxOf(f).H} {...hot.on} />{hot.frame}
    <div className="st-play"><button onClick={() => { if (!on && now.current >= total - 0.05) go(0); setOn(!on); }}>{on ? 'Durdur' : 'Oynat'}</button><input type="range" aria-label="Zaman" min={0} max={total || 1} step={0.03} value={t} onChange={(e) => { setOn(false); go(+e.target.value); }} /><span>{secs(t)} / {secs(total)} sn</span></div>
  </>;
}

/** Göster/gizle düğmesi (göz): gizlenen öğe görselden kalkar, ayarı ve metni durur. */
type Eye = { part: Part; name: string; off: boolean; toggle: () => void };
const EyeButton = ({ name, off, toggle }: Omit<Eye, 'part'>) => <button type="button" className="st-eye" title={`${name}: ${off ? 'göster' : 'gizle'}`} aria-label={`${name} görünsün`} aria-pressed={!off} onClick={toggle}>{off ? <EyeOff size={16} /> : <EyeIcon size={16} />}</button>;
const Row = (e: Eye) => <div data-part={e.part} className={`st-part${e.off ? ' off' : ''}`}><span>{e.name}</span><EyeButton {...e} /></div>;
function Field({ label, value, onChange, rows = 1, hint, eye, extra }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string; eye?: Eye; extra?: React.ReactNode }) {
  const id = useId(); const p = { id, value, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return <div data-part={eye?.part} className={`st-field${eye?.off ? ' off' : ''}`}><div className="st-part"><label htmlFor={id}>{label}</label>{!eye?.off && extra}{eye && <EyeButton {...eye} />}</div>{!eye?.off && <>{rows > 1 ? <textarea rows={rows} {...p} /> : <input {...p} />}{hint && <small>{hint}</small>}</>}</div>;
}
const Range = ({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) => (
  <label className="st-range"><span>{label}</span><input type="range" min={min} max={max} step={0.01} value={value} onChange={(e) => onChange(+e.target.value)} /></label>
);

function Inspector({ s, i, n, m, f, set, frameAll, pgn, setPgn }: { s: Slide; i: number; n: number; m: Material; f: Format; set: (p: Partial<Slide>) => void; frameAll: () => void; pgn: string; setPgn?: (t: string) => Material }) {
  const eye = (k: Part, name: string): Eye => ({ part: k, name, off: !!s.off?.[k], toggle: () => set({ off: { ...s.off, [k]: !s.off?.[k] } }) });
  const [bi, setBi] = useState(-1); const b = m.boards[bi];
  const shape = FORMAT[f].shape; const game = s.kind === 'konum' || s.kind === 'oyun';
  // Slayttaki konumun hangi oyundan geldiğini bul (hamle sürgüsü için).
  useEffect(() => { if (game) setBi(m.boards.findIndex((x) => x.positions.some((p) => p.fen === s.fen))); }, [s.id, game, s.fen, m]);
  const ply = b ? b.positions.findIndex((p) => p.fen === s.fen) : -1;
  const hasPhoto = s.kind === 'kapak' || s.kind === 'fotograf';
  const upload = (f?: File) => {
    if (!f) return; const url = URL.createObjectURL(f); const im = new Image();
    im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); set({ photo: c.toDataURL('image/jpeg', 0.88), credit: '', fx: 0.5, fy: 0.5, zoom: 1 }); };
    im.onerror = () => { URL.revokeObjectURL(url); alert('Bu dosya bir görsel olarak açılamadı.'); }; im.src = url;
  };
  return (
    <div className="st-form">
      <Field label="Üst etiket" value={s.label} onChange={(label) => set({ label })} eye={eye('label', 'Üst etiket')} />
      {s.photo && !s.off?.label && (s.kind === 'kapak' || s.kind === 'fotograf') && !isSmall(s.photo) && shape !== 'wide' && (shape !== 'post' || s.light) && <Row {...eye('labelBg', 'Üst etiketin zemini')} />}
      <Field label={s.kind === 'alinti' ? 'Alıntı' : 'Başlık / metin'} rows={5} value={s.title} onChange={(title) => set({ title })} hint="*yıldız arası* turuncu italik olur. Punto metne göre kendiliğinden ayarlanır." eye={eye('title', s.kind === 'alinti' ? 'Alıntı' : 'Başlık / metin')} />
      {s.kind === 'alinti' && <Row {...eye('quote', 'Tırnak işareti')} />}
      {s.kind === 'alinti' && m.quotes.length > 0 && (
        <details className="st-pick"><summary>Alıntılar ({m.quotes.length})</summary>{m.quotes.map((q, k) => <button key={k} onClick={() => set({ title: q.text, source: q.source })}>{q.text.replace(/\*/g, '')}<small>{q.source} · {q.text.length} karakter</small></button>)}</details>
      )}
      {(s.kind === 'metin' || s.kind === 'fotograf') && m.lines.length > 0 && (
        <details className="st-pick"><summary>Vurgulu cümleler ({m.lines.length})</summary>{m.lines.map((q, k) => <button key={k} onClick={() => set({ title: q })}>{q.replace(/\*/g, '')}</button>)}</details>
      )}
      {s.kind === 'liste' && <><Field label="Yazılar" rows={11} value={s.body} onChange={(body) => set({ body })} hint="Her satırda bir yazı: Başlık | Yazar" eye={eye('body', 'Yazılar')} /><div className="st-parts"><Row {...eye('nums', 'Kare numaraları (a1, b2…)')} /><Row {...eye('authors', 'Yazar adları')} /><Row {...eye('lines', 'Ara çizgiler')} /></div></>}
      {(s.kind === 'metin' || s.kind === 'kapanis') && <Field label="Alt metin" rows={3} value={s.body} onChange={(body) => set({ body })} eye={eye('body', 'Alt metin')} />}
      {(s.kind === 'kapak' || s.kind === 'kapanis') && <Field label="Yazar satırı" value={s.source} onChange={(source) => set({ source })} eye={eye('source', 'Yazar satırı')} />}
      {(s.kind === 'alinti' || game) && <Field label={s.kind === 'alinti' ? 'Kaynak' : 'Oyun bilgisi'} rows={2} value={s.source} onChange={(source) => set({ source })} eye={eye('source', s.kind === 'alinti' ? 'Kaynak' : 'Oyun bilgisi')} />}
      {(s.kind === 'metin' || s.kind === 'kapanis') && <Field label="Düğme" value={s.button} onChange={(button) => set({ button })} eye={eye('button', 'Düğme')} />}
      {FORMAT[f].video && <label className="st-range"><span>{s.kind === 'oyun' ? 'Düşünme süresi' : 'Süre'}: {secs(s.sec)} sn</span><input type="range" min={1.5} max={10} step={0.5} value={s.sec} onChange={(e) => set({ sec: +e.target.value })} /></label>}
      {hasPhoto && <>
        <div className="st-photos" data-part="photo">
          <button className={!s.photo ? 'on' : ''} onClick={() => set({ photo: '', credit: '' })}>Yok</button>
          {m.photos.map((p) => <button key={p.src} className={p.src === s.photo ? 'on' : ''} title={p.alt} onClick={() => set({ photo: p.src, credit: p.credit, fx: 0.5, fy: p.fy, zoom: 1 })}><img src={`/${p.src}`} alt={p.alt} loading="lazy" /></button>)}
          <label className="st-up">+ Yükle<input type="file" accept="image/*" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
        </div>
        {s.photo && <>
          {kindOf(s.photo) === 's' && <p className="st-note">Bu dosya küçük olduğu için bulanıklaşmasın diye çerçeveli çizilir.</p>}
          <Range label="Yatay konum" min={0} max={1} value={s.fx} onChange={(fx) => set({ fx })} /><Range label="Dikey konum" min={0} max={1} value={s.fy} onChange={(fy) => set({ fy })} /><Range label="Yakınlaştır" min={1} max={2.5} value={s.zoom} onChange={(zoom) => set({ zoom })} />
          <Field label="Görsel kredisi" rows={2} value={s.credit} onChange={(credit) => set({ credit })} eye={eye('credit', 'Görsel kredisi')} />
          {(!s.credit || s.off?.credit) && <p className="st-note warn">Kredi görünmüyor. CC BY lisanslı fotoğraflarda ad ve lisans yazılmalıdır.</p>}
        </>}
      </>}
      {game && setPgn && <div data-part="board"><Field label="Oyun ekle (PGN)" rows={4} value={pgn} hint={!pgn.trim() ? 'Lichess ya da ChessBase’den PGN’i yapıştırın; birden çok oyun olabilir.' : m.boards.length ? `${m.boards.length} oyun bulundu; aşağıdan seçin.` : 'Bu metinde oynanabilir bir oyun bulunamadı.'}
        onChange={(t) => { const had = m.boards.length; const b2 = setPgn(t).boards[0]; if (b2 && !had) set(s.kind === 'oyun' && b2.positions.length > 1 ? playFields(b2) : boardFields(b2)); }} /></div>}
      {s.kind === 'oyun' && <>
        <label className="st-field" data-part="board"><span>{setPgn ? 'Oyun' : 'Yazıdaki oyun'}</span><select value={bi} onChange={(e) => { const x = m.boards[+e.target.value]; if (x) set(playFields(x)); }}><option value={-1} disabled>Seçin…</option>{m.boards.map((x, k) => (x.positions.length > 1 ? <option key={k} value={k}>{k + 1}. {x.name}</option> : null))}</select></label>
        {b && ply >= 0 && <>
          <div className="st-ply"><button aria-label="Önceki hamle" disabled={ply < 1} onClick={() => set(playFields(b, ply - 1, s.line.length - 1))}>‹</button><input aria-label="Başlangıç" type="range" min={0} max={b.positions.length - 2} value={ply} onChange={(e) => set(playFields(b, +e.target.value, s.line.length - 1))} /><button aria-label="Sonraki hamle" disabled={ply >= b.positions.length - 2} onClick={() => set(playFields(b, ply + 1, s.line.length - 1))}>›</button><span>{b.positions[ply].san ?? 'Başlangıç'}</span></div>
          <p className="st-note">Soru, bu hamleden sonraki konumda sorulur.</p>
          <label className="st-range"><span>Oynanan: {s.line.length - 1} yarım hamle</span><input type="range" min={1} max={Math.min(24, b.positions.length - 1 - ply)} value={s.line.length - 1} onChange={(e) => set({ line: b.positions.slice(ply, ply + +e.target.value + 1) })} /></label>
        </>}
        <label className="st-range"><span>Hamle arası: {secs(s.moveSec)} sn</span><input type="range" min={0.6} max={3} step={0.1} value={s.moveSec} onChange={(e) => set({ moveSec: +e.target.value })} /></label>
        <label className="st-check"><input type="checkbox" checked={s.flip} onChange={(e) => set({ flip: e.target.checked })} /> Siyahın tarafından göster</label>
      </>}
      {s.kind === 'konum' && <>
        <label className="st-field" data-part="board"><span>{setPgn ? 'Oyun' : 'Yazıdaki oyun / diyagram'}</span><select value={bi} onChange={(e) => { const x = m.boards[+e.target.value]; if (x) set({ ...boardFields(x) }); }}><option value={-1} disabled>Seçin…</option>{m.boards.map((x, k) => <option key={k} value={k}>{k + 1}. {x.name}{x.positions.length > 1 ? ` (${x.positions.length - 1} yarım hamle)` : ''}</option>)}</select></label>
        {b && b.positions.length > 1 && <div className="st-ply"><button aria-label="Önceki hamle" disabled={ply < 1} onClick={() => set(boardFields(b, ply - 1))}>‹</button><input aria-label="Hamle" type="range" min={0} max={b.positions.length - 1} value={Math.max(0, ply)} onChange={(e) => set(boardFields(b, +e.target.value))} /><button aria-label="Sonraki hamle" disabled={ply >= b.positions.length - 1} onClick={() => set(boardFields(b, ply + 1))}>›</button><span>{b.positions[Math.max(0, ply)].san ?? 'Başlangıç'}</span></div>}
        <Field label="FEN" value={s.fen} onChange={(fen) => set({ fen, last: '' })} />
        <Field label="Oklar" value={s.arrows} onChange={(arrows) => set({ arrows })} hint="Örnek: e2e4 g1f3" eye={eye('arrows', 'Oklar')} />
        <label className="st-check"><input type="checkbox" checked={s.flip} onChange={(e) => set({ flip: e.target.checked })} /> Siyahın tarafından göster</label>
      </>}
      {game && <div className="st-parts"><Row {...eye('coords', 'Tahta harf ve rakamları')} />{(s.last || s.kind === 'oyun') && <Row {...eye('last', 'Son hamlenin karesi')} />}{s.kind === 'oyun' && <><Row {...eye('timer', 'Geri sayım çizgisi')} /><Row {...eye('moves', 'Oynanan hamlenin yazısı')} /></>}</div>}
      {s.kind === 'kapak' && (!s.photo || isSmall(s.photo)) && <Row {...eye('motif', 'Kare deseni')} />}
      <h3>Alt bilgi</h3>
      <Row {...eye('logo', 'Logo')} />
      <Field label="Marka adı" value={s.brand ?? BRAND} onChange={(brand) => set({ brand })} eye={eye('brand', 'Marka adı')} hint="*yıldız arası* turuncu olur." />
      <Field label="Sağ alt yazı" value={s.corner ?? cornerText(s, i, n, f)} onChange={(corner) => set({ corner })} eye={eye('corner', 'Sağ alt yazı')} hint={s.corner === undefined ? 'Slaydın sırasına göre kendiliğinden yazılır; değiştirirseniz sabit kalır.' : undefined}
        extra={s.corner !== undefined && <button type="button" className="st-link" onClick={() => set({ corner: undefined })}>Otomatiğe dön</button>} />
      <Row {...eye('rule', 'Alt çizgi')} />
      {shape === 'story' && <Row {...eye('sticker', 'Bağlantı çıkartması boşluğu')} />}
      <button type="button" onClick={frameAll} disabled={n < 2}>Alt bilgiyi tümüne uygula</button>
    </div>
  );
}

const idFromUrl = () => { const q = new URLSearchParams(location.search).get('yazi'); return q && (isScratch(q) || ENTRIES.some((a) => a.id === q)) ? q : ''; };

/** Adres `?yazi=<id>` ise o yazı, değilse bütün yazıların menüsü (tarayıcının geri düğmesi de menüye döner). */
export default function StudioApp() {
  const [id, setId] = useState(idFromUrl);
  useEffect(() => { history.scrollRestoration = 'manual'; const f = () => setId(idFromUrl()); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const go = (x: string) => { history.pushState(null, '', x ? `?yazi=${x}` : location.pathname); setId(x); };
  return id ? <Studio id={id} setId={go} /> : <Gallery issues={ISSUES} all={ENTRIES} onOpen={go} onBlank={() => go(newScratch())} />;
}

function Studio({ id, setId }: { id: string; setId: (id: string) => void }) {
  const own = isScratch(id); const a = useMemo(() => (own ? scratchEntry(id) : ENTRIES.find((x) => x.id === id)!), [id, own]);
  const [pgn, setPgn] = useState('');
  const [m, setM] = useState<Material | null>(null);
  const [format, setFormat] = useState<Format>('post'); const [sets, setSets] = useState<Sets>(EMPTY); const slides = sets[format]; const { platform, shape, video: isVideo, max, file, limit = 90 } = FORMAT[format];
  const setSlides = (f: (l: Slide[]) => Slide[]) => { setSets((x) => ({ ...x, [format]: f(x[format]) })); };
  const [texts, setTexts] = useState<Texts>({ instagram: '', x: '', facebook: '' }); const text = texts[platform]; const setText = (t: string) => setTexts((x) => ({ ...x, [platform]: t })); const [sel, setSel] = useState('');
  const [made, setMade] = useState<{ f: Format; file: File } | null>(null); const video = made?.f === format ? made.file : null; const [prog, setProg] = useState(-1); const stop = useRef<AbortController | null>(null);
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const loaded = useRef(''); /** Açıldığı andaki hali: değişmediyse kaydedilmez. */ const base0 = useRef(''); const [saved, setSaved] = useState<number | 'bekliyor' | 'olmadı' | null>(null); const pending = useRef<(() => void) | null>(null);
  // Yazıdan (menüye ya da başka yazıya) çıkarken bekleyen kayıt hemen yazılır, süren video üretimi durur.
  useEffect(() => () => { pending.current?.(); pending.current = null; stop.current?.abort(); }, [id]);
  // Sayfa yenilenir, kapanır ya da telefonda arka plana geçerken de.
  useEffect(() => {
    const flush = () => pending.current?.(); const hide = () => { if (document.hidden) flush(); };
    addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide); return () => { removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); };
  }, []);
  useEffect(() => {
    let live = true; setM(null); loaded.current = '';
    window.scrollTo(0, 0);
    const old = read(id); const games = own ? old?.pgn ?? '' : ''; setPgn(games);
    (own ? Promise.resolve(scratchMaterial(id, games)) : load(a)).then((mat) => {
      if (!live) return; // Eski kayıtlarda olmayan biçimler (X, Facebook) yazıdan üretilir, ötekilere dokunulmaz.
      const sl = { ...make(a, mat), ...(old?.sets?.reel?.length ? old.sets : {}) }; const auto = textsOf(a, sl, mat);
      const tx = { ...auto, ...(old?.text !== undefined ? { instagram: old.text } : {}), ...old?.texts }; const v = old?.view && FORMAT[old.view.format] ? old.view : null;
      setM(mat); setSets(sl); setTexts(tx); if (v) setFormat(v.format); setSel(v ? sl[v.format][v.slide]?.id ?? '' : ''); loaded.current = id; base0.current = JSON.stringify([sl, tx, games]); setSaved(old?.at ?? null);
    }).catch(() => live && setMsg('Yüklenemedi. Sayfayı yenileyin.'));
    return () => { live = false; };
  }, [id, a, own]);
  useEffect(() => {
    if (loaded.current !== id || !slides.length) return;
    // Hiç değiştirilmemiş yazı kaydedilmez: sonra açılınca yazının güncel halinden üretilir. Kaydı olan çalışmada bırakılan yer de saklanır.
    if (JSON.stringify([sets, texts, pgn]) === base0.current && !read(id)?.at) { pending.current = null; return; }
    const save = () => { pending.current = null; const now = Date.now(); const view = { format, slide: Math.max(0, slides.findIndex((s) => s.id === sel)) }; try { localStorage.setItem(KEY(id), JSON.stringify({ sets, texts, ...(own ? { pgn } : {}), at: now, view })); setSaved(now); void navigator.storage?.persist?.().catch(() => undefined); } catch { setSaved('olmadı'); setMsg('Tarayıcının depolama alanı dolu: değişiklikler kaydedilemedi, görselleri indirin.'); } };
    pending.current = save; setSaved('bekliyor'); const t = setTimeout(save, 300);
    return () => clearTimeout(t);
  }, [id, own, pgn, sets, slides, texts, format, sel]);
  // Yazı ya da reel değişince hazır video eskir; süren kodlama iptal edilir.
  useEffect(() => { setMade(null); stop.current?.abort(); }, [id, sets.reel, sets.xvideo, sets.fbreel]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 5000); return () => clearTimeout(t); }, [msg]);

  const at = Math.max(0, slides.findIndex((s) => s.id === sel)); const cur = slides[at];
  const set = (p: Partial<Slide>) => setSlides((l) => l.map((s) => (s.id === cur.id ? { ...s, ...p } : s)));
  const move = (d: number) => setSlides((l) => { const x = [...l]; const [s] = x.splice(at, 1); x.splice(at + d, 0, s); return x; });
  // Görselde tıklanan öğe: sağ paneldeki ayarı ortaya kayar, vurgulanır, metni varsa imleç oraya geçer. Panelde başka bir ayara geçilince vurgu da geçer.
  const side = useRef<HTMLElement>(null);
  const light = (el: Element | null) => { side.current?.querySelectorAll('[data-active]').forEach((x) => x.removeAttribute('data-active')); el?.setAttribute('data-active', ''); };
  const pick = (p: Spotted) => {
    const el = side.current?.querySelector<HTMLElement>(`[data-part="${p}"]`); if (!el) return;
    // Dokunmatikte klavye açılıp görseli kapatmasın.
    if (matchMedia('(pointer: fine)').matches) el.querySelector<HTMLElement>('textarea, input:not([type]), select')?.focus({ preventScroll: true });
    light(el); el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  // Kitabın sayfasında ve bölümlerinde, altta bölüm listesi.
  const book = id === BOOK || isChapter(a);
  const follow = (x: string) => (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); setId(x); window.scrollTo(0, 0); };
  const parts = m ? partsOf(m) : [];
  const add = (what: string) => {
    if (!m) return; const part = parts.find((p) => `yazi:${p.a.id}` === what); const kind = what as Kind;
    // Sayıda bir tür hazır slaytlarda yoksa yazılarınkinden alınır.
    const from = () => { for (const [e, x] of [[a, m], ...parts.map((p) => [p.a, p.m])] as [Entry, Material][]) for (const f of [format, 'post'] as Format[]) { const s = slidesFor(e, x, f).find((y) => y.kind === kind); if (s) return s; } };
    const base = part ? partSlide(part) : own ? emptyCard(kind) : from();
    const s = withFrame(base ?? blank(kind, { label: 'YAZIDAN', title: 'Metin' }), { ...cur, corner: undefined }); s.light = !!cur.light; setSlides((l) => [...l.slice(0, at + 1), s, ...l.slice(at + 1)]); setSel(s.id);
  };
  const del = () => { const next = slides[at + 1] ?? slides[at - 1]; setSlides((l) => l.filter((s) => s.id !== cur.id)); setSel(next.id); };
  const reset = () => { if (!m || !confirm(own ? 'Bu çalışmadaki bütün kartlar ve metinler silinip boş kartlara dönülsün mü?' : `${isIssue(a) ? 'Bu sayı' : 'Bu yazı'} için yaptığınız değişiklikler silinip bütün platformların görselleri ve metinleri yeniden üretilsin mi?`)) return; const sl = make(a, m); const tx = textsOf(a, sl, m); localStorage.removeItem(KEY(id)); base0.current = JSON.stringify([sl, tx, '']); setSaved(null); setSets(sl); setTexts(tx); setSel(''); if (own) { setPgn(''); setM(scratchMaterial(id, '')); } };
  const base = own ? 'satrancvs' : id;
  const name = (i: number) => `${base}-${file}-${String(i + 1).padStart(2, '0')}.png`;
  const work = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { if ((e as Error).name !== 'AbortError') setMsg(`Olmadı: ${(e as Error).message}`); } finally { setBusy(false); } };
  const one = () => work(async () => download(name(at), await slideBlob(cur, at, slides.length, format), 'image/png'));
  const all = () => work(async () => {
    const files: Record<string, Uint8Array> = { 'aciklama.txt': new TextEncoder().encode(text) };
    for (let i = 0; i < slides.length; i++) files[name(i)] = new Uint8Array(await (await slideBlob(slides[i], i, slides.length, format)).arrayBuffer());
    download(`${base}-${file}.zip`, new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }), 'application/zip');
  });
  // Telefonda görseller paylaşım menüsünden doğrudan Instagram'a gönderilebilir.
  const canShare = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
  const share = () => work(async () => { const files: File[] = []; for (let i = 0; i < slides.length; i++) files.push(new File([await slideBlob(slides[i], i, slides.length, format)], name(i), { type: 'image/png' })); await navigator.share({ files }); });
  // Reel: önce kodlanır, sonra paylaşılır (tarayıcı paylaşımı yalnızca dokunuştan hemen sonra kabul eder, kodlama ise uzun sürer).
  const render = () => work(async () => {
    const ac = new AbortController(); stop.current = ac; setProg(0); setMade(null);
    try { const { reelBlob } = await import('./video'); const f = new File([await reelBlob(slides, setProg, ac.signal, format)], `${base}-${file}.mp4`, { type: 'video/mp4' }); setMade({ f: format, file: f }); if (!canShare) download(f.name, f, 'video/mp4'); }
    finally { setProg(-1); }
  });
  const total = slides.reduce((n, s) => n + sceneSec(s), 0);
  const copy = () => navigator.clipboard.writeText(text).then(() => setMsg('Açıklama kopyalandı.'), () => setMsg('Kopyalanamadı; metni elle seçin.'));

  return (
    <div className={`st${book ? ' has-book' : ''}`}>
      <header className="st-top">
        <h1 className="st-brand"><img src="/favicon.svg" alt="" width={26} height={26} /><span>Satranç <em>vs.</em></span><small>Stüdyo</small></h1>
        <span className="st-icons"><Icon label="Tüm yazılar" onClick={() => setId('')}><LayoutGrid size={18} /></Icon></span>
        <select aria-label="Yazı" value={id} onChange={(e) => setId(e.target.value)}>{own && <option value={id}>Boş kartlar</option>}{GROUPS.map(([g, l]) => <optgroup key={g} label={g}>{l.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</optgroup>)}</select>
        <div className="st-tabs" role="group" aria-label="Platform">{PLATFORMS.map((p) => <button key={p} aria-pressed={p === platform} className={p === platform ? 'on' : ''} onClick={() => { if (p !== platform) { setFormat(sameIn(p, format)); setSel(''); } }}>{PLATFORM_NAME[p]}</button>)}</div>
        <div className="st-tabs" role="group" aria-label="Biçim">{FORMATS.filter((f) => FORMAT[f].platform === platform).map((f) => <button key={f} aria-pressed={f === format} className={f === format ? 'on' : ''} onClick={() => { setFormat(f); setSel(''); }}>{FORMAT[f].name}</button>)}</div>
        <span className="st-gap" />
        {saved && <span className={`st-saved${saved === 'olmadı' ? ' warn' : ''}`} title="Değişiklikler bu tarayıcıya kendiliğinden kaydedilir.">{saved === 'bekliyor' ? 'Kaydediliyor…' : saved === 'olmadı' ? 'Kaydedilemedi' : `Kaydedildi ${clock(saved)}`}</span>}
        <button onClick={reset} disabled={!m}>{own ? 'Baştan başla' : 'Yeniden üret'}</button>
        {!isVideo ? <>
          {canShare && <button onClick={share} disabled={!m || busy}>Paylaş</button>}
          <button className="main" onClick={all} disabled={!m || busy}>{busy ? 'Hazırlanıyor…' : `Tümünü indir (${slides.length})`}</button>
        </> : prog >= 0 ? <><progress value={prog} max={1} aria-label="Video üretimi" /><span>%{Math.round(prog * 100)}</span><button onClick={() => stop.current?.abort()}>İptal</button></> : <>
          {video && canShare && <button onClick={() => work(() => navigator.share({ files: [video] }))}>Paylaş</button>}
          {video ? <button className="main" onClick={() => download(video.name, video, 'video/mp4')}>MP4’ü indir ({secs(video.size / 1e6)} MB)</button> : <button className="main" onClick={render} disabled={!m || busy}>MP4 oluştur ({secs(total)} sn)</button>}
        </>}
      </header>
      {msg && <div className="st-msg" role="status">{msg}</div>}
      {!m || !cur ? <p className="st-wait">Yazı yükleniyor…</p> : <main className="st-main">
        <nav className="st-strip" aria-label="Slaytlar">
          {slides.map((s, i) => <button key={s.id} className={s.id === cur.id ? 'on' : ''} onClick={() => setSel(s.id)} aria-label={`${i + 1}. ${unit(format)}: ${KIND_NAME[s.kind]}`}><Canvas s={s} i={i} n={slides.length} f={format} w={320} ghost={own} /><span>{i + 1} · {s.name ?? KIND_NAME[s.kind]}{isVideo && ` · ${secs(sceneSec(s))} sn`}</span></button>)}
        </nav>
        <section className="st-stage">
          <div className="st-tools st-icons">
            <span className="st-plus" title="Ekle"><Plus size={18} aria-hidden /><select className="st-add" aria-label="Ekle" value="" disabled={slides.length >= max} onChange={(e) => add(e.target.value)}><option value="" disabled>Ne eklensin?</option>{Object.entries(KIND_NAME).filter(([k]) => k !== 'oyun' || (isVideo && (own || m.boards.some((x) => x.positions.length > 1)))).filter(([k]) => k !== 'liste' || own || isIssue(a)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}{parts.length > 0 && <optgroup label="Yazı tanıtımı">{parts.map((p) => <option key={p.a.id} value={`yazi:${p.a.id}`}>{p.a.title}</option>)}</optgroup>}</select></span>
            <Icon label="Öne al" onClick={() => move(-1)} disabled={at === 0}><ArrowLeft size={18} /></Icon>
            <Icon label="Arkaya al" onClick={() => move(1)} disabled={at === slides.length - 1}><ArrowRight size={18} /></Icon>
            <Icon label="Sil" onClick={del} disabled={slides.length < 2}><Trash2 size={18} /></Icon>
            {!isVideo && <Icon label="Yalnızca bunu indir" onClick={one} disabled={busy}><Download size={18} /></Icon>}
          </div>
          {isVideo ? <Player key={`${id}-${format}`} f={format} slides={slides} at={at} onScene={(i) => setSel(slides[i].id)} onError={setMsg} onPick={pick} /> : <Canvas s={cur} i={at} n={slides.length} f={format} guide={shape === 'story'} ghost={own} onError={setMsg} onPick={pick} />}
          {shape === 'story' && !cur.off?.sticker && <p className="st-note">Kesik çizgili alan indirilen görselde görünmez; hikâyede bağlantı çıkartmasını oraya koyun.</p>}
          {format === 'xpost' && <p className="st-note">X bir gönderide en çok 4 görsel gösterir; birden çok görseli akışta kırpabilir, tıklanınca tamamı açılır.</p>}
          {isVideo && <p className="st-note">Video sessizdir{platform === 'x' ? '.' : `; müziği ${platform === 'facebook' ? 'Facebook’ta' : 'Instagram’da'} ekleyin.`} {total > limit && `Uzunluk ${limit} saniyeyi geçiyor.`}</p>}
        </section>
        <aside className="st-side" ref={side} onFocus={(e) => { const el = (e.target as Element).closest('[data-part]'); if (el) light(el); }}>
          <h2>{at + 1}. {unit(format)} · {cur.name ?? KIND_NAME[cur.kind]}</h2>
          <div className="st-theme"><div className="st-icons"><Icon label={cur.light ? 'Koyu temaya geç' : 'Açık temaya geç'} onClick={() => set({ light: !cur.light })}>{cur.light ? <Moon size={18} /> : <Sun size={18} />}</Icon></div>
            <button disabled={slides.every((s) => !!s.light === !!cur.light)} onClick={() => setSlides((l) => l.map((s) => ({ ...s, light: !!cur.light })))}>Tümüne uygula</button></div>
          <Inspector key={cur.id} s={cur} i={at} n={slides.length} m={m} f={format} set={set} pgn={pgn} setPgn={own ? (t) => { const x = scratchMaterial(id, t); setPgn(t); setM(x); return x; } : undefined} frameAll={() => { setSlides((l) => l.map((s) => withFrame(s, cur))); setMsg('Alt bilgi ayarları bu biçimdeki bütün slaytlara uygulandı.'); }} />
          <h2>Gönderi açıklaması</h2>
          <div className="st-form"><textarea aria-label="Gönderi açıklaması" placeholder={own ? 'Gönderinin metnini buraya yazın.' : undefined} rows={12} value={text} onChange={(e) => setText(e.target.value)} />
            {platform === 'x' ? <p className={`st-note${xLength(text) > X_MAX ? ' warn' : ''}`}>{xLength(text)} / {X_MAX} karakter (bağlantı 23 sayılır)</p> : <p className={`st-note${platform === 'instagram' && text.length > 2200 ? ' warn' : ''}`}>{text.length}{platform === 'instagram' ? ' / 2200' : ''} karakter</p>}
            <div className="st-tools"><button onClick={copy}>Kopyala</button>{!own && <button onClick={() => setText(captionFor(a, slides, m, platform))}>Görsellere göre yenile</button>}</div></div>
        </aside>
      </main>}
      {book && <section className="st-book" aria-labelledby="st-book-h">
        <div className="sg-head"><h2 id="st-book-h">Kitabın bölümleri</h2><p>{id === BOOK ? `${CHAPTERS.length} bölüm` : <a href={`?yazi=${BOOK}`} onClick={follow(BOOK)}>Kitabın sayfasına dön</a>}</p></div>
        <ul className="sg-list">{CHAPTERS.map((x) => <li key={x.id}><a href={`?yazi=${x.id}`} aria-current={x.id === id ? 'page' : undefined} onClick={follow(x.id)}><small>{x.cat?.split(' · ')[1] ?? ''}</small><span>{toTypography(x.title)}</span></a></li>)}</ul>
      </section>}
    </div>
  );
}
