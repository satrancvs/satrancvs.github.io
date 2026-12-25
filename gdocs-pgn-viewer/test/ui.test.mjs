// End-to-end test of the sidebar in headless Chromium, with a mocked Code.gs.
//   node build.mjs && node test/ui.test.mjs         (uses /opt/pw-browsers/chromium if CHROMIUM_PATH is unset)
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = new URL('.', import.meta.url).pathname;
const doc = readFileSync(here + 'test-games.pgn', 'utf8');

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
let pass = 0, fail = 0;
async function t(name, fn) {
  const ctx = await browser.newContext({ viewport: { width: 300, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await fn(page, errors);
    assert.deepEqual(errors, [], 'page errors');
    pass++; console.log('ok   ' + name);
  } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + String(e.message || e).split('\n').join('\n     ')); }
  await ctx.close();
}
async function open(page, mock) {
  await page.addInitScript((m) => { window.__MOCK__ = m; }, mock);
  await page.goto('file://' + here + 'preview.html');
  await page.waitForFunction(() => !document.querySelector('#msg .spinner'));
}
const at = (s, from = 0) => doc.indexOf(s, from);
const cursorIn = (s) => ({ text: doc, cursor: { offset: at(s) + 3 }, selection: null });

// board DOM must equal the FEN of the current position (never display a wrong position)
async function assertBoardMatchesCurrent(page) {
  const r = await page.evaluate(() => {
    const S = window.__pgn.S, line = S.cur.line;
    const fen = S.cur.i < 0 ? line.startFen : line.nodes[S.cur.i].fen;
    const c = new window.Chess(fen), want = {};
    c.board().forEach((row) => row.forEach((p) => { if (p) want[p.square] = (p.color === 'w' ? 'w' : 'b') + p.type; }));
    const got = {};
    document.querySelectorAll('#board .piece').forEach((e) => { got[e.dataset.sq] = e.classList.contains('w') ? 'w' : 'b'; got[e.dataset.sq] += ''; got[e.dataset.sq + '#g'] = e.textContent; });
    const glyph = { k: '\u265a', q: '\u265b', r: '\u265c', b: '\u265d', n: '\u265e', p: '\u265f' };
    const bad = [];
    Object.keys(want).forEach((sq) => { if (got[sq] !== want[sq][0] || got[sq + '#g'] !== glyph[want[sq][1]] + '\uFE0E') bad.push(sq); });
    const n = document.querySelectorAll('#board .piece').length;
    return { fen, bad, n, expect: Object.keys(want).length };
  });
  assert.equal(r.n, r.expect, 'piece count for ' + r.fen);
  assert.deepEqual(r.bad, [], 'wrong squares for ' + r.fen);
}
const clickSq = (page, sq) => page.evaluate((s) => {
  const r = document.querySelector(`#board rect[data-sq="${s}"]`).getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, sq).then((p) => page.mouse.click(p.x, p.y));

await t('1 basic game: loads at cursor, every ply matches, mate shown', async (page) => {
  await open(page, cursorIn('Adolf Anderssen'));
  assert.match(await page.textContent('#ginfo'), /Adolf Anderssen.*Jean Dufresne/);
  assert.match(await page.textContent('#ginfo'), /C52/);
  await assertBoardMatchesCurrent(page);
  for (let i = 0; i < 47; i++) { await page.keyboard.press('ArrowRight'); await assertBoardMatchesCurrent(page); }
  assert.match(await page.textContent('#status'), /Checkmate.*White wins.*1-0/);
  assert.ok(await page.isDisabled('#bNext'));
  for (let i = 0; i < 47; i++) { await page.keyboard.press('ArrowLeft'); }
  await assertBoardMatchesCurrent(page);
  await page.keyboard.press('End'); await assertBoardMatchesCurrent(page);
  await page.keyboard.press('Home'); assert.equal(await page.evaluate(() => window.__pgn.S.cur.i), -1);
  await page.screenshot({ path: here + 'shot-1.png' });
});

await t('multiple games: picker lists all, switching works, cursor selects game', async (page) => {
  await open(page, cursorIn('Nested variations'));
  const opts = await page.$$eval('#games option', (o) => o.map((x) => x.textContent));
  assert.equal(opts.length, 6);
  assert.match(await page.textContent('#ginfo'), /Player, A/);
  await page.selectOption('#games', '0');
  assert.match(await page.textContent('#ginfo'), /Anderssen/);
});

await t('flip board', async (page) => {
  await open(page, cursorIn('Adolf Anderssen'));
  const before = await page.$eval('#board rect[data-sq="a1"]', (r) => r.getAttribute('x'));
  await page.keyboard.press('f');
  const after = await page.$eval('#board rect[data-sq="a1"]', (r) => r.getAttribute('x'));
  assert.notEqual(before, after);
  assert.equal(before, '0'); assert.equal(after, '70');
  await assertBoardMatchesCurrent(page);
});

await t('variations: enter, navigate, exit, return to main line; board always correct', async (page) => {
  await open(page, cursorIn('Nested variations'));
  await page.keyboard.press('ArrowRight'); // 1. e4
  assert.ok(await page.isVisible('#alts'));          // after 1.e4 the next move (1...e5) has a variation
  await page.keyboard.press('Home');
  assert.equal(await page.isVisible('#alts'), false); // start: next move 1.e4 has none
  await page.keyboard.press('ArrowRight');           // 1. e4 (main) ; next is 1...e5 with variation 1...c5
  assert.ok(await page.isVisible('#alts'));
  assert.match(await page.textContent('#alts'), /1\.\.\. e5 \(main\)/);
  assert.match(await page.textContent('#alts'), /1\.\.\. c5/);
  await page.keyboard.press('ArrowDown');            // enter variation: c5
  let cur = await page.evaluate(() => { const S = window.__pgn.S; return S.cur.line.nodes[S.cur.i].san + '|' + (S.cur.line !== S.game.main); });
  assert.equal(cur, 'c5|true');
  await assertBoardMatchesCurrent(page);
  await page.keyboard.press('ArrowRight'); await assertBoardMatchesCurrent(page);   // 2. Nf3
  // nested: 2. Nc3 variation
  await page.keyboard.press('ArrowLeft');
  assert.ok(await page.isVisible('#alts'));
  await page.keyboard.press('ArrowDown');
  cur = await page.evaluate(() => { const S = window.__pgn.S; return S.cur.line.nodes[S.cur.i].san; });
  assert.equal(cur, 'Nc3'); await assertBoardMatchesCurrent(page);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await assertBoardMatchesCurrent(page); // Nc6, g3
  // step back out of the nested variation with ArrowLeft all the way: lands in parent line before the replaced move
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  assert.equal(await page.evaluate(() => window.__pgn.S.cur.i), -1);   // start of the Nc3 variation
  await page.keyboard.press('ArrowLeft');                              // back out into the c5 line
  cur = await page.evaluate(() => { const S = window.__pgn.S; return { san: S.cur.i < 0 ? null : S.cur.line.nodes[S.cur.i].san, main: S.cur.line === S.game.main }; });
  assert.deepEqual(cur, { san: 'c5', main: false });
  await assertBoardMatchesCurrent(page);
  await page.keyboard.press('ArrowUp'); // exit variation => main line, at the move it branched from
  cur = await page.evaluate(() => { const S = window.__pgn.S; return { san: S.cur.line.nodes[S.cur.i].san, main: S.cur.line === S.game.main }; });
  assert.deepEqual(cur, { san: 'e5', main: true });
  await assertBoardMatchesCurrent(page);
  // click a move inside a variation in the list
  await page.click('.var .mv >> text=Nf3');
  assert.equal(await page.evaluate(() => window.__pgn.S.cur.line !== window.__pgn.S.game.main), true);
  await assertBoardMatchesCurrent(page);
  // list: current highlighted, main line bold, variation visually nested
  assert.equal(await page.locator('#moves .mv.cur').count(), 1);
  assert.ok(await page.locator('#moves .var .var').count() >= 1);
  await page.screenshot({ path: here + 'shot-2-variations.png' });
});

await t('comments: shown for the current move, and in the list', async (page) => {
  await open(page, cursorIn('Adolf Anderssen'));
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
  assert.equal(await page.textContent('#comment'), 'The Evans Gambit.');
  await page.keyboard.press('ArrowRight');
  assert.ok(!(await page.isVisible('#comment')));
  assert.match(await page.textContent('#moves'), /The Evans Gambit/);
  await page.uncheck('#showCmt');
  assert.equal(await page.isVisible('#moves .cmt'), false);
});

await t('custom FEN / SetUp: starts from that position', async (page) => {
  await open(page, cursorIn('Custom FEN'));
  assert.match(await page.textContent('#ginfo'), /custom position/);
  assert.equal(await page.locator('#board .piece').count(), 3);
  await assertBoardMatchesCurrent(page);
  await page.keyboard.press('ArrowRight');
  await assertBoardMatchesCurrent(page);
  assert.match(await page.textContent('#status'), /Black to move/);
});

await t('castling, en passant, promotion from the PGN render correctly', async (page) => {
  await open(page, cursorIn('Castling, en passant'));
  const n = await page.evaluate(() => window.__pgn.S.game.main.nodes.length);
  for (let i = 0; i < n; i++) { await page.keyboard.press('ArrowRight'); await assertBoardMatchesCurrent(page); }
  // after the promotion move, White has an extra queen on a8
  const fen = await page.textContent('#fenText');
  assert.match(fen, /^Q/);
});

await t('no-header game and selection of one game among several', async (page) => {
  const off = at('1 e4 e5 2 Nf3');
  await open(page, { text: doc, cursor: null, selection: { text: '1 e4 e5 2 Nf3 Nc6 3 Bb5 a6 *', offset: off } });
  assert.match(await page.textContent('#msg'), /selection/);
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(() => window.__pgn.S.cur.i), 5);
  await assertBoardMatchesCurrent(page);
});

await t('selection of moves only from the middle falls back to the enclosing game', async (page) => {
  const off = at('9.Bxd5 Nxd5'.replace('9.', '9.')) ;
  const start = at('8. a3 Nbd5');
  await open(page, { text: doc, cursor: null, selection: { text: '8. a3 Nbd5', offset: start } });
  assert.match(await page.textContent('#ginfo'), /Tester/);
  assert.match(await page.textContent('#msg'), /Loaded/);
  void off;
});

await t('illegal move: partial game shown, error names the move', async (page) => {
  await open(page, cursorIn('Broken game'));
  const m = await page.textContent('#msg');
  assert.match(m, /Bxf7/); assert.match(m, /move 4, White/);
  assert.ok(await page.isVisible('#gameview'));
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(() => window.__pgn.S.cur.i), 5);   // 3...a6 is the last loaded move
  await assertBoardMatchesCurrent(page);
});

await t('cursor in prose between games: helpful message + picker', async (page) => {
  await open(page, { text: doc, cursor: { offset: at('Some prose') + 5 }, selection: null });
  assert.match(await page.textContent('#msg'), /not inside a PGN game/);
  assert.ok(await page.isVisible('#games'));
  assert.equal(await page.isVisible('#gameview'), false);
  await page.selectOption('#games', '1');
  assert.ok(await page.isVisible('#gameview'));
});

await t('no PGN at all / empty document', async (page) => {
  await open(page, { text: 'Just an article about chess.\nNothing here.', cursor: { offset: 3 }, selection: null });
  assert.match(await page.textContent('#msg'), /No PGN game found/);
  assert.equal(await page.isVisible('#gameview'), false);
  await page.close().catch(() => {});
});
await t('empty document', async (page) => {
  await open(page, { text: '', cursor: { offset: 0 }, selection: null });
  assert.match(await page.textContent('#msg'), /empty/);
});

await t('invalid FEN is reported and no board is shown', async (page) => {
  const bad = '[Event "x"]\n[SetUp "1"]\n[FEN "8/8/8/8 w - - 0 1"]\n\n1. e4 *';
  await open(page, { text: bad, cursor: { offset: 5 }, selection: null });
  assert.match(await page.textContent('#msg'), /FEN/);
  assert.equal(await page.isVisible('#gameview'), false);
});

await t('server failure shows a plain-language error', async (page) => {
  await open(page, { fail: 'Exception: Service unavailable', text: '' });
  assert.match(await page.textContent('#msg'), /Could not read the document/);
});

await t('explore: legal-move hints, own moves, en passant & castling by clicking, back to game', async (page) => {
  await open(page, { text: '[Event "x"]\n\n1. e4 *', cursor: { offset: 3 }, selection: null });
  await page.keyboard.press('Home');
  await clickSq(page, 'e2');
  assert.equal(await page.locator('#board .hint').count(), 2);          // e3, e4
  await clickSq(page, 'e4');                                             // matches PGN move => main line
  assert.equal(await page.evaluate(() => window.__pgn.S.cur.line === window.__pgn.S.game.main), true);
  await clickSq(page, 'e7'); await clickSq(page, 'e5');                  // not in PGN => exploration
  assert.ok(await page.isVisible('#explore'));
  assert.match(await page.textContent('#moves'), /Your exploration/);
  await assertBoardMatchesCurrent(page);
  await clickSq(page, 'e1'); assert.equal(await page.locator('#board .hint').count(), 1); // only Ke2
  // illegal click does nothing
  await clickSq(page, 'g1'); await clickSq(page, 'g5');
  assert.equal(await page.evaluate(() => window.__pgn.S.cur.i), 0);
  await page.click('#discard');
  assert.equal(await page.isVisible('#explore'), false);
  assert.equal(await page.evaluate(() => window.__pgn.S.cur.line === window.__pgn.S.game.main), true);
});

await t('explore: castling, en passant, checkmate (fool\'s mate) and promotion dialog', async (page) => {
  await open(page, { text: '[Event "x"]\n\n1. e4 *', cursor: { offset: 3 }, selection: null });
  await page.keyboard.press('Home');
  // fool's mate by clicks: 1. f3 e5 2. g4 Qh4#
  for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) { await clickSq(page, a); await clickSq(page, b); await assertBoardMatchesCurrent(page); }
  assert.match(await page.textContent('#status'), /Checkmate.*Black wins/);
  await page.click('#discard');
  // castling via clicks: 1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O
  await page.keyboard.press('End');
  for (const [a, b] of [['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'c4'], ['f8', 'c5'], ['e1', 'g1']]) { await clickSq(page, a); await clickSq(page, b); }
  await assertBoardMatchesCurrent(page);
  assert.match(await page.textContent('#fenText'), /^r1bqk1nr\/pppp1ppp\/2n5\/2b1p3\/2B1P3\/5N2\/PPPP1PPP\/RNBQ1RK1 b kq/);
  await page.click('#discard');
  // en passant + promotion in a custom FEN
  const fen = '[SetUp "1"]\n[FEN "4k3/1P6/8/3pP3/8/8/8/4K3 w - d6 0 1"]\n\n1. Kd2 *';
  await open(page, { text: fen, cursor: { offset: 5 }, selection: null });
  await page.keyboard.press('Home');
  await clickSq(page, 'e5'); await clickSq(page, 'd6');                  // en passant, not in PGN
  assert.equal(await page.locator('#board .piece').count(), 4);          // d5 pawn gone
  await assertBoardMatchesCurrent(page);
  await page.click('#discard');
  await clickSq(page, 'b7'); await clickSq(page, 'b8');
  assert.ok(await page.isVisible('#promo'));
  await page.click('#promo .row button >> nth=3');                       // knight
  await assertBoardMatchesCurrent(page);
  assert.match(await page.textContent('#fenText'), /^1N2k3/);
  await page.screenshot({ path: here + 'shot-3-explore.png' });
});

await t('performance: 400-ply game navigates quickly', async (page) => {
  const body = Array.from({ length: 100 }, (_, i) => `${i * 2 + 1}. Nf3 Nf6 ${i * 2 + 2}. Ng1 Ng8`).join(' ').replace(/^1\./, '1.');
  await open(page, { text: `[Event "long"]\n\n${body} *`, cursor: { offset: 3 }, selection: null });
  const ms = await page.evaluate(() => { const t = performance.now(); for (let i = 0; i < 100; i++) document.getElementById('bNext').click(); return performance.now() - t; });
  assert.ok(ms < 3000, 'took ' + ms);
});

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
