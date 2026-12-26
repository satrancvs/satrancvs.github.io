// Stüdyo'nun açılış ekranı: bütün yazılar bölümler halinde; bir karta tıklanınca o yazı açılır.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadBody } from '../editor/site-drafts';
import { toTypography } from '../lib/curly.js';
import { drawBoard, inColor, kindOf } from './draw';
import { extract, TOP_PHOTO, type Board, type Entry } from './extract';

type Section = { id: string; title: string; note: string; items: Entry[] };
const isChapter = (a: Entry) => a.slug.startsWith('satranca-ilk-adim/');
export const sectionsOf = (all: Entry[]): Section[] => [
  { id: 'yayinda', title: 'Yayındaki yazılar', note: 'Sitede herkese açık', items: all.filter((a) => !a.draft && !a.unlisted) },
  { id: 'taslaklar', title: 'Taslaklar', note: 'Henüz yayınlanmadı', items: all.filter((a) => (a.draft || a.unlisted) && !isChapter(a)) },
  { id: 'kitap', title: 'Satranca ilk adım', note: 'Kitabın bölümleri', items: all.filter((a) => (a.draft || a.unlisted) && isChapter(a)) },
].filter((s) => s.items.length);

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
let lastY = 0; // Yazıdan menüye dönünce kalınan yer.

export default function Gallery({ entries, onOpen }: { entries: Entry[]; onOpen: (id: string) => void }) {
  const sections = sectionsOf(entries);
  useLayoutEffect(() => { window.scrollTo(0, lastY); }, []);
  const open = (id: string) => (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); lastY = window.scrollY; onOpen(id); };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return (
    <div className="st sg">
      <header className="st-top">
        <h1 className="st-brand"><img src="/favicon.svg" alt="" width={26} height={26} /><span>Satranç <em>vs.</em></span><small>Stüdyo</small></h1>
        <span className="st-gap" />
        <nav className="sg-nav" aria-label="Bölümler">{sections.map((s) => <button key={s.id} onClick={() => jump(s.id)}>{s.title}</button>)}</nav>
      </header>
      <main className="sg-main">
        <p className="sg-lead">Hangi yazıyı <em>paylaşıyoruz?</em></p>
        {sections.map((s) => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
          <div className="sg-head"><h2 id={`${s.id}-h`}>{s.title}</h2><p>{s.note} · {s.items.length} {s.id === 'kitap' ? 'bölüm' : 'yazı'}</p></div>
          {s.id === 'kitap'
            ? <ul className="sg-list">{s.items.map((a) => <li key={a.id}><a href={`?yazi=${a.id}`} onClick={open(a.id)}><small>{a.cat?.split(' · ')[1] ?? ''}</small><span>{toTypography(a.title)}</span></a></li>)}</ul>
            : <ul className={`sg-grid${s.id === 'yayinda' ? ' lead' : ''}`}>{s.items.map((a) => <li key={a.id}><a href={`?yazi=${a.id}`} onClick={open(a.id)}>
              <Picture a={a} /><small>{corners(a) || 'Satranç vs.'}</small><strong>{toTypography(a.title)}</strong><span lang={a.authorLang}>{a.author}</span></a></li>)}</ul>}
        </section>)}
      </main>
    </div>
  );
}
