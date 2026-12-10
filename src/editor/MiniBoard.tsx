import { useState } from 'react';
import { Chess } from 'chess.js';

const PIECE_BASE = `${import.meta.env.BASE_URL}chesspublica/pieces`;
const FILES = 'abcdefgh';

export type Piece = { type: string; color: 'w' | 'b' };

/** Basit etkileşimli tahta: tıkla-tıkla ya da sürükle-bırak. `setup` kipinde kare tıklamaları dışarı verilir (konum düzenleme). */
export default function MiniBoard({ fen, flip, last, onMove, onSquare, size = 360 }: {
  fen: string; flip?: boolean; last?: [string, string] | null; size?: number;
  onMove?: (from: string, to: string, promotion?: string) => void;
  onSquare?: (sq: string) => void;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  let game: Chess | null = null;
  try { game = new Chess(fen); } catch { game = null; }
  const board = game ? game.board() : Array.from({ length: 8 }, () => Array(8).fill(null));
  const targets = new Set<string>();
  if (sel && game) game.moves({ square: sel as never, verbose: true }).forEach((m) => targets.add(m.to));

  const tryMove = (from: string, to: string) => {
    if (!game || !onMove) return;
    const p = game.get(from as never);
    if (p?.type === 'p' && (to[1] === '8' || to[1] === '1') && game.moves({ square: from as never, verbose: true }).some((m) => m.to === to)) { setPromo({ from, to }); return; }
    onMove(from, to);
  };
  const click = (sq: string) => {
    if (onSquare) { onSquare(sq); return; }
    if (!game) return;
    const p = game.get(sq as never);
    if (sel && targets.has(sq)) { tryMove(sel, sq); setSel(null); return; }
    setSel(p && p.color === game.turn() && sel !== sq ? sq : null);
  };

  const rows = flip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <div className="ed-board" style={{ width: size, height: size }}>
      {rows.map((r, ri) => cols.map((c, ci) => {
        const sq = `${FILES[c]}${8 - r}`;
        const p = board[r][c] as Piece | null;
        const dark = (r + c) % 2 === 1;
        const cls = ['ed-sq', dark ? 'dk' : 'lt', sel === sq ? 'sel' : '', last && (last[0] === sq || last[1] === sq) ? 'last' : '', targets.has(sq) ? (p ? 'cap' : 'tgt') : ''].join(' ');
        return (
          <div key={sq} className={cls} onClick={() => click(sq)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const from = e.dataTransfer.getData('text/plain'); if (from && from !== sq) { tryMove(from, sq); setSel(null); } }}>
            {p && <img src={`${PIECE_BASE}/${p.color}${p.type.toUpperCase()}.png`} alt="" draggable={!onSquare}
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', sq); setSel(sq); }} />}
            {ci === 0 && <i className="rk">{8 - r}</i>}
            {ri === 7 && <i className="fl">{FILES[c]}</i>}
          </div>
        );
      }))}
      {promo && (
        <div className="ed-promo">
          {['q', 'r', 'b', 'n'].map((t) => (
            <button key={t} type="button" onClick={() => { onMove?.(promo.from, promo.to, t); setPromo(null); }}>
              <img src={`${PIECE_BASE}/${game?.turn() ?? 'w'}${t.toUpperCase()}.png`} alt={t} />
            </button>
          ))}
          <button type="button" onClick={() => setPromo(null)}>×</button>
        </div>
      )}
    </div>
  );
}

/** FEN'den kare → taş eşlemesi ve tersi (konum düzenleme için). */
export function fenToMap(fen: string): Record<string, string> {
  const m: Record<string, string> = {};
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) c += +ch;
      else { m[`${FILES[c]}${8 - r}`] = ch; c++; }
    }
  });
  return m;
}
export function mapToPlacement(m: Record<string, string>): string {
  const rows: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let s = ''; let e = 0;
    for (let c = 0; c < 8; c++) {
      const p = m[`${FILES[c]}${r}`];
      if (p) { if (e) { s += e; e = 0; } s += p; } else e++;
    }
    rows.push(s + (e || ''));
  }
  return rows.join('/');
}
export { PIECE_BASE };
