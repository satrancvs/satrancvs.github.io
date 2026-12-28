import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyCard, ghostOf, isScratch, newScratch, scratchMaterial, scratchName, scratchSlides, untouched } from '../src/studio/scratch.ts';
import { FORMAT, FORMATS } from '../src/studio/slides.ts';

test('blank cards start empty in every format', () => {
  assert.ok(isScratch(newScratch()) && !isScratch('atfil') && !isScratch('bos-<x>'));
  for (const f of FORMATS) { const s = scratchSlides(f); assert.ok(s.length >= 1 && s.length <= FORMAT[f].max); assert.ok(s.every(untouched)); }
  assert.ok(!untouched({ ...emptyCard('metin'), title: 'x' })); assert.ok(!untouched(ghostOf(emptyCard('kapak'))));
});
test('games are read from pasted PGN, with or without headers', () => {
  const at = (pgn) => scratchMaterial('bos-1', pgn).boards;
  assert.equal(at('').length, 0); assert.equal(at('merhaba').length, 0);
  assert.equal(at('1. e4 e5 2. Nf3! Nc6')[0].positions.length, 5); assert.equal(at('1. e4 e5')[0].name, 'Oyun');
  const two = at('[Event "Hızlı"]\r\n[Site "x"]\r\n[White "Kaya, Ali"]\r\n[Black "B"]\r\n\r\n1. d4 { [%clk 0:03:00] } d5\r\n2. c4 *\r\n\r\n[Event "İki"]\r\n[White "C"]\r\n[Black "D"]\r\n\r\n1. c4 *');
  assert.deepEqual(two.map((b) => [b.name, b.positions.length]), [['Ali Kaya – B · Hızlı', 4], ['C – D · İki', 2]]);
  assert.equal(at('[White "A"]\n[Black "B"]\n\n1. e4 *')[0].name, 'A – B');
});
test('only work that was started has a name in the list', () => {
  assert.equal(scratchName({ sets: { post: scratchSlides('post') }, texts: { instagram: '' } }), '');
  assert.equal(scratchName({ sets: { post: [{ ...emptyCard('kapak'), title: 'Yeni\n*turnuva*' }] } }), 'Yeni turnuva'); assert.equal(scratchName({ sets: {}, texts: { x: 'selam' } }), 'Adsız çalışma');
});
