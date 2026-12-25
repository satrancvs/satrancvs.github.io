// checkGame: hata konumları ve tek tıkla düzeltmeler (editörün "Sorunlar" sekmesi ve dalgalı çizgiler).
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGame, numberedLine } from '../src/lib/check-markdown.js';

const HDR = '[Event "x"]\n[White "A"]\n[Black "B"]\n[Result "*"]';
const apply = (text, fix) => text.slice(0, fix.from) + fix.insert + text.slice(fix.to);
const errorsOf = (moves, hdr = HDR) => checkGame(hdr, moves).errors;

test('diag: illegal move is underlined exactly on the move token', () => {
  const moves = '1. e4 e5 2. Nf3 Nc6 3. Bxf7 *';
  const d = checkGame(HDR, moves).diags.find((x) => x.sev === 'error');
  assert.equal(moves.slice(d.from, d.to), 'Bxf7');
  assert.equal(d.where, 'moves');
  assert.equal(d.fix, undefined);                        // gerçekten yasadışı: otomatik düzeltme yok
});

test('fix: redundant disambiguation Nfd4 -> Nd4 (keeps the mark)', () => {
  const moves = '1. Nf3 d5 2. Nfd4! e5 *';
  assert.equal(errorsOf(moves).length, 1);
  const d = checkGame(HDR, moves).diags.find((x) => x.fix);
  assert.equal(moves.slice(d.from, d.to), 'Nfd4!');
  const fixed = apply(moves, d.fix);
  assert.equal(fixed, '1. Nf3 d5 2. Nd4! e5 *');
  assert.deepEqual(errorsOf(fixed), []);
});

test('fix: [Round "?"] line is removed', () => {
  const hdr = '[Event "x"]\n[Round "?"]\n[White "A"]\n[Black "B"]';
  const r = checkGame(hdr, '1. e4 e5 *');
  const d = r.diags.find((x) => x.where === 'header' && x.fix);
  assert.equal(hdr.slice(d.from, d.to), '[Round "?"]');
  const fixed = apply(hdr, d.fix);
  assert.equal(fixed, '[Event "x"]\n[White "A"]\n[Black "B"]');
  assert.deepEqual(checkGame(fixed, '1. e4 e5 *').errors, []);
});

test('fix: prose move line that is an alternative becomes a real variation', () => {
  const moves = '1. e4 e5 2. Nf3 { Alternatif: 2. Bc4 Nc6 3. Nf3 } Nc6 *';
  const r = checkGame(HDR, moves);
  assert.equal(r.errors.length, 1);
  const d = r.diags.find((x) => x.fix);
  assert.match(moves.slice(d.from, d.to), /^2\. Bc4/);   // hat, satırın başladığı yeri işaretler
  assert.equal(d.fix.insert, ' ( 2. Bc4 Nc6 3. Nf3 )');
  const fixed = apply(moves, d.fix);
  assert.equal(fixed, '1. e4 e5 2. Nf3 { Alternatif: 2. Bc4 Nc6 3. Nf3 } ( 2. Bc4 Nc6 3. Nf3 ) Nc6 *');
  assert.deepEqual(errorsOf(fixed), []);                  // artık hata yok (yorum metni de yerinde)
});

test('fix: black alternative is numbered with an ellipsis', () => {
  const moves = '1. e4 e5 { Veya 1... c5 2. Nf3 d6 } 2. Nf3 *';
  const d = checkGame(HDR, moves).diags.find((x) => x.fix);
  assert.equal(d.fix.insert, ' ( 1... c5 2. Nf3 d6 )');
  assert.deepEqual(errorsOf(apply(moves, d.fix)), []);
});

test('diag: continuation lines (not alternatives) get a message but no automatic fix', () => {
  const moves = '1. e4 e5 { Sonra 2. Nf3 Nc6 3. Bb5 olur. } *';
  const d = checkGame(HDR, moves).diags.find((x) => /playable here/.test(x.message));
  assert.ok(d);
  assert.equal(d.fix, undefined);
});

test('diag: unbalanced and unclosed parentheses point at the bracket', () => {
  const m1 = '1. e4 e5 ) 2. Nf3 *';
  const a = checkGame(HDR, m1).diags.find((x) => /unbalanced "\)"/.test(x.message));
  assert.equal(m1.slice(a.from, a.to), ')');
  const m2 = '1. e4 e5 ( 1... c5 2. Nf3 *';
  const b = checkGame(HDR, m2).diags.find((x) => /unclosed/.test(x.message));
  assert.equal(m2.slice(b.from, b.to), '(');
});

test('diag: variation without mark is flagged on its last move', () => {
  const moves = '1. e4 e5 ( 1... c5 ) 2. Nf3 *';
  const d = checkGame(HDR, moves).diags.find((x) => x.sev === 'warning');
  assert.equal(moves.slice(d.from, d.to), 'c5');
});

test('numberedLine', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  assert.equal(numberedLine(start, ['e4', 'e5', 'Nf3']), '1. e4 e5 2. Nf3');
  assert.equal(numberedLine('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', ['c5', 'Nf3']), '1... c5 2. Nf3');
});
