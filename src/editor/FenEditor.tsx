import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import { FlipVertical } from 'lucide-react';
import EnginePanel from './EnginePanel';
import MiniBoard, { fenToMap, mapToPlacement, PIECE_BASE } from './MiniBoard';
import type { FenRef } from './doc-chunks';
import { analysisUrl } from './lichess';

const PIECES = ['K', 'Q', 'R', 'B', 'N', 'P'];
const CROPS = ['', 'top-half', 'bottom-half', 'top-left-quarter', 'top-right-quarter', 'bottom-left-quarter', 'bottom-right-quarter'];

/** Tek başına `[FEN "…"]` bloğu için konum düzenleyici: taş paleti + FEN metni. */
export default function FenEditor({ fref, onReplace }: { fref: FenRef; onReplace: (from: number, to: number, text: string) => void }) {
  const [tool, setTool] = useState<string | null>('P');
  const [flip, setFlip] = useState(false);
  const [text, setText] = useState(fref.fen);
  const [best, setBest] = useState<[string, string] | null>(null);
  useEffect(() => setText(fref.fen), [fref.fen]);
  const parts = fref.fen.split(' ');
  const write = (fen: string, crop = fref.crop) => onReplace(fref.from, fref.to, `[FEN "${fen}"]${crop ? ` (crop: ${crop})` : ''}`);
  const click = (sq: string) => {
    const m = fenToMap(fref.fen);
    if (tool === 'x' || m[sq] === tool) delete m[sq];
    else if (tool) m[sq] = tool;
    write([mapToPlacement(m), parts[1] ?? 'w', parts[2] ?? '-', parts[3] ?? '-', parts[4] ?? '0', parts[5] ?? '1'].join(' '));
  };
  let ok = true;
  try { new Chess(fref.fen); } catch { ok = false; }
  const set = (i: number, v: string) => { const p = [...parts]; while (p.length < 6) p.push(['', 'w', '-', '-', '0', '1'][p.length]); p[i] = v; write(p.join(' ')); };
  return (
    <div className="ed-game">
      <div className="ed-panel-title"><b>FEN diyagramı</b><span>{ok ? 'Geçerli konum' : 'Şah/taş sayısı uyumsuz olabilir'} · <a className="ed-li" href={analysisUrl(fref.fen)} target="_blank" rel="noopener noreferrer">Lichess’te aç ↗</a></span></div>
      <div className="ed-board-row"><MiniBoard fen={fref.fen} flip={flip} arrow={best} onSquare={click} size={320} /></div>
      <EnginePanel fen={fref.fen} onBest={setBest} />
      <div className="ed-palette">
        {['w', 'b'].map((c) => (
          <div key={c}>
            {PIECES.map((p) => {
              const code = c === 'w' ? p : p.toLowerCase();
              return <button key={code} className={tool === code ? 'on' : ''} onClick={() => setTool(code)}><img src={`${PIECE_BASE}/${c}${p}.png`} alt={code} /></button>;
            })}
          </div>
        ))}
        <button className={tool === 'x' ? 'on' : ''} onClick={() => setTool('x')}>Sil</button>
        <button onClick={() => setFlip(!flip)}><FlipVertical size={16} /></button>
      </div>
      <div className="ed-tags">
        <label><span>Oynayan</span><select value={parts[1] ?? 'w'} onChange={(e) => set(1, e.target.value)}><option value="w">Beyaz</option><option value="b">Siyah</option></select></label>
        <label><span>Rok</span><input defaultValue={parts[2] ?? '-'} key={fref.fen} onBlur={(e) => set(2, e.target.value || '-')} /></label>
        <label><span>Kırpma</span><select value={fref.crop} onChange={(e) => write(fref.fen, e.target.value)}>{CROPS.map((c) => <option key={c} value={c}>{c || 'Tam tahta'}</option>)}</select></label>
        <label><span>FEN</span><input value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() !== fref.fen && write(text.trim())} /></label>
      </div>
    </div>
  );
}
