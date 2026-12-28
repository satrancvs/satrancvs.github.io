// Stüdyo'nun açılış ekranı: sayılar ve her sayının yazıları, yeniden eskiye; bir karta tıklanınca o yazı açılır.
import { Plus, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadBody } from '../editor/site-drafts';
import { toTypography } from '../lib/curly.js';
import { drawBoard, inColor, kindOf } from './draw';
import { COVERS, type IssueEntry } from './issues';
import { isScratch, scratchName } from './scratch';
import { accentTitle, extract, TOP_PHOTO, type Board, type Entry } from './extract';

type Pic = { src: string } | { board: Board } | null;
/** Kartın görseli: yazının ilk fotoğrafı; yoksa ilk oyunu/diyagramı; o da yoksa marka deseni (null). */
async function picOf(a: Entry): Promise<Pic> {
  if (a.photo) return { src: TOP_PHOTO.src };
  if (a.thumb) return { src: a.thumb.replace(/^\//, '') };
  const md = await loadBody(a); const src = md.match(/!\[[^\]]*\]\(\/?(images\/[^\s)]+)/)?.[1];
  if (src) return { src };
  const { boards } = extract(a, md); const board = boards.find((b) => b.puzzle) ?? boards[0];
  return board ? { board } : null;
}
const pics = new Map<string, Promise<Pic>>();
const pic = (a: Entry) => { if (!pics.has(a.id)) pics.set(a.id, picOf(a).catch(() => { pics.delete(a.id); return null; })); return pics.get(a.id)!; };

function Picture({ a }: { a: Entry }) {
  const box = useRef<HTMLSpanElement>(null); const cv = useRef<HTMLCanvasElement>(null); const [p, setP] = useState<Pic | undefined>();
  // Gövdeler yalnızca kart ekrana yaklaşınca yüklenir.
  useEffect(() => {
    let live = true;
    const io = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; io.disconnect(); pic(a).then((x) => live && setP(x)); }, { rootMargin: '400px' });
    io.observe(box.current!); return () => { live = false; io.disconnect(); };
  }, [a]);
  useEffect(() => { if (p && 'board' in p && cv.current) { const b = p.board; void drawBoard(cv.current, b.positions[b.start].fen, b.flip); } }, [p]);
  return <span ref={box} className="sg-pic" data-ready={p === undefined ? undefined : '1'}>
    {p && 'src' in p ? <img src={`/${p.src}`} alt="" loading="lazy" className={inColor(p.src) ? '' : 'gray'} style={{ objectPosition: { h: '50% 50%', v: '50% 12%', s: '50% 38%' }[kindOf(p.src) ?? 'h'] }} />
      : p ? <canvas ref={cv} /> : p === null ? <span className="sg-motif" /> : null}
  </span>;
}

const corners = (a: Entry) => (a.cats ?? (a.cat ? [a.cat] : [])).join(' · ');
const info = (x: IssueEntry) => `${x.whole.period} · ${x.whole.items.length} yazı${x.whole.upcoming ? ' · Hazırlanıyor' : ''}`;
let fromEnd = 0; const keepPlace = () => { fromEnd = window.scrollY > 200 ? document.documentElement.scrollHeight - window.scrollY : 0; }; // Yazıdan menüye dönünce kalınan yer.

/** Sayının küçük resmi: dergi PDF'inin ilk sayfası gibi, A4 oranında tek kapak (kapak yazısının fotoğrafı ve başlığı). */
function Cover({ x }: { x: IssueEntry }) {
  const own = COVERS[x.whole.no];
  if (own) return <span className="sg-page own" aria-hidden>
    <span className="sg-shot"><img src={`/${own.photo}`} alt="" loading="lazy" className={inColor(own.photo) ? '' : 'gray'} style={{ width: `${100 / own.w}%`, left: `${(-100 * own.x) / own.w}%` }} /></span>
    <span className="sg-tag">{x.whole.upcoming ? 'Yakında' : 'Yeni sayı'}</span>
    <span className="sg-low"><span className="sg-name">Satranç vs.<em>Sayı {x.whole.no}</em></span><span className="sg-when">{x.whole.period}</span><span className="sg-foot"><img src="/favicon.svg" alt="" /><span>Satranç <em>vs.</em></span></span></span></span>;
  const a = x.whole.items[0]; const [head, em] = accentTitle(a).split('*');
  return <span className="sg-page" aria-hidden><Picture a={a} />
    <span className="sg-mast"><img src="/favicon.svg" alt="" /><span>Satranç <em>vs.</em></span></span><span className="sg-no"><span>Sayı {x.whole.no}</span><span>{x.whole.period}</span></span>
    <span className="sg-line">{head}{em && <em>{em}</em>}</span></span>;
}

const KEY = 'sv-studio:';
type Work = { id: string; name: string; at: number };
/** Bu tarayıcıda yarım kalan çalışmalar (değiştirilmiş yazı ve sayılar, boş kartlarla başlananlar), son düzenlenen önce. */
const savedWork = (titles: Map<string, string>): Work[] => Object.keys(localStorage).filter((k) => k.startsWith(KEY)).flatMap((k) => {
  try {
    const id = k.slice(KEY.length); const v = JSON.parse(localStorage.getItem(k)!); const name = isScratch(id) ? scratchName(v) : titles.get(id);
    return v.at && name ? [{ id, name, at: v.at }] : [];
  } catch { return []; }
}).sort((a, b) => b.at - a.at);
const ago = (t: number) => { const d = new Date(t); const day = (x: Date) => x.toDateString(); const time = d.toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' }); return day(d) === day(new Date()) ? `bugün ${time}` : day(d) === day(new Date(Date.now() - 864e5)) ? `dün ${time}` : d.toLocaleDateString('tr', { day: 'numeric', month: 'long' }); };

export default function Gallery({ issues, all, onOpen, onBlank }: { issues: IssueEntry[]; all: Entry[]; onOpen: (id: string) => void; onBlank: () => void }) {
  const list = () => savedWork(new Map(all.map((a) => [a.id, toTypography(a.title)]))); const [works, setWorks] = useState(list);
  const drop = (x: Work) => { if (!confirm(isScratch(x.id) ? `“${x.name}” çalışması silinsin mi? Geri alınamaz.` : `“${x.name}” için stüdyoda yaptığınız değişiklikler silinsin mi? Yazının kendisine dokunulmaz.`)) return; localStorage.removeItem(KEY + x.id); setWorks(list()); };
  // Sayfanın üstündeki liste uzayabildiği için yer, sayfanın sonuna göre saklanır.
  useLayoutEffect(() => { window.scrollTo(0, fromEnd ? document.documentElement.scrollHeight - fromEnd : 0); }, []);
  const open = (id: string) => (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); keepPlace(); onOpen(id); };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return (
    <div className="st sg">
      <header className="st-top">
        <h1 className="st-brand"><img src="/favicon.svg" alt="" width={26} height={26} /><span>Satranç <em>vs.</em></span><small>Stüdyo</small></h1>
        <span className="st-gap" />
        <nav className="sg-nav" aria-label="Bölümler">{issues.map((x) => <button key={x.id} onClick={() => jump(x.id)}>{x.title}</button>)}<button onClick={() => jump('sayilar')}>Sayılar</button></nav>
      </header>
      <main className="sg-main">
        <p className="sg-lead">Ne <em>paylaşıyoruz?</em></p>
        <div className="sg-start">
          <button className="main" onClick={() => { keepPlace(); onBlank(); }}><Plus size={18} aria-hidden /> Boş kartlarla başla</button><p>Bir yazıya bağlı olmadan, sıfırdan hazırlayın.</p>
          {works.length > 0 && <div className="sg-own"><h2>Kaldığınız yerden devam edin</h2><ul>{works.map((x) => <li key={x.id}><a href={`?yazi=${x.id}`} onClick={open(x.id)}><span>{x.name}</span><small>{ago(x.at)}</small></a><button type="button" title="Sil" aria-label={`Sil: ${x.name}`} onClick={() => drop(x)}><X size={15} /></button></li>)}</ul></div>}
        </div>
        {issues.map((x) => <section key={x.id} id={x.id} aria-labelledby={`${x.id}-h`}>
          <div className="sg-head"><h2 id={`${x.id}-h`}>{x.title}</h2><p>{info(x)}</p></div>
          <ul className={`sg-grid${x.whole.upcoming ? '' : ' lead'}`}>{x.whole.items.map((a) => <li key={a.id}><a href={`?yazi=${a.id}`} onClick={open(a.id)}>
            <Picture a={a} /><small>{corners(a) || 'Satranç vs.'}</small><strong>{toTypography(a.title)}</strong><span lang={a.authorLang}>{a.author}</span></a></li>)}</ul>
        </section>)}
        <section id="sayilar" aria-labelledby="sayilar-h">
          <div className="sg-head"><h2 id="sayilar-h">Sayılar</h2><p>Bütün sayı için tek içerik</p></div>
          <ul className="sg-issues">{issues.map((x) => <li key={x.id}><a href={`?yazi=${x.id}`} onClick={open(x.id)}>
            <Cover x={x} /><span className="sg-about"><strong>{x.title}</strong><span>{info(x)}</span></span></a></li>)}</ul>
        </section>
      </main>
    </div>
  );
}
