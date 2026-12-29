// Google Docs belgesini sitenin Markdown'ına çevirme. Saf modül (DOM yok): tests/editor-gdocs.test.js. HTML'i okuyan bölüm: gdocs.ts.
export type Run = { t: string; b?: boolean; i?: boolean; mark?: boolean; sup?: boolean; href?: string };
export type Block =
  | { kind: 'p'; runs: Run[]; quote?: boolean; role?: 'title' | 'subtitle' }
  | { kind: 'h'; runs: Run[]; level: number }
  | { kind: 'li'; runs: Run[]; level: number; n?: number } // `n`: numaralı listedeki sırası
  | { kind: 'table'; rows: Run[][][] }
  | { kind: 'img'; alt: string; file: string }
  | { kind: 'hr' };
export type Imported = { title: string; dek: string; md: string; games: number; toc: boolean };

/** Belge bağlantısından kimlik ve (varsa) sekme; tanınmazsa null. */
export function parseDocUrl(input: string): { id: string; tab?: string } | null {
  const s = input.trim(); const m = s.match(/docs\.google\.com\/(?:a\/[^/]+\/)?document\/(?:u\/\d+\/)?d\/(?!e\/)([\w-]{20,})/) ?? s.match(/drive\.google\.com\/(?:open\?(?:[^#]*&)?id=|file\/(?:u\/\d+\/)?d\/)([\w-]{20,})/);
  return m ? { id: m[1], ...(s.match(/[?&#]tab=(t\.[\w.]+)/) ? { tab: s.match(/[?&#]tab=(t\.[\w.]+)/)![1] } : {}) } : null;
}
export const exportUrl = (d: { id: string; tab?: string }) => `https://docs.google.com/document/d/${d.id}/export?format=html${d.tab ? `&tab=${d.tab}` : ''}`;

export const plain = (runs: Run[]) => runs.map((r) => r.t).join('').replace(/\u00a0/g, ' ');
const same = (a: Run, b: Run) => !a.b === !b.b && !a.i === !b.i && !a.mark === !b.mark && !a.sup === !b.sup && a.href === b.href;
const merge = (runs: Run[]) => runs.reduce<Run[]>((o, r) => { const p = o[o.length - 1]; if (p && same(p, r)) p.t += r.t; else o.push({ ...r }); return o; }, []);

/** Satır içi biçim: işaretler sözcüğe yapışır, boşluk dışarıda kalır. */
export function inline(runs: Run[], br = '<br>'): string {
  return merge(runs.filter((r) => r.t)).map((r) => {
    const t = r.t.replace(/\u00a0/g, ' '); const x = t.trim(); if (!x) return t.replace(/\n/g, br);
    const m = !/[\p{L}\p{N}]/u.test(x) ? '' : r.b && r.i ? '***' : r.b ? '**' : r.i ? '*' : ''; let s = x.split('\n').map((l) => (l.trim() ? `${m}${l.trim()}${m}` : '')).join(br);
    if (r.mark) s = `==${s}==`; if (r.sup) s = `<sup>${s}</sup>`; if (r.href) s = `[${s}](${r.href.replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
    return t.slice(0, t.length - t.trimStart().length).replace(/\n/g, br) + s + t.slice(t.trimEnd().length).replace(/\n/g, br);
  }).join('').trim();
}

const Q = '["“”„″]';
const TAGS = new RegExp(`^(?:\\[\\w+\\s+${Q}[^\\]]*${Q}\\]\\s*)+(\\(crop:[^)]*\\))?$`);
/** Başlık satırı mı (`[White “Ali”]`)? Düz tırnakla, her etiket ayrı satırda döner. */
export function tagLines(text: string): string[] | null {
  const t = text.trim(); const crop = t.match(TAGS); if (!crop) return null;
  const all = [...t.matchAll(new RegExp(`\\[(\\w+)\\s+${Q}([^\\]]*)${Q}\\]`, 'g'))].map((m) => `[${m[1]} "${/^(Result|FEN)$/.test(m[1]) ? m[2].replace(/[–—]/g, '-') : m[2].replace(/["“”„″]/g, '’')}"]`);
  if (crop[1]) all[all.length - 1] += ` ${crop[1]}`; return all;
}
const SAN = '(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]|[O0]-[O0])';
const MOVE = new RegExp(`^\\d+\\s*(?:\\.+|…)\\s*(?:…\\s*)?${SAN}`);
const goesOn = (t: string) => MOVE.test(t) || /^\{/.test(t) || (/^\(/.test(t) && (MOVE.test(t.slice(1).trim()) || /^\(\s*\{/.test(t))) || RESULT.test(t);
const RESULT = /(?:^|\s)(?:1\s*[-–—]\s*0|0\s*[-–—]\s*1|½\s*[-–—]\s*½|1\/2\s*[-–—]\s*1\/2|\*)$/;
/** Google Docs'un hamlelerde kendiliğinden değiştirdiği işaretler (yalnızca yorum dışında). */
const fixMoves = (t: string) => t.replace(/…/g, '...').replace(/[–—]/g, '-').replace(/½-½/g, '1/2-1/2').replace(/\b0-0-0\b/g, 'O-O-O').replace(/(^|[\s.])0-0(?=[\s+#!?)]|$)/g, '$1O-O');

type Depth = { c: number; v: number };
/** Hamle metni: yorum içinde kalın/italik/bağlantı korunur, hamlelerde biçim atılır. `d` ayraç derinliğini taşır. */
function moves(runs: Run[], d: Depth): string {
  const out: { run: Run; inside: boolean }[] = [];
  for (const r of runs) for (const part of r.t.replace(/\u00a0/g, ' ').split(/([{}])/)) {
    if (part === '{') { d.c = 1; out.push({ run: { t: '{' }, inside: false }); } else if (part === '}') { d.c = 0; out.push({ run: { t: '}' }, inside: false }); } else if (part) {
      if (!d.c) for (const ch of part) d.v = Math.max(0, d.v + (ch === '(' ? 1 : ch === ')' ? -1 : 0));
      out.push({ run: d.c ? { ...r, t: part } : { t: part }, inside: !!d.c });
    }
  }
  let s = ''; for (let k = 0; k < out.length;) {
    const inside = out[k].inside; const g: Run[] = []; while (k < out.length && out[k].inside === inside) g.push(out[k++].run); const raw = plain(g);
    s += inside ? raw.match(/^\s*/)![0] + inline(g, '\n') + (raw.trim() ? raw.match(/\s*$/)![0] : '') : fixMoves(raw);
  }
  return s.trim();
}

const kindText = (b: Block) => ('runs' in b ? (b.kind === 'li' && b.n !== undefined ? `${b.n}. ` : '') + plain(b.runs).trim() : '');
const inner = (runs: Run[]) => runs.filter((r) => r.t.trim());
const internal = (b: Block) => b.kind === 'p' && inner(b.runs).length > 0 && inner(b.runs).every((r) => r.href?.startsWith('#'));
/** Shift+Enter ile ayrılmış oyun satırlarını ayrı paragraflara böler. */
function splitLines(b: Block): Block[] {
  if (b.kind !== 'p' || !tagLines(plain(b.runs).split('\n')[0])) return [b];
  const lines: Run[][] = [[]]; for (const r of b.runs) r.t.split('\n').forEach((t, i) => { if (i) lines.push([]); if (t) lines[lines.length - 1].push({ ...r, t }); });
  return lines.map((runs) => ({ kind: 'p', runs }));
}

/** `name`: belgenin adı; belgede başlık yoksa o kullanılır. */
export function toMarkdown(source: Block[], name = ''): Imported {
  let list = source.flatMap(splitLines).filter((b) => !('runs' in b) || plain(b.runs).trim());
  const toc = list.some(internal); list = list.filter((b) => !internal(b)).map((b) => ('runs' in b ? { ...b, runs: b.runs.map((r) => (r.href?.startsWith('#') ? { ...r, href: undefined } : r)) } : b));
  // Başlık ve dek yazının üst bilgisidir, metne girmez.
  const flat = (b?: Block) => (b && 'runs' in b ? plain(b.runs).replace(/\s+/g, ' ').trim() : ''); const take = (b?: Block) => { if (b) list = list.filter((x) => x !== b); return flat(b); };
  const h1 = list[0]?.kind === 'h' && list.filter((b) => b.kind === 'h' && b.level === (list[0] as { level: number }).level).length === 1 && (list[0] as { level: number }).level === 1 ? list[0] : undefined;
  const title = take(list.find((b) => b.kind === 'p' && b.role === 'title') ?? h1) || name.trim(); const dek = take(list.find((b) => b.kind === 'p' && b.role === 'subtitle'));
  list = list.map((b) => (b.kind === 'p' && b.role === 'title' ? { kind: 'h', level: 0, runs: b.runs } : b));
  // Sitede ara başlık `###` ile başlar: belgede kullanılan düzeyler sırayla ###, ####, ##### olur.
  const levels = [...new Set(list.flatMap((b) => (b.kind === 'h' ? [b.level] : [])))].sort((a, b) => a - b); const heading = (b: Block & { kind: 'h' }) => `${'#'.repeat(3 + Math.min(2, levels.indexOf(b.level)))} ${inline(b.runs.map((r) => ({ ...r, b: false })), ' ')}`;
  const image = (b: Block & { kind: 'img' }) => `![${b.alt.replace(/[[\]\n]/g, ' ').trim()}](images/${b.file})`;

  const out: string[] = []; let games = 0; let last: 'quote' | 'ul' | 'ol' | 'fen' | '' = '';
  const put = (s: string, k: typeof last = '') => { if (k && k === last) out[out.length - 1] += (k === 'quote' ? '\n>\n' : '\n') + s; else out.push(s); last = k; };
  for (let i = 0; i < list.length; i++) {
    const b = list[i]; const tags = b.kind === 'p' ? tagLines(plain(b.runs)) : null;
    if (tags) {
      const head = [...tags]; let j = i + 1; const lone = head.every((t) => t.startsWith('[FEN '));
      if (!lone) for (let t; list[j]?.kind === 'p' && (t = tagLines(kindText(list[j]))) && !t[0].startsWith('[Event '); j++) head.push(...t);
      if (lone) { put(head.join('\n'), 'fen'); continue; }
      let text = ''; const d: Depth = { c: 0, v: 0 };
      for (; j < list.length; j++) {
        const x = list[j]; const t = kindText(x); const open = d.c || d.v; if (tagLines(t)?.[0].startsWith('[Event ')) break;
        if (!open && (!t || x.kind === 'h' || !goesOn(t) || RESULT.test(text))) break;
        const gap = d.c ? '\n\n' : '\n'; let s = '';
        if (x.kind === 'img') s = image(x); else if (x.kind === 'h' && d.c) s = `### ${moves(x.runs.map((r) => ({ ...r, b: false })), d)}`; else if ('runs' in x) s = moves(x.kind === 'li' ? [{ t: x.n !== undefined ? `${x.n}. ` : '- ' }, ...x.runs] : x.runs, d); else break;
        text += (text ? gap : '') + s;
      }
      games++; put(head.join('\n') + (text ? `\n\n${text}` : '')); i = j - 1; continue;
    }
    if (b.kind === 'h') put(heading(b));
    else if (b.kind === 'hr') { if (i < list.length - 1 && out.length) put('***'); }
    else if (b.kind === 'img') put(image(b));
    else if (b.kind === 'li') put(`${'   '.repeat(b.level)}${b.n !== undefined ? `${b.n}.` : '-'} ${inline(b.runs)}`, b.level && /^[uo]l$/.test(last) ? last : b.n !== undefined ? 'ol' : 'ul');
    else if (b.kind === 'table') {
      const w = Math.max(...b.rows.map((r) => r.length)); const row = (r: Run[][]) => `| ${Array.from({ length: w }, (_, k) => inline(r[k] ?? []).replace(/^(<br>)+|(<br>)+$/g, '').replace(/\|/g, '\\|')).join(' | ')} |`;
      put([row(b.rows[0]), `|${' --- |'.repeat(w)}`, ...b.rows.slice(1).map(row)].join('\n'));
    } else {
      const s = inline(b.runs); const typed = /^>\s?/.test(s); // belgeye elle yazılmış site işaretleri (`>`, `###`, `==`) olduğu gibi kalır
      if (typed || b.quote) put(`> ${s.replace(/^>\s?/, '')}`, 'quote'); else put(s.replace(/^(\d+)\.(\s)/, '$1\\.$2'));
    }
  }
  return { title, dek, md: out.join('\n\n') + (out.length ? '\n' : ''), games, toc };
}
