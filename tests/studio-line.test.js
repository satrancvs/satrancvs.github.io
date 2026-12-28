import test from 'node:test';
import assert from 'node:assert/strict';
import { scratchMaterial, START } from '../src/studio/scratch.ts';
import { ask, gameOf, isAsk, isFromGame, lineText, parseLine, slice, step } from '../src/studio/line.ts';

const start = { fen: START };
test('move text is read and written back', () => {
  const r = parseLine(start, '1. e4 e5 2.Nf3! {yorum} (2. f4 exf4 (2... d5)) 2... ♘c6 $1 3 Bb5 a6?! 1-0');
  assert.equal(r.error, ''); assert.equal(lineText(r.line), '1. e4 e5 2. Nf3! Nc6 3. Bb5 a6?!'); assert.equal(lineText(parseLine(start, lineText(r.line)).line), lineText(r.line));
  const b = parseLine(r.line[1], '1... c5 2. Nf3').line; assert.equal(lineText(b), '1... c5 2. Nf3');
  const c = parseLine({ fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1' }, '0-0 0-0-0+'); assert.equal(c.error, ''); assert.equal(lineText(c.line), '1. O-O O-O-O');
});
test('reading stops at the first move that cannot be played', () => {
  const r = parseLine(start, '1. e4 e5 2. Ke3 Nc6'); assert.equal(r.line.length, 3); assert.match(r.error, /“Ke3” oynanamıyor \(2\. hamle, Beyaz\)/); assert.match(parseLine(start, '1. e4 Kd4').error, /1\. hamle, Siyah/);
  assert.equal(parseLine(start, '').line.length, 1); assert.equal(step(start, { from: 'e2', to: 'e5' }), null); assert.equal(step({ fen: '7k/P7/8/8/8/8/8/K7 w - - 0 9' }, { from: 'a7', to: 'a8', promotion: 'n' }).san, '9. a8=N');
});
test('a range of the game', () => {
  const [a, b] = scratchMaterial('bos-1', '[Event "1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 *\n\n[Event "2"]\n\n1. e4 e5 2. f4 exf4 *').boards;
  const l = slice(a, 2, 4); assert.equal(lineText(l), '1... e5 2. Nf3 Nc6'); assert.ok(isFromGame(a, 1, l)); assert.equal(slice(a, 5, 2).length, 2); assert.equal(slice(a, 4, 99).length, 3);
  assert.ok(!isFromGame(b, 1, l)); const x = slice(b, 1, 4); assert.equal(gameOf([a, b], x[0].fen, x), 1); assert.equal(gameOf([a, b], x[0].fen, l, 0), 0); assert.equal(gameOf([a, b], 'yok', x), -1);
});
test('the automatic question follows the side to move; a written title stays', () => { assert.ok(isAsk(ask(START)) && isAsk('') && !isAsk('Kazanan hamle hangisi?')); assert.match(ask(START), /^Beyaz/); });
