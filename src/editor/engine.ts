import { Chess } from 'chess.js';

/** Stockfish 18 (lite, tek iş parçacığı, WASM; `public/stockfish/`) için ince UCI sarmalayıcı. Yalnızca editörde, istenince yüklenir. */
export type EngineLine = { multipv: number; depth: number; cp: number | null; mate: number | null; pv: string[]; san: string[] };

const WORKER = `${import.meta.env.BASE_URL}stockfish/stockfish-18-lite-single.js`;

export class Engine {
  private w: Worker | null = null;
  private ready: Promise<void>;
  private fen = '';
  private cb: ((lines: EngineLine[], depth: number) => void) | null = null;
  private lines = new Map<number, EngineLine>();
  private turn: 'w' | 'b' = 'w';
  private busy = false;
  private queued: { fen: string; multipv: number } | null = null;
  onError: ((m: string) => void) | null = null;

  constructor() {
    this.ready = new Promise((resolve, reject) => {
      try {
        const w = new Worker(WORKER);
        this.w = w;
        w.onerror = (e) => { this.onError?.(e.message || 'Motor yüklenemedi'); reject(e); };
        w.onmessage = (e) => this.line(String(e.data), resolve);
        w.postMessage('uci');
      } catch (e) { reject(e); }
    });
  }

  private line(s: string, resolve?: () => void) {
    if (s === 'uciok') { this.w?.postMessage('setoption name Hash value 32'); this.w?.postMessage('isready'); return; }
    if (s === 'readyok') { resolve?.(); return; }
    if (s.startsWith('bestmove')) {
      this.busy = false;
      if (this.queued) { const q = this.queued; this.queued = null; this.start(q.fen, q.multipv); }
      return;
    }
    if (!s.startsWith('info') || !/ pv /.test(s) || / (lowerbound|upperbound) /.test(s)) return;
    const num = (k: string) => { const m = s.match(new RegExp(` ${k} (-?\\d+)`)); return m ? +m[1] : null; };
    const depth = num('depth'), mpv = num('multipv') ?? 1, cp = num('cp'), mate = num('mate');
    if (depth == null || (cp == null && mate == null)) return;
    const pv = s.split(' pv ')[1].trim().split(/\s+/);
    // Puan oynayanın gözünden gelir; hep Beyaz'ın gözünden tutuyoruz.
    const sign = this.turn === 'w' ? 1 : -1;
    this.lines.set(mpv, { multipv: mpv, depth, cp: cp == null ? null : cp * sign, mate: mate == null ? null : mate * sign, pv, san: toSan(this.fen, pv) });
    const all = [...this.lines.values()].sort((a, b) => a.multipv - b.multipv);
    this.cb?.(all, Math.min(...all.map((l) => l.depth)));
  }

  private start(fen: string, multipv: number) {
    this.fen = fen; this.lines.clear(); this.busy = true;
    try { this.turn = new Chess(fen).turn(); } catch { this.busy = false; return; }
    this.w?.postMessage(`setoption name MultiPV value ${multipv}`);
    this.w?.postMessage(`position fen ${fen}`);
    this.w?.postMessage('go infinite');
  }

  /** Konumu çözümlemeye başlar (öncekini durdurur). `cb` her derinlikte çağrılır. */
  async analyse(fen: string, multipv: number, cb: (lines: EngineLine[], depth: number) => void) {
    this.cb = cb;
    try { await this.ready; } catch { return; }
    if (this.busy) { this.queued = { fen, multipv }; this.w?.postMessage('stop'); } else this.start(fen, multipv);
  }
  stop() { this.cb = null; this.queued = null; if (this.busy) this.w?.postMessage('stop'); }
  destroy() { this.cb = null; this.w?.terminate(); this.w = null; }
}

export function toSan(fen: string, pv: string[], max = 10): string[] {
  const g = new Chess(fen), out: string[] = [];
  for (const u of pv.slice(0, max)) {
    try { out.push(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
  }
  return out;
}

/** Beyaz'ın gözünden puan metni: +0.35, -1.20, M3. */
export function scoreText(l: Pick<EngineLine, 'cp' | 'mate'>): string {
  if (l.mate != null) return `${l.mate > 0 ? '' : '-'}M${Math.abs(l.mate)}`;
  const v = (l.cp ?? 0) / 100;
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}`;
}
/** Çubuk için Beyaz payı (0–1). */
export function whiteShare(l: Pick<EngineLine, 'cp' | 'mate'>): number {
  if (l.mate != null) return l.mate > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-0.004 * (l.cp ?? 0)));
}
