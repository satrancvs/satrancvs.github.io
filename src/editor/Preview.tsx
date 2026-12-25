import { useEffect, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import Markdown from 'markdown-to-jsx';
import ArticleBody, { splitArticle } from '@/components/ArticleBody';
import { toTypography } from '@/lib/curly.js';
import { anchorAt, keyOf } from './doc-chunks';
import type { Meta } from './store';

/** Sitedeki yazı sayfasının aynısı: ArticleBody + site.css. Değişiklikten ~0,8 sn sonra yeniden kurulur (ChessPublica DOM'u değiştirdiği için bölüm baştan çizilir). */
export default function Preview({ md, meta, light, cursor = 0, follow = false }: { md: string; meta?: Meta; light: boolean; cursor?: number; follow?: boolean }) {
  const [state, setState] = useState({ md, v: 0 });
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (md === state.md) return;
    const id = window.setTimeout(() => {
      const top = wrap.current?.scrollTop ?? 0;
      setState((s) => ({ md, v: s.v + 1 }));
      requestAnimationFrame(() => requestAnimationFrame(() => { if (wrap.current) wrap.current.scrollTop = top; }));
    }, 800);
    return () => window.clearTimeout(id);
  }, [md]); // eslint-disable-line react-hooks/exhaustive-deps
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
