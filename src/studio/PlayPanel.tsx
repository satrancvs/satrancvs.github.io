// Oynayan tahta sahnesinin ayarları: hangi hamleden hangisine, hamle metni, tahtada oynama, süreler.
import { useRef, useState, type ReactNode } from 'react';
import { Undo2 } from 'lucide-react';
import { Chess } from 'chess.js';
import MiniBoard from '../editor/MiniBoard';
import type { Board, Position } from './extract';
import { ask, bare, isAsk, isFromGame, lineText, parseLine, slice, step } from './line';
import { figurine, sceneSec, type Slide } from './slides';

const secs = (n: number) => n.toLocaleString('tr', { maximumFractionDigits: 1 });
const okFen = (fen: string) => { try { new Chess(fen); return true; } catch { return false; } };
const cut = (t: Position): Position => ({ fen: t.fen, last: t.last, san: t.san });

/** `onSeek`: önizlemeyi sahnenin o saniyesine götürür. `eye`: oynanan hamlenin yazısını gösterme satırı. */
export default function PlayPanel({ s, b, set, onSeek, eye }: { s: Slide; b?: Board; set: (p: Partial<Slide>) => void; onSeek: (sec: number) => void; eye: ReactNode }) {
  const line: Position[] = s.line.length ? s.line : [{ fen: s.fen }]; const n = line.length - 1;
  const [at, setAt] = useState(0); const k = Math.min(at, n);
  // Yazılmakta olan metin; satır başka yoldan değişince (tahta, oyun seçimi) bırakılır.
  const text = lineText(line); const [draft, setDraft] = useState<{ text: string; of: string } | null>(null); const live = draft && draft.of === `${line[0].fen}|${text}` ? draft.text : text;
  const error = live === text ? '' : parseLine(line[0], live).error;
  const past = useRef<Partial<Slide>[]>([]); const [, redraw] = useState(0);
  /** Yeni hamleler; ilk konum değişmişse soru da ona göre yenilenir. */
  const keepOld = () => { past.current = [...past.current.slice(-30), { line: s.line, fen: s.fen, last: s.last, title: s.title }]; };
  const put = (l: Position[], keep = true) => {
    if (keep) keepOld();
    set({ line: l.map(cut), fen: l[0].fen, last: l[0].last?.join('') ?? '', ...(isAsk(s.title) ? { title: ask(l[0].fen) } : {}) });
  };
  const undo = () => { const p = past.current.pop(); if (p) { setDraft(null); set(p); redraw((x) => x + 1); } };
  const go = (i: number) => { setAt(i); onSeek(i ? s.sec + (i - 1) * s.moveSec + Math.min(0.45, s.moveSec * 0.7) : Math.min(0.8, s.sec / 2)); };

  const ply = b ? b.positions.findIndex((p) => p.fen === line[0].fen) : -1; const own = !b || !isFromGame(b, ply, line);
  const first = ply + 1; const last = ply + n; const total = b ? b.positions.length - 1 : 0;
  const range = (x: number, y: number) => { if (!b) return; const f = Math.min(total, Math.max(1, x)); put(slice(b, f, Math.min(total, Math.max(f, y)))); go(0); };
  const pick = (label: string, value: number, from: number, change: (x: number) => void) => (
    <div className="st-field"><span>{label}</span><div className="st-pickply">
      <button type="button" aria-label={`${label}: bir geri`} disabled={value <= from} onClick={() => change(value - 1)}>‹</button>
      <select aria-label={label} value={value} onChange={(e) => change(+e.target.value)}>{!(value >= from && value <= total) && <option value={value}>Seçin…</option>}{b!.positions.slice(1).map((p, i) => (i + 1 >= from ? <option key={i} value={i + 1}>{figurine(p.san ?? '')}</option> : null))}</select>
      <button type="button" aria-label={`${label}: bir ileri`} disabled={value >= total} onClick={() => change(value + 1)}>›</button></div></div>
  );
  const play = (from: string, to: string, promotion?: string) => {
    const p = step(line[k], { from, to, promotion }); if (!p) return;
    if (line[k + 1]?.fen !== p.fen) put([...line.slice(0, k + 1), p]); go(k + 1);
  };
  const id = `mv-${s.id}`;
  return <>
    {b && ply >= 0 && total > 0 && <>
      <div className="st-two">{pick('İlk hamle', first, 1, (x) => range(x, own ? x + Math.max(0, n - 1) : last))}{pick('Son hamle', own ? 0 : last, first, (x) => range(first, x))}</div>
      {own && n > 0 && <p className="st-note">Hamleler oyundakinden farklı. <button type="button" className="st-link" onClick={() => range(first, first + n - 1)}>Oyundaki hamlelere dön</button></p>}
    </>}
    <div className="st-moves" data-part="moves">
      <div className="st-field"><div className="st-part"><label htmlFor={id}>Hamleler</label><button type="button" className="st-undo" title="Geri al" aria-label="Hamle değişikliğini geri al" disabled={!past.current.length} onClick={undo}><Undo2 size={16} /></button></div>
        <textarea id={id} rows={3} value={live} spellCheck={false} aria-invalid={!!error} aria-describedby={`${id}-n`} placeholder="Örnek: 1. e4 e5 2. Nf3!"
          onChange={(e) => { const t = e.target.value; const r = parseLine(line[0], t); setDraft({ text: t, of: `${line[0].fen}|${lineText(r.line)}` }); if (lineText(r.line) !== text) put(r.line, live === text); }}
          onBlur={() => { if (!error) setDraft(null); }} />
        <small id={`${id}-n`} className={error ? 'warn' : ''}>{error || 'Değiştirin, silin ya da ekleyin; ! ve ? işaretleri de yazılır. Taş harfleri: K Q R B N.'}</small></div>
      {eye}
      <div className="st-chips" role="group" aria-label="Gösterilen hamle"><button type="button" aria-pressed={k === 0} onClick={() => go(0)}>Soru</button>{line.slice(1).map((p, i) => <button key={i} type="button" aria-pressed={k === i + 1} onClick={() => go(i + 1)}>{figurine(i && /\.{3}/.test(p.san ?? '') ? bare(p) : p.san ?? '')}</button>)}</div>
      <MiniBoard fen={line[k].fen} flip={s.flip} last={line[k].last ?? null} onMove={play} size={340} />
      <p className="st-note">{k < n ? 'Tahtada başka bir hamle yaparsanız sonraki hamleler onunla değişir.' : 'Tahtada hamle yaparak devam ettirin.'}</p>
      <div className="st-tools"><button type="button" disabled={!n} onClick={() => { put(line.slice(0, -1)); go(Math.min(k, n - 1)); }}>Son hamleyi sil</button><button type="button" disabled={!k} onClick={() => { put([line[k], ...line.slice(k + 1)]); go(0); }}>Soruyu buradan başlat</button></div>
    </div>
    <div className="st-field"><label htmlFor={`${id}-f`}>Başlangıç konumu (FEN)</label><input id={`${id}-f`} value={s.fen} onChange={(e) => { const fen = e.target.value.trim(); const was = okFen(s.fen); if (!okFen(fen)) { if (was) keepOld(); set({ fen, last: '', line: [{ fen }] }); return; } put([{ fen }], was); setAt(0); }} />{!okFen(s.fen) && <small className="warn">Bu konum geçerli değil.</small>}</div>
    <div className="st-field"><label htmlFor={`${id}-a`}>Oklar (soru sırasında)</label><input id={`${id}-a`} value={s.arrows} placeholder="e2e4 g1f3" onChange={(e) => set({ arrows: e.target.value })} /></div>
    <label className="st-range"><span>Hamle arası: {secs(s.moveSec)} sn</span><input type="range" min={0.6} max={3} step={0.1} value={s.moveSec} onChange={(e) => set({ moveSec: +e.target.value })} /></label>
    <label className="st-range"><span>Sonda bekleme: {secs(s.hold ?? 1.4)} sn</span><input type="range" min={0.4} max={6} step={0.2} value={s.hold ?? 1.4} onChange={(e) => set({ hold: +e.target.value })} /></label>
    <p className="st-note">Oynanan: {n} yarım hamle · sahne {secs(sceneSec(s))} sn</p>
    <label className="st-check"><input type="checkbox" checked={s.flip} onChange={(e) => set({ flip: e.target.checked })} /> Siyahın tarafından göster</label>
  </>;
}
