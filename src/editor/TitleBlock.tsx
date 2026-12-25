import { useLayoutEffect, useRef } from 'react';
import type { Meta } from './store';

/** Sayfanın en üstünde: başlık, dek ve künye satırı (yazar, dönem). Siteye girecek üst bilgiyle aynı alanlardır (meta); metin gövdesine yazılmaz. */
export default function TitleBlock({ meta, onChange, onMore }: { meta?: Meta; onChange: (m: Meta) => void; onMore: () => void }) {
  const dek = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  // Başlık ve dek satırlara bölünür, alan metne göre uzar (yatay kaydırma yok). Sağ panel açılıp sütun daralınca da yeniden ölçülür.
  const fit = () => { for (const e of [title.current, dek.current]) if (e) { e.style.height = 'auto'; e.style.height = `${e.scrollHeight}px`; } };
  useLayoutEffect(fit, [meta?.title, meta?.dek]);
  useLayoutEffect(() => {
    let w = 0; const ro = new ResizeObserver(([r]) => { if (r.contentRect.width !== w) { w = r.contentRect.width; fit(); } });
    ro.observe(title.current!); return () => ro.disconnect();
  }, []);
  const set = (k: keyof Meta) => (e: { target: { value: string } }) => onChange({ [k]: e.target.value });
  return (
    <div className="ed-head">
      <textarea ref={title} className="ed-doc-title" rows={1} value={meta?.title ?? ''} onChange={(e) => onChange({ title: e.target.value.replace(/\s*\n\s*/g, ' ') })}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); dek.current?.focus(); } }} placeholder="Başlık" aria-label="Başlık" />
      <textarea ref={dek} className="ed-doc-dek" rows={1} value={meta?.dek ?? ''} onChange={set('dek')} placeholder="Dek: başlığın altındaki kısa giriş" aria-label="Dek" />
      <div className="ed-byline">
        <input value={meta?.author ?? ''} onChange={set('author')} placeholder="Yazar" aria-label="Yazar" />
        <input value={meta?.date ?? ''} onChange={set('date')} placeholder="Dönem (ör. Ocak–Şubat–Mart 2027)" aria-label="Dönem" />
        <button type="button" onClick={onMore} title="Köşe, çevirmen, adres">Diğer bilgiler…</button>
      </div>
    </div>
  );
}
