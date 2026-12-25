// Run: node test/pgn.test.mjs   (no dependencies)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const here = new URL('.', import.meta.url).pathname;
globalThis.Chess = require('../vendor/chess.cjs').Chess;
const P = require('../src/pgn.cjs');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').join('\n     ')); }
}
const errs = (g) => g.errors.filter((e) => e.level !== 'warn');
const mainSans = (g) => g.main.nodes.map((n) => n.san);

const doc = readFileSync(here + 'test-games.pgn', 'utf8');
const games = P.findGames(doc);

t('multi-doc: finds 6 games, ignores prose', () => {
  assert.equal(games.length, 6, games.map((g) => g.label).join(' | '));
  assert.ok(!games.some((g) => /apples|Some prose/.test(g.text)));
});
t('1 basic: full game, mate, no errors', () => {
  const g = P.parseGame(games[0].text);
  assert.equal(g.headers.White, 'Adolf Anderssen');
  assert.equal(g.headers.ECO, 'C52');
  assert.equal(g.main.nodes.length, 47);
  assert.equal(errs(g).length, 0, JSON.stringify(g.errors));
  assert.equal(g.result, '1-0');
  const c = new Chess(g.main.nodes.at(-1).fen);
  assert.ok(c.isCheckmate());
});
t('4 comments preserved', () => {
  const g = P.parseGame(games[0].text);
  assert.equal(g.main.nodes[6].comment, 'The Evans Gambit.');
  assert.match(g.main.nodes[14].comment, /Anderssen/);
});
t('5 nested variations', () => {
  const g = P.parseGame(games[1].text);
  assert.equal(errs(g).length, 0, JSON.stringify(g.errors));
  const e5 = g.main.nodes[1];
  assert.equal(e5.vars.length, 1);
  const c5 = e5.vars[0];
  assert.deepEqual(c5.nodes.map((n) => n.san), ['c5', 'Nf3', 'd6']);
  assert.equal(c5.nodes[1].vars.length, 1);
  const nc3 = c5.nodes[1].vars[0];
  assert.deepEqual(nc3.nodes.map((n) => n.san), ['Nc3', 'Nc6', 'g3']);
  assert.equal(nc3.nodes[1].vars[0].nodes[0].san, 'e6');
  assert.equal(c5.parentNode, e5);
  assert.equal(nc3.nodes[1].vars[0].parentIdx, 1);
  // variation positions are rooted at the position BEFORE the replaced move
  assert.equal(c5.startFen, e5.fenBefore);
  assert.equal(g.main.nodes[2].nags.length + g.main.nodes[3].nags.length, 1); // $1
  assert.equal(g.result, '1/2-1/2');
});
t('6 custom FEN + SetUp', () => {
  const g = P.parseGame(games[2].text);
  assert.equal(g.startFen, '8/8/8/4k3/8/8/4P3/4K3 w - - 0 1');
  assert.deepEqual(mainSans(g), ['Kd2', 'Kd4', 'e3+', 'Ke5', 'Ke2', 'Ke4']);
  assert.equal(errs(g).length, 0);
});
t('7/8/9 castling, en passant, promotion', () => {
  const g = P.parseGame(games[3].text);
  assert.equal(errs(g).length, 0, JSON.stringify(g.errors));
  const sans = mainSans(g);
  assert.ok(sans.includes('O-O'));
  const ep = g.main.nodes.find((n) => n.san === 'exd6');
  assert.equal(ep.captured, 'p');
  const promo = g.main.nodes.find((n) => n.san === 'bxa8=Q');
  assert.equal(promo.promotion, 'q');
  // en passant removed the d5 pawn: rank 5 of the FEN after exd6 has no black pawn on d5
  assert.ok(!new Chess(ep.fen).get('d5'));
  assert.equal(new Chess(ep.fen).get('d6').type, 'p');
});
t('2 no headers (move numbers without dots)', () => {
  assert.equal(games[4].headers.White, undefined);
  const g = P.parseGame(games[4].text);
  assert.equal(g.main.nodes.length, 14);
  assert.equal(errs(g).length, 0, JSON.stringify(g.errors));
});
t('10 invalid move is reported with its location, earlier moves kept', () => {
  const g = P.parseGame(games[5].text);
  const e = errs(g);
  assert.equal(e.length, 1);
  assert.match(e[0].msg, /Bxf7/);
  assert.match(e[0].msg, /move 4, White/);
  assert.equal(g.main.nodes.length, 6);
});
t('mid-game movetext without FEN is rejected, never shown from the wrong position', () => {
  const g = P.parseGame('8. a3 Nbd5');
  assert.ok(g.errors.some((e) => e.fatal && /FEN/.test(e.msg)));
  const b = P.parseGame('1... e5 2. Nf3');
  assert.ok(b.errors.some((e) => e.fatal));
  const ok = P.parseGame('[FEN "4k3/8/8/8/8/8/8/4K3 w - - 0 40"]\n\n40. Kd2 Kd7');
  assert.equal(ok.errors.filter((e) => e.fatal).length, 0);
  assert.equal(ok.main.nodes[0].moveNo, 40);
});
t('prose that mentions moves is not mistaken for a game', () => {
  const prose = 'The Sicilian arises after\n1... c5 and Black fights for d4.\n\nWhite can also play 1.e4 e5 here, which is the open game.\n1.e4 is the most popular move.\n\n1. d4 d5 2. c4 e6 *';
  const gs = P.findGames(prose);
  assert.equal(gs.length, 1, gs.map((g) => g.text).join(' | '));
  assert.match(gs[0].text, /^1\. d4/);
});
t('headerless selection', () => {
  const g = P.findGames('1. d4 d5 2. c4 e6 1/2-1/2');
  assert.equal(g.length, 1);
  assert.equal(P.parseGame(g[0].text).main.nodes.length, 4);
});
t('incomplete / malformed notation', () => {
  let g = P.parseGame('[Event "x"]\n\n1. e4 e5 2. Nf3 {never closed Nc6');
  assert.ok(g.errors.some((e) => /never closed/.test(e.msg)));
  g = P.parseGame('1. e4 e5 (1... c5 2. Nf3 2... d6 3. d4');
  assert.ok(g.errors.some((e) => /missing its closing/.test(e.msg)));
  g = P.parseGame('1. e4 e5 2. Qh9 *');
  assert.ok(g.errors.some((e) => /Qh9/.test(e.msg)));
  g = P.parseGame('[FEN "not a fen"]\n\n1. e4');
  assert.ok(g.errors.some((e) => e.fatal && /FEN/.test(e.msg)));
  g = P.parseGame('1. e4 e5 2. Nf3 Nc6');
  assert.ok(g.errors.some((e) => /no result/.test(e.msg)));
});
t('unicode: figurines, en dashes, ½, curly quotes, zero-width', () => {
  const d = '[White \u201cJos\u00e9 Ra\u00fal\u201d]\n[Result "\u00bd\u2013\u00bd"]\n\n1. \u2658f3 d5 2. g3 \u2026\u200b Nf6 \u00bd\u2013\u00bd';
  const g = P.findGames(d);
  assert.equal(g.length, 1);
  const p = P.parseGame(g[0].text);
  assert.equal(p.headers.White, 'Jos\u00e9 Ra\u00fal');
  assert.deepEqual(mainSans(p), ['Nf3', 'd5', 'g3', 'Nf6']);
  assert.equal(p.result, '1/2-1/2');
});
t('annotation glyphs and zero-castling', () => {
  const g = P.parseGame('1. e4! e5?! 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Be7 5. 0-0 0-0 *');
  assert.equal(errs(g).length, 0, JSON.stringify(g.errors));
  assert.deepEqual(g.main.nodes[0].nags, [1]);
  assert.deepEqual(g.main.nodes[1].nags, [6]);
  assert.equal(g.main.nodes.at(-1).san, 'O-O');
});
t('gameAt locates by offset', () => {
  const off = doc.indexOf('Nested variations');
  assert.equal(P.gameAt(games, off), 1);
  assert.equal(P.gameAt(games, doc.indexOf('Some prose')), -1);
  assert.equal(P.gameAt(games, doc.indexOf('1. e4 e5 (1... c5') + 5), 1);
});
t('CRLF documents keep valid offsets', () => {
  const crlf = doc.replace(/\n/g, '\r\n');
  const gs = P.findGames(crlf);
  assert.equal(gs.length, 6);
  assert.ok(crlf.slice(gs[1].start, gs[1].end).includes('Nested variations'));
});
t('long game performance (1000 plies x 20 games)', () => {
  const body = Array.from({ length: 250 }, (_, i) => `${i * 2 + 1}. Nf3 Nf6 ${i * 2 + 2}. Ng1 Ng8`).join(' ');
  const big = Array.from({ length: 20 }, (_, i) => `[Event "g${i}"]\n[Result "1/2-1/2"]\n\n${body.replace(/^\d+\./, '1.')} 1/2-1/2\n`).join('\n');
  const t0 = Date.now();
  const gs = P.findGames(big);
  assert.equal(gs.length, 20);
  P.parseGame(gs[0].text);
  assert.ok(Date.now() - t0 < 2000);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
