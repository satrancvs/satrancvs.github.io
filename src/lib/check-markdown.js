// Saf (Node'a bağımlı olmayan) oyun denetimi: scripts/check-games.mjs (derleme) ve /editor/ (canlı uyarılar) aynı kodu kullanır.
// Kurallar için scripts/check-games.mjs başındaki açıklamaya ve CLAUDE.md'ye bakın.
import { Chess } from 'chess.js';
import { splitChunks } from './split-chunks.js';

const FIG = { '♔': 'K', '♕': 'Q', '♖': 'R', '♗': 'B', '♘': 'N' };
const SAN = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/;
const strip = (s) => s.replace(/[+#!?]+$/, '');
const normText = (t) => t.replace(/[♔♕♖♗♘]/g, (c) => FIG[c]).replace(/…/g, '...').replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');



export const tagOf = (hdr, name) => (hdr.match(new RegExp(`\\[${name} "([^"]*)"\\]`)) || [])[1];

// Walks one movetext. Returns { errors, lines: SAN[][], comments: [{text, depth, fenAfter, fenBefore, lastColor}] }.
export function walk(movetext, fen, where) {
  const errors = [];
  const diags = []; // { sev, message, from, to, fix? } — konumlar movetext içindeki karakter ofsetleridir
  const D = (sev, message, from, to, fix) => diags.push({ sev, message, from, to, ...(fix ? { fix } : {}) });
  const lines = [];
  const comments = [];
  const start = fen || new Chess().fen();
  let cur = new Chess(start);
  let before = start;
  let line = [];
  lines.push(line);
  const unmarked = [];
  let pending = null; // last move of the current line that has no mark or comment yet
  let pendingAt = null;
  const stack = [];
  const re = /\{[^}]*\}|\{|\}|\(|\)|[^\s(){}]+/g;
  let m;
  while ((m = re.exec(movetext))) {
    const t = m[0];
    if (t === '{' || t === '}') {
      const near = movetext.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, ' ');
      errors.push(`${where}: unbalanced "${t}" near "${near}"`); D('error', `unbalanced "${t}" near "${near}"`, m.index, m.index + 1); continue;
    }
    if (t[0] === '{') {
      const body = t.slice(1, -1);
      if (body.includes('{')) { const q = `nested "{" inside a comment: "${body.slice(0, 60).replace(/\s+/g, ' ')}…"`; errors.push(`${where}: ${q}`); D('error', q, m.index, m.index + t.length); }
      comments.push({ text: body, depth: stack.length, fenAfter: cur.fen(), fenBefore: before, last: line[line.length - 1], pos: m.index, len: t.length });
      pending = null;
      continue;
    }
    if (t === '(') {
      if (!line.length) { errors.push(`${where}: variation with no preceding move`); D('error', 'variation with no preceding move', m.index, m.index + 1); }
      stack.push({ cur, before, line, pending, pendingAt, open: m.index });
      pending = null;
      cur = new Chess(before);
      line = line.slice(0, -1); // a variation replaces the last move: keep the path from the start
      lines.push(line);
      continue;
    }
    if (t === ')') {
      if (!stack.length) { errors.push(`${where}: unbalanced ")"`); D('error', 'unbalanced ")"', m.index, m.index + 1); continue; }
      if (pending) { const q = `variation ends with "…${pending}" and no mark or comment after it`; unmarked.push(`${where}: ${q}`); D('warning', q, pendingAt.from, pendingAt.to); }
      ({ cur, before, line, pending, pendingAt } = stack.pop());
      continue;
    }
    if (/^\$\d+$/.test(t) || /^(\+-|-\+|\+\/-|-\/\+|\+\/=|=\/\+|=|∞|⩲|⩱|±|∓|□)$/.test(t)) { pending = null; continue; }
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)) continue;
    let san = t.replace(/^\d+(\.\.\.|\.)/, '');
    if (!san) continue;
    san = san.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O').replace(/[!?]+$/, '');
    before = cur.fen();
    pending = /[!?#]$/.test(t) ? null : movetext.slice(Math.max(0, m.index - 36), m.index + t.length).replace(/\s+/g, ' ');
    pendingAt = { from: m.index, to: m.index + t.length };
    try { cur.move(san, { strict: true }); line.push(strip(san)); }
    catch {
      errors.push(`${where}: illegal move "${t}" (position ${before})`);
      // ChessPublica katı kipte gereksiz ayrımı (Nfd6 yerine Nd6) kabul etmez: chess.js'in kendi yazımı varsa tek tıkla düzeltilir.
      let fix;
      try {
        const alt = new Chess(before).move(san);
        const pre = (t.match(/^\d+(\.\.\.|\.)/) || [''])[0];
        const marks = (t.match(/[!?]+$/) || [''])[0];
        if (alt && alt.san !== san) fix = { label: `“${san}” → “${alt.san}”`, from: m.index + pre.length, to: m.index + t.length - marks.length, insert: alt.san };
      } catch { /* gerçekten yasadışı */ }
      D('error', `illegal move "${t}" (position ${before})`, m.index, m.index + t.length, fix);
      return { errors, lines, comments, broken: true, diags };
    }
  }
  if (stack.length) { errors.push(`${where}: ${stack.length} unclosed "("`); D('error', `${stack.length} unclosed "("`, stack[0].open, stack[0].open + 1); }
  return { errors, lines, comments, unmarked, diags };
}

export const playFrom = (fen, sans) => { try { const g = new Chess(fen); for (const s of sans) g.move(s, { strict: true }); return true; } catch { return false; } };

// Prose runs: numbered SAN tokens in comment text (figurines normalised). Returns [{ sans, numbered }].
export function proseRuns(text) {
  const raw = normText(text).replace(/[,;:]/g, ' ').replace(/[()[\]]/g, ' | ').split(/\s+/).filter(Boolean);
  // Book style "9 e5" (number without a dot) counts as a numbered move when a SAN token follows.
  const isSan = (x) => SAN.test(strip(x.replace(/[!?]+$/, '')));
  const toks = raw.map((x, i) => (/^\d{1,3}$/.test(x) && raw[i + 1] && isSan(raw[i + 1]) ? x + '.' : x))
    .map((x) => x.replace(/[’'][a-zçğıöşüâî]+$/i, '').replace(/[.]+$/, (d) => (/^\d+$/.test(x.slice(0, -d.length)) ? d : '')));
  const runs = [];
  for (let k = 0; k < toks.length; k++) {
    const mm = toks[k].match(/^(\d+)(\.\.\.|\.)(.*)$/);
    if (!mm) continue;
    const sans = [];
    let j = k;
    let lastPly = null;
    while (j < toks.length) {
      const nm = toks[j].match(/^(\d+)(\.\.\.|\.)/);
      let tk = toks[j].replace(/^\d+(\.\.\.|\.)/, '');
      if (nm) {
        const ply = 2 * parseInt(nm[1], 10) - (nm[2] === '.' ? 1 : 0);
        if (lastPly !== null && ply !== lastPly + 1) break; // a new, unrelated line starts here
        lastPly = ply - 1;
      }
      if (!tk) { j++; continue; }
      tk = tk.replace(/[!?]+$/, '').replace(/[⩲⩱∓±=+\-−]+$/, (x) => (/^[+#]$/.test(x) ? x : ''));
      if (SAN.test(tk)) { sans.push(strip(tk)); lastPly = (lastPly ?? 0) + 1; j++; } else break;
    }
    if (sans.length) runs.push({ sans, from: k });
    k = Math.max(k, j - 1);
  }
  return runs;
}

export const covered = (lines, sans) => lines.some((l) => { for (let i = 0; i + sans.length <= l.length; i++) { if (sans.every((s, n) => l[i + n] === s)) return true; } return false; });

const PIECE_RE = { K: '[K♔]', Q: '[Q♕]', R: '[R♖]', B: '[B♗]', N: '[N♘]' };
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Yorum metninde bir hamle satırının başladığı yeri bulur (numara + ilk hamle). */
function locateRun(text, sans) {
  const f = sans[0];
  const body = PIECE_RE[f[0]] ? PIECE_RE[f[0]] + escRe(f.slice(1)) : escRe(f);
  const mm = new RegExp('\\d+\\s*(?:\\.\\.\\.|…|\\.)\\s*' + body).exec(text);
  return mm ? { from: mm.index, to: mm.index + mm[0].length } : null;
}
/** `fen` konumundan başlayan SAN dizisini numaralı yazar: "12. Ne2 f5" / "12... Ne6 d5". */
export function numberedLine(fen, sans) {
  const [, side, , , , full] = fen.split(' ');
  let no = parseInt(full, 10) || 1, white = side !== 'b';
  return sans.map((x, i) => { const pre = white ? `${no}. ` : i === 0 ? `${no}... ` : ''; if (!white) no++; white = !white; return pre + x; }).join(' ');
}

/**
 * Tek bir oyunu (başlık + hamle metni) denetler. `next`: hamle metni ya da yoksa null.
 * Dönüş: errors/warnings/unmarked (metin) + diags: { where: 'header' | 'moves', sev, message, from, to, fix? } (ofsetler ilgili bloğun içinde).
 */
export function checkGame(hdr, next, { file = 'yazı.md', gameMoves = [], allowed = () => false } = {}) {
  const errors = [];
  const warnings = [];
  const unmarked = [];
  const diags = [];
  const white = tagOf(hdr, 'White'); const black = tagOf(hdr, 'Black');
  const where = `${file}: ${white ?? '?'} – ${black ?? '?'}`;
  const fen = tagOf(hdr, 'FEN');
  const isPlayer = ['player', 'study'].includes(tagOf(hdr, 'View'));
  const err = (where_, message, from, to, fix) => { errors.push(`${where}: ${message}`); diags.push({ where: where_, sev: 'error', message, from, to, ...(fix ? { fix } : {}) }); };
  const rm = /\[Round "\?"\]/.exec(hdr);
  if (rm) {
    const end = rm.index + rm[0].length + (hdr[rm.index + rm[0].length] === '\n' ? 1 : 0);
    err('header', '[Round "?"] prints "? . tur"; remove the tag', rm.index, rm.index + rm[0].length, { label: 'Satırı sil', from: rm.index, to: end, insert: '' });
  }
  if (next === null) {
    if (!isPlayer) err('header', 'game header without movetext (the game would be lost)', 0, hdr.length);
    else if (!gameMoves.some((g) => g.white === white && g.black === black && g.date === tagOf(hdr, 'Date'))) err('header', '[View "player"] without movetext and no earlier copy of the game', 0, hdr.length);
    return { errors, warnings, unmarked, diags, hasMoves: false, white, black };
  }
  gameMoves.push({ white, black, date: tagOf(hdr, 'Date') });
  const hm = /\[#\]/.exec(next);
  if (!isPlayer && hm) err('moves', '[#] shows as text in a <pgn> game; use [D]', hm.index, hm.index + 3, { label: '[#] → [D]', from: hm.index, to: hm.index + 3, insert: '[D]' });
  const w = walk(next, fen, where);
  errors.push(...w.errors);
  unmarked.push(...(w.unmarked ?? []));
  w.diags.forEach((d) => diags.push({ where: 'moves', ...d }));
  if (w.broken) return { errors, warnings, unmarked, diags, hasMoves: true, white, black };
  for (const c of w.comments) {
    const at = (idx, len) => ({ from: c.pos + 1 + idx, to: c.pos + 1 + idx + len });
    // (a) move-number-led parentheses inside a comment: ChessPublica plays them (or drops them).
    for (const pm of c.text.matchAll(/\(\s*\d+\.+[^()]*\)/g)) {
      const sans = proseRuns(pm[0])[0]?.sans ?? [];
      const blk = /^\(\s*\d+\.\.\./.test(pm[0]);
      const ok = sans.length && [c.fenAfter, c.fenBefore].some((f) => new Chess(f).turn() === (blk ? 'b' : 'w') && playFrom(f, sans));
      if (!ok) { const sp = at(pm.index, pm[0].length); err('moves', `comment contains "${pm[0].slice(0, 70)}", a move line ChessPublica cannot play (it would be deleted)`, sp.from, sp.to); }
    }
    for (const r of proseRuns(c.text)) {
      if (covered(w.lines, r.sans)) continue;
      const text = r.sans.join(' ');
      if (r.sans.length < 2) { warnings.push(`${where}: single move "${text}" in a comment is not in any line`); continue; }
      if (allowed(text)) continue;
      const turn = (f) => new Chess(f).turn();
      const legal = [c.fenAfter, c.fenBefore].some((f) => playFrom(f, r.sans) && (turn(f) === 'w' || turn(f) === 'b'));
      const loc = locateRun(c.text, r.sans) ?? { from: 0, to: c.text.length };
      const sp = at(loc.from, loc.to - loc.from);
      // Hamle satırı bir önceki hamlenin alternatifiyse (fenBefore'dan oynanabiliyorsa) varyanta çevrilir: yorumun hemen ardına yazılır.
      const asAlt = c.last && playFrom(c.fenBefore, r.sans);
      const fix = asAlt ? { label: `Varyanta çevir: ( ${numberedLine(c.fenBefore, r.sans)} )`, from: c.pos + c.len, to: c.pos + c.len, insert: ` ( ${numberedLine(c.fenBefore, r.sans)} )` } : undefined;
      err('moves', `comment move line "${text}" is ${legal ? 'playable here but not a variation' : 'not playable from the position (typo or wrong move number?)'}`, sp.from, sp.to, fix);
    }
  }
  return { errors, warnings, unmarked, diags, hasMoves: true, white, black };
}

/** Tek bir Markdown yazısını denetler. `allow`: [{ file, run, reason }] (check-games.allow.json). */
export function checkMarkdown(md, file = 'yazı.md', allow = []) {
  const allowed = (f, run) => allow.some((a) => a.file === f && a.run === run);
  const errors = [];
  const warnings = [];
  const unmarked = [];
  const chunks = splitChunks(md);
  const gameMoves = []; // for "[View player]" copies
  for (let i = 0; i < chunks.length; i++) {
    const hdr = chunks[i];
    if (!/^\[Event /.test(hdr)) continue;
    const next = chunks[i + 1] ?? '';
    const hasMoves = /^(\d+\s?\.|\{)/.test(next);
    const r = checkGame(hdr, hasMoves ? next : null, { file, gameMoves, allowed: (run) => allowed(file, run) });
    errors.push(...r.errors); warnings.push(...r.warnings); unmarked.push(...r.unmarked);
    if (hasMoves) i++;
  }
  return { errors, warnings, unmarked };
}
