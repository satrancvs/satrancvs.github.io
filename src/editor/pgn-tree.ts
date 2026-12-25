// PGN hamle metni ↔ ağaç. Yorumlar ham metin olarak korunur ({ … } içi aynen), hamle numaraları yazılırken yeniden üretilir.
// Tanınmayan belirteçler (+-, =, ∞, $18 …) önceki hamlenin `marks` listesine girer; böylece hiçbir şey kaybolmaz.
import { Chess } from 'chess.js';

// `comments` ham metindir ({ … } içi, baştaki/sondaki boşluklar dahil): değiştirilmedikçe aynen geri yazılır.
// `seq`: yorum (c), varyant (v) ve sonuç (r) belirteçlerinin özgün sırası; sayılar uyuşmazsa (düzenleme) yorumlar önce, varyantlar sonra yazılır.
export type PNode = { id: number; san: string; suf: string; marks: string[]; comments: string[]; vars: Line[]; seq?: string[] };
export type Line = { lead: string[]; nodes: PNode[] };
export type Tree = { root: Line; result: string; fen: string };

const START = new Chess().fen();
const SAN = /^(O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)$/;
let uid = 1;
export const newNode = (san: string): PNode => ({ id: uid++, san, suf: '', marks: [], comments: [], vars: [] });

export function parseMovetext(text: string, fen = START): Tree {
  const root: Line = { lead: [], nodes: [] };
  const stack: Line[] = [root];
  let result = '';
  const re = /\{[^}]*\}|\(|\)|;[^\n]*|[^\s(){}]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const t = m[0];
    const line = stack[stack.length - 1];
    const last = line.nodes[line.nodes.length - 1];
    if (t[0] === '{') {
      const body = t.slice(1, -1);
      if (last) { last.comments.push(body); (last.seq ??= []).push('c'); } else line.lead.push(body);
    } else if (t === '(') {
      // Varyant, son hamlenin alternatifidir. Hamle yoksa (kötü biçim) mevcut hatta eklenir.
      const nl: Line = { lead: [], nodes: [] };
      if (last) { last.vars.push(nl); (last.seq ??= []).push('v'); }
      stack.push(nl);
    } else if (t === ')') {
      if (stack.length > 1) stack.pop();
    } else if (t[0] === ';') {
      if (last) { last.comments.push(` ${t.slice(1).trim().replace(/\}/g, ')')} `); (last.seq ??= []).push('c'); }
    } else if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)) {
      if (stack.length === 1) { result = t; if (last) (last.seq ??= []).push('r'); }
    } else {
      let tok = t.replace(/^\d+(\.\.\.|\.)+/, '').replace(/^…/, '');
      if (!tok) continue;
      tok = tok.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
      const sm = tok.match(/^(.*?)([!?]{1,2})?$/);
      const core = sm?.[1] ?? tok;
      if (SAN.test(core)) {
        const n = newNode(core);
        n.suf = sm?.[2] ?? '';
        line.nodes.push(n);
      } else if (last) last.marks.push(tok);
      else line.lead.push(tok);
    }
  }
  return { root, result, fen };
}

const plyOf = (fen: string) => {
  const p = fen.split(/\s+/);
  return ((parseInt(p[5] ?? '1', 10) || 1) - 1) * 2 + (p[1] === 'b' ? 1 : 0);
};

type Res = { text: string; done: boolean };

function writeLine(line: Line, ply: number, out: string[], res: Res | null) {
  line.lead.forEach((c) => out.push(`{${c}}`));
  let needNum = true;
  line.nodes.forEach((n, i) => {
    const p = ply + i;
    if (p % 2 === 0) out.push(`${p / 2 + 1}.`);
    else if (needNum || i === 0) out.push(`${(p - 1) / 2 + 1}...`);
    out.push(n.san + n.suf);
    n.marks.forEach((x) => out.push(x));
    const sq = n.seq ?? [];
    const sameCounts = sq.filter((x) => x === 'c').length === n.comments.length && sq.filter((x) => x === 'v').length === n.vars.length;
    const v = (k: Line) => { out.push('('); writeLine(k, p, out, null); out.push(')'); };
    if (sameCounts && sq.length) {
      let ci = 0, vi = 0;
      for (const x of sq) {
        if (x === 'c') out.push(`{${n.comments[ci++]}}`);
        else if (x === 'v') v(n.vars[vi++]);
        else if (x === 'r' && res && !res.done && line === rootOf(res) && i === line.nodes.length - 1) { out.push(res.text); res.done = true; }
      }
    } else {
      n.comments.forEach((c) => out.push(`{${c}}`));
      n.vars.forEach(v);
    }
    needNum = n.comments.length > 0 || n.vars.length > 0;
  });
}
const rootRef = new WeakMap<Res, Line>();
const rootOf = (r: Res) => rootRef.get(r);

export function writeMovetext(tree: Tree): string {
  const out: string[] = [];
  const res: Res = { text: tree.result, done: !tree.result };
  rootRef.set(res, tree.root);
  writeLine(tree.root, plyOf(tree.fen), out, res);
  if (!res.done) out.push(res.text);
  return out.join(' ');
}

export type Found = { line: Line; idx: number; owner: PNode | null; seq: string[] };

/** `id` düğümünü (0 = başlangıç konumu) bulur: düğümün hattı, sırası, varyantın sahibi ve konuma varan hamleler. */
export function find(tree: Tree, id: number): Found | null {
  if (id === 0) return { line: tree.root, idx: -1, owner: null, seq: [] };
  const dfs = (line: Line, prefix: string[], owner: PNode | null): Found | null => {
    for (let i = 0; i < line.nodes.length; i++) {
      const n = line.nodes[i];
      const here = [...prefix, ...line.nodes.slice(0, i + 1).map((x) => x.san)];
      if (n.id === id) return { line, idx: i, owner, seq: here };
      for (const v of n.vars) {
        const r = dfs(v, [...prefix, ...line.nodes.slice(0, i).map((x) => x.san)], n);
        if (r) return r;
      }
    }
    return null;
  };
  return dfs(tree.root, [], null);
}

export function gameAt(tree: Tree, seq: string[]): Chess | null {
  try { const g = new Chess(tree.fen); for (const s of seq) g.move(s, { strict: true }); return g; } catch { return null; }
}

/** Seçili konumdan `from`→`to` hamlesini oynar: aynı hamle varsa ona gider, farklıysa varyant ekler. Yeni seçili düğüm kimliğini döndürür. */
export function playMove(tree: Tree, id: number, from: string, to: string, promotion?: string): number | null {
  const f = find(tree, id);
  if (!f) return null;
  const g = gameAt(tree, f.seq);
  if (!g) return null;
  let mv;
  try { mv = g.move({ from, to, promotion: promotion ?? 'q' }); } catch { return null; }
  if (!mv) return null;
  const san = mv.san;
  const next = f.line.nodes[f.idx + 1];
  if (!next) { const n = newNode(san); f.line.nodes.push(n); return n.id; }
  if (next.san === san) return next.id;
  const ex = next.vars.find((v) => v.nodes[0]?.san === san);
  if (ex) return ex.nodes[0].id;
  const n = newNode(san);
  next.vars.push({ lead: [], nodes: [n] });
  if (next.seq) next.seq.push('v');
  return n.id;
}

/** Düğümü ve ardındaki hamleleri siler. Yeni seçili düğüm: öncesindeki düğüm (ya da 0). */
export function removeFrom(tree: Tree, id: number): number {
  const f = find(tree, id);
  if (!f || f.idx < 0) return 0;
  const prev = f.line.nodes[f.idx - 1];
  f.line.nodes.splice(f.idx);
  if (f.idx === 0 && f.owner) {
    f.owner.vars = f.owner.vars.filter((v) => v !== f.line);
    return f.owner.id;
  }
  return prev ? prev.id : 0;
}

export const nodeById = (tree: Tree, id: number): PNode | null => {
  const f = find(tree, id);
  return f && f.idx >= 0 ? f.line.nodes[f.idx] : null;
};

/** Seçili düğümden bir adım ileri (ana hat sırası) ya da geri. */
export function step(tree: Tree, id: number, dir: 1 | -1): number {
  const f = find(tree, id);
  if (!f) return id;
  if (dir === 1) return f.line.nodes[f.idx + 1]?.id ?? id;
  if (f.idx > 0) return f.line.nodes[f.idx - 1].id;
  if (f.idx === 0) return f.owner ? f.owner.id : 0;
  return id;
}

/** Ana hattaki son düğümün kimliği (oyun sonu). */
export const lastId = (tree: Tree) => tree.root.nodes[tree.root.nodes.length - 1]?.id ?? 0;
