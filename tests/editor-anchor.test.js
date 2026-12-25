import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorAt, keyOf } from '../src/editor/doc-chunks.ts';

const doc = `Giriş paragrafı, “tırnaklı” bir cümle ve ==vurgu== içerir.

### Bir Başlık: Önemli

Sıradan **kalın** paragraf metni burada.

[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]

[Event "Maç"]
[White "Smyslov, Vasily"]
[Black "Derkach"]
[Result "*"]

1. e4 e5 { yorum } 2. Nf3 *

> Alıntı metni uzun bir alıntıdır.
>
> — Kaynak
`;
const at = (s, d = 2) => doc.indexOf(s) + d;

test('anchor: prose uses the first words, ignoring markdown and typography', () => {
  const a = anchorAt(doc, at('Giriş'));
  assert.equal(a.kind, 'text');
  assert.ok(keyOf('Giriş paragrafı, “tırnaklı” bir cümle').startsWith(a.key));
  assert.equal(anchorAt(doc, at('Sıradan')).kind, 'text');
});
test('anchor: heading', () => {
  assert.deepEqual(anchorAt(doc, at('### Bir')), { kind: 'heading', key: keyOf('Bir Başlık: Önemli') });
});
test('anchor: game header and its movetext both point at the game (White surname)', () => {
  assert.deepEqual(anchorAt(doc, at('[Event')), { kind: 'game', key: 'smyslov' });
  assert.deepEqual(anchorAt(doc, at('2. Nf3')), { kind: 'game', key: 'smyslov' });
  assert.deepEqual(anchorAt(doc, at('{ yorum')), { kind: 'game', key: 'smyslov' });
});
test('anchor: bare FEN has no text in the preview (no scroll)', () => {
  assert.equal(anchorAt(doc, at('[FEN')), null);
});
test('anchor: quote, blank gap and end of document', () => {
  assert.equal(anchorAt(doc, at('Alıntı')).kind, 'text');
  assert.equal(anchorAt(doc, doc.length).kind, 'text');
  assert.equal(anchorAt('', 0), null);
});
