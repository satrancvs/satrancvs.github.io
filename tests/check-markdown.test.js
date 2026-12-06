import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMarkdown } from '../src/lib/check-markdown.js';

const game = (moves) => `[Event "T"]\n[White "A"]\n[Black "B"]\n\n${moves}`;

test('geçerli oyun hata vermez', () => {
  assert.equal(checkMarkdown(game('1. e4 e5 2. Nf3 { iyi } 2... Nc6 ( 2... Nf6 $1 ) 3. Bb5 *')).errors.length, 0);
});
test('yasadışı hamle yakalanır', () => {
  assert.ok(checkMarkdown(game('1. e4 e4 *')).errors.some((e) => /illegal move/.test(e)));
});
test('dengesiz parantez yakalanır', () => {
  assert.ok(checkMarkdown(game('1. e4 e5 ( 1... c5 *')).errors.length > 0);
});
test('yorumdaki gerçek varyant olmayan hamle satırı yakalanır', () => {
  assert.ok(checkMarkdown(game('1. e4 e5 { 1... c5 2. Nf3 d6 iyi olurdu } 2. Nf3 *')).errors.some((e) => /not a variation/.test(e)));
});
test('hamle metni olmayan başlık hata verir', () => {
  assert.ok(checkMarkdown('[Event "T"]\n[White "A"]\n[Black "B"]').errors.some((e) => /without movetext/.test(e)));
});
