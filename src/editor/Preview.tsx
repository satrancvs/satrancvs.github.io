import { useEffect, useRef, useState } from 'react';
import { Monitor, Moon, PanelRight, Sun } from 'lucide-react';
import type { Meta } from './store';
import type { PreviewMsg } from './PreviewPage';

const DESKTOP = 1280;   // "Masaüstü" görünümünde çerçevenin genişliği (panele sığmıyorsa küçültülür)
type Mode = 'panel' | 'desktop';
/** Metinsiz geçiş düğmesi: simge, tıklayınca geçilecek hali gösterir. */
const Toggle = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => <button type="button" title={label} aria-label={label} onClick={onClick}>{children}</button>;

/**
 * Sitedeki yazı sayfasının aynısı (ArticleBody + site.css), `editor/preview.html` içinde bir iframe'de çizilir.
 * Panel: çerçeve panelin genişliğindedir (site CSS'inin @media kuralları panelle birlikte duyarlı çalışır).
 * Masaüstü: çerçeve 1280 px genişliğinde çizilir ve panele sığacak kadar küçültülür.
 */
export default function Preview({ md, meta, light, onLight, cursor = 0, follow = false }: { md: string; meta?: Meta; light: boolean; onLight: (v: boolean) => void; cursor?: number; follow?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>(() => { try { return localStorage.getItem('sv-ed-dev') === 'desktop' ? 'desktop' : 'panel'; } catch { return 'panel'; } });
  const [avail, setAvail] = useState(0);
  useEffect(() => { try { localStorage.setItem('sv-ed-dev', mode); } catch { /* depolama kapalı */ } }, [mode]);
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

  const desktop = mode === 'desktop';
  const scale = desktop && avail ? Math.min(1, avail / DESKTOP) : 1;
  const style = desktop
    ? { width: DESKTOP, height: `${100 / scale}%`, transform: `scale(${scale})`, transformOrigin: 'top left' }
    : { width: '100%', height: '100%' };
  return (
    <div className="ed-prevhost">
      <div className="ed-devbar" role="group" aria-label="Önizleme görünümü">
        <Toggle label={desktop ? 'Panel genişliğinde göster' : 'Masaüstü genişliğinde göster'} onClick={() => setMode(desktop ? 'panel' : 'desktop')}>{desktop ? <PanelRight size={16} /> : <Monitor size={16} />}</Toggle>
        <Toggle label={light ? 'Koyu temada göster' : 'Açık temada göster'} onClick={() => onLight(!light)}>{light ? <Moon size={16} /> : <Sun size={16} />}</Toggle>
      </div>
      <div ref={area} className="ed-devarea">
        <div className="ed-devwrap" style={desktop ? { width: DESKTOP * scale } : undefined}>
          <iframe ref={frame} title="Önizleme" src="/editor/preview.html" onLoad={send} className="ed-frame" style={style} />
        </div>
      </div>
    </div>
  );
}
