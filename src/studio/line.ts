// Oynayan tahta sahnesinin hamleleri: metinden okuma, metne yazma, oyundan aralık seçme. Saf modül: tests/studio-line.test.js.
import { Chess } from 'chess.js';
import type { Board, Position } from './extract.ts';

const LETTER: Record<string, string> = { '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N', '♚': 'K', '♛': 'Q', '♜': 'R', '♝': 'B', '♞': 'N', '♙': '', '♟': '' };
/** `12... Nf6` → `Nf6`. */
export const bare = (p: Position) => (p.san ?? '').replace(/^\d+(\.+|…)\s*/, '');
/** Hamleler tek satırda: `18... Bxh2+ 19. Kxh2 Qh4+`. */
export const lineText = (line: Position[]) => line.slice(1).map((p, i) => (i && /^\d+(\.{3}|…)/.test(p.san ?? '') ? bare(p) : p.san ?? '')).join(' ');

/** Konumdan bir hamle oynar; oynanamıyorsa null. `mark`: `!`, `?!` gibi işaret. */
export function step(from: Position, move: string | { from: string; to: string; promotion?: string }, mark = ''): Position | null {
  try {
    const g = new Chess(from.fen); const no = `${g.moveNumber()}${g.turn() === 'w' ? '.' : '...'}`; const m = g.move(move);
    return { fen: g.fen(), last: [m.from, m.to], san: `${no} ${m.san}${mark}` };
  } catch { return null; }
}

/** Metindeki hamleleri `start` konumundan oynatır. Oynanamayan ilk hamlede durur, öncesi geçerlidir. Yorum, varyant ve sonuç atlanır. */
export function parseLine(start: Position, text: string): { line: Position[]; error: string } {
  let t = text.replace(/\{[^}]*\}/g, ' ').replace(/\$\d+/g, ' ').replace(/[♔-♟]/g, (c) => LETTER[c]);
  for (let k = 0; k < 9 && /\([^()]*\)/.test(t); k++) t = t.replace(/\([^()]*\)/g, ' ');
  const line = [start];
  for (const raw of t.split(/\s+/)) {
    const w = raw.replace(/^\d+(\.+|…)/, '').replace(/^(\.+|…)/, ''); if (!w || /^(\d+|1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(w)) continue;
    const mark = w.match(/[!?]+$/)?.[0] ?? ''; const san = w.slice(0, w.length - mark.length).replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
    const at = line[line.length - 1]; const next = san ? step(at, san, mark) : null;
    if (!next) { const [, turn, , , , no] = at.fen.split(' '); return { line, error: `“${w}” oynanamıyor (${no}. hamle, ${turn === 'b' ? 'Siyah' : 'Beyaz'}).` }; }
    line.push(next);
  }
  return { line, error: '' };
}

const same = (a: Position, b: Position) => a.fen === b.fen;
/** Satır, oyunun `at`. konumundan başlayan hamlelerin aynısı mı? */
export const isFromGame = (b: Board, at: number, line: Position[]) => at >= 0 && line.length > 1 && line.every((p, i) => !!b.positions[at + i] && same(p, b.positions[at + i]));
/** Sahnedeki konumun hangi oyundan geldiği: hamleleri de tutan oyun önce, yoksa konumu geçen ilk oyun; `now` hâlâ uyuyorsa o kalır. */
export function gameOf(boards: Board[], fen: string, line: Position[], now = -1): number {
  const at = (b: Board) => b.positions.findIndex((p) => p.fen === fen);
  if (boards[now] && at(boards[now]) >= 0) return now;
  const k = boards.findIndex((b) => isFromGame(b, at(b), line)); return k >= 0 ? k : boards.findIndex((b) => at(b) >= 0);
}
/** Oyunun `first`–`last` arası hamleleri (1'den başlar) ve öncesindeki konum. */
export const slice = (b: Board, first: number, last: number) => b.positions.slice(first - 1, Math.max(first, last) + 1);

/** Kendiliğinden yazılan soru; başlığı elle değiştirilmişse dokunulmaz. */
export const ask = (fen: string) => `${fen.split(' ')[1] === 'b' ? 'Siyah' : 'Beyaz'} *ne oynamalı?*`;
export const isAsk = (t: string) => !t.trim() || /^(Siyah|Beyaz) \*ne oynamalı\?\*$/.test(t.trim());
