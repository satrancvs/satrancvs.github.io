// Belgeyi (src/lib/split-chunks.js ile aynı kuralla) paragraf bloklarına böler, ama konumlarıyla.
export type Chunk = { from: number; to: number; text: string };

const MOVETEXT_START = /^\s*(\d+\s*\.|\{)/;
const open = (s: string) => (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length;

export function chunksWithPos(doc: string): Chunk[] {
  const parts: Chunk[] = [];
  const sep = /\n[ \t]*\n/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = sep.exec(doc))) {
    parts.push({ from: last, to: m.index, text: doc.slice(last, m.index) });
    last = m.index + m[0].length;
    // ardışık boş satırlar
    while (doc[last] === '\n') last++;
    sep.lastIndex = last;
  }
  parts.push({ from: last, to: doc.length, text: doc.slice(last) });
  const out: Chunk[] = [];
  for (let i = 0; i < parts.length; i++) {
    let cur = parts[i];
    if (MOVETEXT_START.test(cur.text)) {
      while (open(cur.text) > 0 && i + 1 < parts.length) {
        const nx = parts[++i];
        cur = { from: cur.from, to: nx.to, text: doc.slice(cur.from, nx.to) };
      }
    }
    if (cur.text.trim()) out.push(cur);
  }
  return out;
}

export type GameRef = { kind: 'game'; from: number; to: number; header: Chunk; moves: Chunk | null };
export type FenRef = { kind: 'fen'; from: number; to: number; chunk: Chunk; fen: string; crop: string };
export type Ref = GameRef | FenRef;

const FEN_ONLY = /^\[FEN\s+"([^"]+)"\](?:\s*\(crop:\s*([^)]*)\))?\s*$/;

/** İmlecin (konum) bulunduğu oyun ya da tek başına FEN bloğu. */
export function refAt(doc: string, pos: number): Ref | null {
  const cs = chunksWithPos(doc);
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (/^\[Event\s/.test(c.text.trim())) {
      const mv = cs[i + 1] && /^\s*(\d+\s*\.|\{)/.test(cs[i + 1].text) ? cs[i + 1] : null;
      const to = mv ? mv.to : c.to;
      if (pos >= c.from && pos <= to) return { kind: 'game', from: c.from, to, header: c, moves: mv };
      if (mv) i++;
    } else {
      const fm = c.text.trim().match(FEN_ONLY);
      if (fm && pos >= c.from && pos <= c.to) return { kind: 'fen', from: c.from, to: c.to, chunk: c, fen: fm[1], crop: fm[2] ?? '' };
    }
  }
  return null;
}

export const tagValue = (header: string, name: string) => header.match(new RegExp(`^\\[${name}\\s+"([^"]*)"\\]`, 'm'))?.[1];

export function setTag(header: string, name: string, value: string): string {
  const re = new RegExp(`^\\[${name}\\s+"[^"]*"\\][ \\t]*\\n?`, 'm');
  const lines = header.replace(re, '').replace(/\n+$/, '');
  if (!value) return lines;
  const line = `[${name} "${value}"]`;
  // Event'in hemen ardına değil, başlığın sonuna (FEN/SetUp sırası PGN için önemli değildir).
  return lines ? `${lines}\n${line}` : line;
}
