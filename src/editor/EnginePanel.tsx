import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Engine, scoreText, whiteShare, type EngineLine } from './engine';

const KEY = 'sv-ed-sf';
const MAX_DEPTH = 24;

/** Tahta sekmesindeki Stockfish çözümlemesi: aç/kapa anahtarı, değerlendirme çubuğu ve en iyi 3 çizgi. Motor ancak açılınca yüklenir. */
export default function EnginePanel({ fen, onBest }: { fen: string; onBest?: (m: [string, string] | null) => void }) {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [depth, setDepth] = useState(0);
  const [err, setErr] = useState('');
  const eng = useRef<Engine | null>(null);
  useEffect(() => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* depolama kapalı */ } }, [on]);

  useEffect(() => {
    if (!on) { eng.current?.destroy(); eng.current = null; setLines([]); setDepth(0); onBest?.(null); return; }
    const e = new Engine(); e.onError = setErr; eng.current = e; setErr('');
    return () => { e.destroy(); if (eng.current === e) eng.current = null; };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const e = eng.current;
    if (!on || !e) return;
    let g: Chess | null = null;
    try { g = new Chess(fen); } catch { g = null; }
    setLines([]); setDepth(0);
    if (!g || g.isGameOver()) { e.stop(); onBest?.(null); return; }
    void e.analyse(fen, 3, (ls, d) => {
      setLines(ls); setDepth(d);
      const u = ls[0]?.pv[0];
      onBest?.(u ? [u.slice(0, 2), u.slice(2, 4)] : null);
      if (d >= MAX_DEPTH) e.stop();
    });
  }, [on, fen]); // eslint-disable-line react-hooks/exhaustive-deps

  const top = lines[0];
  const share = top ? whiteShare(top) : 0.5;
  let over = '';
  try { const g = new Chess(fen); if (g.isCheckmate()) over = 'Mat'; else if (g.isGameOver()) over = 'Oyun bitti'; } catch { over = 'Geçersiz konum'; }
  return (
    <div className="ed-engine">
      <label className="ed-switch">
        <input type="checkbox" role="switch" checked={on} onChange={(e) => setOn(e.target.checked)} />
        <span className="ed-knob" aria-hidden />
        <b>Stockfish analizi</b>
        {on && !over && <span className="ed-sfdepth">{top ? `derinlik ${depth}` : 'yükleniyor…'}</span>}
      </label>
      {on && (
        <div className="ed-sfbody">
          {err && <p className="ed-hint">Motor yüklenemedi: {err}</p>}
          {over ? <p className="ed-hint">{over}</p> : (
            <>
              <div className="ed-evalbar" title={top ? scoreText(top) : ''}>
                <i style={{ width: `${share * 100}%` }} /><span>{top ? scoreText(top) : '…'}</span>
              </div>
              <ol className="ed-sflines">
                {lines.map((l) => (
                  <li key={l.multipv}><b className={(l.mate ?? l.cp ?? 0) >= 0 ? 'w' : 'b'}>{scoreText(l)}</b> <span>{l.san.join(' ')}</span></li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}
    </div>
  );
}
