import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLichessUrl, pgnUrl, cleanLichessPgn, fetchLichess, analysisUrl } from '../src/editor/lichess.ts';
import { outlineOf } from '../src/editor/doc-chunks.ts';
import { checkGame } from '../src/lib/check-markdown.js';

test('parse urls', () => {
  assert.deepEqual(parseLichessUrl('https://lichess.org/AbCd1234'), { kind: 'game', id: 'AbCd1234' });
  assert.deepEqual(parseLichessUrl('lichess.org/AbCd1234wxyz/black#12'), { kind: 'game', id: 'AbCd1234' });
  assert.deepEqual(parseLichessUrl('https://lichess.org/study/Ab12Cd34'), { kind: 'study', id: 'Ab12Cd34' });
  assert.deepEqual(parseLichessUrl('https://lichess.org/study/Ab12Cd34/Ef56Gh78?x=1'), { kind: 'chapter', id: 'Ab12Cd34', chapter: 'Ef56Gh78' });
  assert.equal(parseLichessUrl('https://lichess.org/analysis'), null);
  assert.equal(parseLichessUrl('https://example.com/AbCd1234'), null);
  assert.equal(parseLichessUrl('merhaba'), null);
});
test('export urls', () => {
  assert.match(pgnUrl({ kind: 'game', id: 'AbCd1234' }), /game\/export\/AbCd1234\?clocks=false/);
  assert.match(pgnUrl({ kind: 'study', id: 'Ab12Cd34' }), /api\/study\/Ab12Cd34\.pgn/);
  assert.match(pgnUrl({ kind: 'chapter', id: 'Ab12Cd34', chapter: 'Ef56Gh78' }), /api\/study\/Ab12Cd34\/Ef56Gh78\.pgn/);
});
const RAW = `[Event "Rated Blitz game"]
[Site "https://lichess.org/AbCd1234"]
[Date "2024.01.02"]
[Round "?"]
[White "alice"]
[Black "bob"]
[Result "1-0"]
[UTCDate "2024.01.02"]
[UTCTime "10:00:00"]
[WhiteElo "1800"]
[BlackElo "?"]
[Variant "Standard"]
[TimeControl "180+0"]

1. e4 { [%clk 0:03:00] } e5 { [%eval 0.3] [%clk 0:02:59] } 2. Nf3 { İyi hamle. [%clk 0:02:50] } Nc6 {  } 3. Bb5 1-0
`;
test('clean: strips clocks/evals/empty comments and clutter headers; result is checker-clean', () => {
  const c = cleanLichessPgn(RAW);
  assert.ok(!/%clk|%eval|UTCDate|Variant|TimeControl|Round "\?"|BlackElo/.test(c), c);
  assert.ok(c.includes('{ İyi hamle. }'));
  assert.ok(!/\{\s*\}/.test(c));
  const [hdr, mv] = c.split('\n\n');
  assert.deepEqual(checkGame(hdr, mv).errors, []);
});
test('fetch: mock responses and errors', async () => {
  const ok = async (u) => { assert.match(u, /game\/export\/AbCd1234/); return new Response(RAW, { status: 200 }); };
  assert.match(await fetchLichess('https://lichess.org/AbCd1234', ok), /^\[Event/);
  await assert.rejects(fetchLichess('https://lichess.org/AbCd1234', async () => new Response('', { status: 404 })), /Bulunamadı/);
  await assert.rejects(fetchLichess('https://lichess.org/AbCd1234', async () => new Response('', { status: 429 })), /sınır/);
  await assert.rejects(fetchLichess('https://lichess.org/AbCd1234', async () => { throw new TypeError('x'); }), /ulaşılamadı/);
  await assert.rejects(fetchLichess('foo'), /benzemiyor/);
});
test('analysisUrl', () => {
  assert.equal(analysisUrl('8/8/8/8/8/8/8/K6k w - - 0 1'), 'https://lichess.org/analysis/8/8/8/8/8/8/8/K6k_w_-_-_0_1');
});
test('outline', () => {
  const o = outlineOf('# Başlık\n\nmetin\n\n### Alt **bölüm**\n\n[Event "x"]\n[Round "3"]\n[White "A"]\n[Black "B"]\n\n1. e4 *\n\n#### Son');
  assert.deepEqual(o.map((x) => [x.kind, x.level, x.title]), [['heading', 1, 'Başlık'], ['heading', 3, 'Alt bölüm'], ['game', 0, '3. tur · A – B'], ['heading', 4, 'Son']]);
});
