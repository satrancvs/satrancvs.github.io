import { useEffect, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import Markdown from 'markdown-to-jsx';
import ArticleBody, { splitArticle } from '@/components/ArticleBody';
import { toTypography } from '@/lib/curly.js';
import { anchorAt, keyOf } from './doc-chunks';
import type { Meta } from './store';

/** Sitedeki yazı sayfasının aynısı: ArticleBody + site.css. Değişiklikten ~0,8 sn sonra yeniden kurulur (ChessPublica DOM'u değiştirdiği için bölüm baştan çizilir). */
export type PreviewMsg = { type: 'sv-preview'; md: string; meta?: Meta; light: boolean; cursor: number; follow: boolean };

/** Çerçevenin içindeki sayfa: üst pencereden gelen iletiyle (md, meta, tema, imleç) beslenir. */
export default function PreviewPage() {
  const [msg, setMsg] = useState<Omit<PreviewMsg, 'type'>>({ md: '', light: false, cursor: 0, follow: false });
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === 'sv-preview') setMsg(e.data); };
    window.addEventListener('message', on);
    window.parent.postMessage({ type: 'sv-preview-ready' }, location.origin);
    return () => window.removeEventListener('message', on);
  }, []);
  const { md, meta, light, cursor, follow } = msg;
  const [state, setState] = useState({ md, v: 0 });
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (md === state.md) return;
    if (!state.md && md) { setState((s) => ({ md, v: s.v + 1 })); return; }
    const id = window.setTimeout(() => {
      const top = wrap.current?.scrollTop ?? 0;
      setState((s) => ({ md, v: s.v + 1 }));
      requestAnimationFrame(() => requestAnimationFrame(() => { if (wrap.current) wrap.current.scrollTop = top; }));
    }, 800);
    return () => window.clearTimeout(id);
  }, [md]); // eslint-disable-line react-hooks/exhaustive-deps
  // Genişlik değişince (panel sürüklenir, cihaz seçilir) oyunlar yeniden çizilir: ChessPublica tahtayı çizim anındaki genişliğe göre boyutlar.
  useEffect(() => {
    let w = window.innerWidth, id = 0;
    const on = () => {
      if (Math.abs(window.innerWidth - w) < 8) return;
      w = window.innerWidth;
      window.clearTimeout(id);
      id = window.setTimeout(() => {
        const top = wrap.current?.scrollTop ?? 0;
        setState((s) => ({ ...s, v: s.v + 1 }));
        requestAnimationFrame(() => requestAnimationFrame(() => { if (wrap.current) wrap.current.scrollTop = top; }));
      }, 350);
    };
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('resize', on); window.clearTimeout(id); };
  }, []);
  // İmleç izleme: imlecin bulunduğu paragraf/başlık/oyun önizlemede görünür değilse oraya kaydırır (görünürse dokunmaz).
  useEffect(() => {
    if (!follow) return;
    const id = window.setTimeout(() => {
      const box = wrap.current;
      if (!box || box.offsetParent === null) return;
      const a = anchorAt(md, cursor);
      if (!a) return;
      const sel = a.kind === 'game' ? '.game-names' : a.kind === 'heading' ? 'h1, h2, h3, h4, h5' : 'p, li, blockquote, td, figcaption';
      const el = Array.from(box.querySelectorAll<HTMLElement>(sel)).find((e) => keyOf(e.textContent ?? '').includes(a.key));
      if (!el) return;
      const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (r.top >= b.top + b.height * 0.12 && r.bottom <= b.bottom - b.height * 0.2) return;
      box.scrollTo({ top: box.scrollTop + (r.top - b.top) - b.height * 0.3, behavior: 'smooth' });
      el.classList.add('ed-flash');
      window.setTimeout(() => el.classList.remove('ed-flash'), 1100);
    }, 250);
    return () => window.clearTimeout(id);
  }, [cursor, follow, state.v]); // eslint-disable-line react-hooks/exhaustive-deps
  const chunks = splitArticle(state.md).chunks;
  const cat = meta?.cat;
  return (
    <div ref={wrap} className={`sk ed-preview${light ? ' sk-light' : ''}`}>
      <MemoryRouter>
        <article className="max-w-[760px] mx-auto px-6 pt-12 pb-32 relative">
          {cat && <p className="f-mono text-[color:var(--accent)]">{cat}</p>}
          {meta?.title && <h1 className={`f-display text-[clamp(36px,4vw,64px)] ${cat ? 'mt-4' : ''}`}>{toTypography(meta.title)}</h1>}
          {meta?.dek && <p className="text-[1.3125rem] leading-[1.6] text-[color:rgb(var(--fg-rgb)/0.85)] mt-6"><Markdown options={{ forceInline: true }}>{toTypography(meta.dek)}</Markdown></p>}
          {(meta?.author || meta?.date) && (
            <div className="mt-6 pb-6 border-b border-[color:var(--line)]">
              <p className="f-mono text-[color:var(--mute)]">
                {meta.author && <>Yazar: {meta.author}</>}{meta.translator && ` · Türkçesi: ${meta.translator}`}{meta.date && <> · <span className="whitespace-nowrap">{meta.date}</span></>}
              </p>
            </div>
          )}
          <div className="mt-8 space-y-6 text-[1.3125rem] leading-[1.7] text-[color:rgb(var(--fg-rgb)/0.85)]">
            <ArticleBody key={state.v} chunks={chunks} />
          </div>
        </article>
      </MemoryRouter>
    </div>
  );
}
