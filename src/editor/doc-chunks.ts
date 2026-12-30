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

/* ---- Önizlemeyi imleçle eşleştirme ---- */
export type Anchor = { kind: 'heading' | 'game' | 'text'; key: string } | null;

/** Karşılaştırma anahtarı: harf ve rakamlar dışındaki her şey (tırnak, tire, boşluk, işaretler) atılır; önizleme tipografiyi değiştirdiği için. */
export const keyOf = (s: string) => s.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '');
const surname = (n: string) => (n.includes(',') ? n.split(',')[0] : n.trim().split(/\s+/).pop() ?? '');

/** İmlecin bulunduğu bloğu önizlemede bulmak için bir ipucu: başlık metni, oyuncu soyadı ya da paragrafın ilk sözcükleri. */
export function anchorAt(doc: string, pos: number): Anchor {
  const cs = chunksWithPos(doc);
  if (!cs.length) return null;
  let i = cs.findIndex((c) => pos >= c.from && pos <= c.to);
  if (i < 0) { i = cs.findIndex((c) => c.from > pos); if (i < 0) i = cs.length - 1; }
  if (/^\s*(\d+\s*\.|\{)/.test(cs[i].text) && i > 0 && /^\s*\[Event\s/.test(cs[i - 1].text)) i--; // hamle metni → oyunun başlığı
  const t = cs[i].text.trim();
  if (/^\[Event\s/.test(t)) { const w = tagValue(t, 'White'); const k = w ? keyOf(surname(w)) : ''; return k.length >= 3 ? { kind: 'game', key: k } : null; }
  if (/^\[FEN\s/.test(t) || /^!\[/.test(t)) return null;
  const h = t.match(/^#{1,6}\s+(.+)/);
  if (h) { const k = keyOf(h[1].replace(/[*=_`]/g, '')); return k.length >= 3 ? { kind: 'heading', key: k.slice(0, 40) } : null; }
  const first = t.split('\n').map((l) => l.replace(/^\s*(?:>\s?|[-*]\s+|\d+\.\s+)+/, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*=_`]/g, '').trim()).find(Boolean) ?? '';
  const k = keyOf(first).slice(0, 28);
  return k.length >= 6 ? { kind: 'text', key: k } : null;
}

/* ---- Anahat: başlıklar ve oyunlar ---- */
export type OutlineItem = { kind: 'heading' | 'game'; level: number; title: string; from: number; to: number };

export function outlineOf(doc: string): OutlineItem[] {
  const cs = chunksWithPos(doc);
  const out: OutlineItem[] = [];
  for (let i = 0; i < cs.length; i++) {
    const t = cs[i].text.trim();
    const h = t.match(/^(#{1,6})\s+(.+)/);
    if (h) { out.push({ kind: 'heading', level: h[1].length, title: h[2].replace(/[*=_`]/g, '').trim(), from: cs[i].from, to: cs[i].to }); continue; }
    if (/^\[Event\s/.test(t)) {
      const mv = cs[i + 1] && /^\s*(\d+\s*\.|\{)/.test(cs[i + 1].text) ? cs[i + 1] : null;
      const w = tagValue(t, 'White'), b = tagValue(t, 'Black'), r = tagValue(t, 'Round');
      out.push({ kind: 'game', level: 0, title: `${r ? r + '. tur · ' : ''}${w || b ? `${w ?? '?'} – ${b ?? '?'}` : tagValue(t, 'Event') || 'Oyun'}`, from: cs[i].from, to: mv ? mv.to : cs[i].to });
      if (mv) i++;
    }
  }
  return out;
}
