import { useEffect, useRef, useState } from 'react';
import type { Meta } from './store';
import type { PreviewMsg } from './PreviewPage';

// Önizleme ayrı bir sayfada (iframe) çizilir: site CSS'i çerçevenin genişliğine göre duyarlı çalışır.
const DEVICES = [['auto', 'Panel', 0], ['phone', 'Telefon', 390], ['tablet', 'Tablet', 768], ['desktop', 'Masaüstü', 1280]] as const;
type Dev = (typeof DEVICES)[number][0];

/** Sitedeki yazı sayfasının aynısı (ArticleBody + site.css), `editor/preview.html` içinde. Panel genişliğine ya da seçilen cihaz genişliğine göre görünür. */
export default function Preview({ md, meta, light, cursor = 0, follow = false }: { md: string; meta?: Meta; light: boolean; cursor?: number; follow?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [dev, setDev] = useState<Dev>(() => { try { const v = localStorage.getItem('sv-ed-dev') as Dev; return DEVICES.some((d) => d[0] === v) ? v : 'auto'; } catch { return 'auto'; } });
  const [avail, setAvail] = useState(0);
  useEffect(() => { try { localStorage.setItem('sv-ed-dev', dev); } catch { /* depolama kapalı */ } }, [dev]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAvail(el.clientWidth));
    ro.observe(el); setAvail(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const latest = useRef<PreviewMsg>({ type: 'sv-preview', md, meta, light, cursor, follow });
  latest.current = { type: 'sv-preview', md, meta, light, cursor, follow };
  const send = () => frame.current?.contentWindow?.postMessage(latest.current, location.origin);
  useEffect(send, [md, meta, light, cursor, follow]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.source === frame.current?.contentWindow && e.data?.type === 'sv-preview-ready') send(); };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);

  const width = DEVICES.find((d) => d[0] === dev)![2];
  const scale = width && avail ? Math.min(1, avail / width) : 1;
  const style = width
    ? { width, height: `${100 / scale}%`, transform: `scale(${scale})`, transformOrigin: 'top left' }
    : { width: '100%', height: '100%' };
  return (
    <div className="ed-prevhost">
      <div className="ed-devbar" role="group" aria-label="Önizleme genişliği">
        {DEVICES.map(([k, l, w]) => (
          <button key={k} className={dev === k ? 'on' : ''} aria-pressed={dev === k} title={w ? `${w} px genişliğinde göster` : 'Panelin genişliğine uyar'} onClick={() => setDev(k)}>{l}{w ? ` ${w}` : ''}</button>
        ))}
        <span className="ed-devinfo">{width ? `${width} px${scale < 1 ? ` · %${Math.round(scale * 100)}` : ''}` : avail ? `${Math.round(avail)} px` : ''}</span>
      </div>
      <div ref={area} className="ed-devarea">
        <div className="ed-devwrap" style={width ? { width: width * scale } : undefined}>
          <iframe ref={frame} title="Önizleme" src="/editor/preview.html" onLoad={send} className="ed-frame" style={style} />
        </div>
      </div>
    </div>
  );
}
