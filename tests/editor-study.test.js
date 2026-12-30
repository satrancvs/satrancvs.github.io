import test from 'node:test';
import assert from 'node:assert/strict';
import { prose, studyToMarkdown } from '../src/editor/study-core.ts';
import { cleanLichessPgn, fetchStudy } from '../src/editor/lichess.ts';
import { checkMarkdown } from '../src/lib/check-markdown.js';

const chap = (name, extra, moves) => `[Event "Kaleler: ${name}"]\n[Date "2024.01.02"]\n[Result "*"]\n[Variant "Standard"]\n[ECO "?"]\n[StudyName "Kaleler"]\n[ChapterName "${name}"]\n[ChapterURL "https://lichess.org/study/Ab12Cd34/Ef56Gh78"]\n[UTCDate "2024.01.02"]\n${extra}[Orientation "white"]\n\n${moves}\n\n\n`;
const FEN = '4k3/R7/8/8/8/8/8/4K3 w - - 0 1'; const SETUP = `[FEN "${FEN}"]\n[SetUp "1"]\n`;
const PGN = chap('Giriş', '', '{ Hoş geldiniz.\n\n1. madde *yıldızlı*\n#2 https://lichess.org/study/a_b_c } *')
  + chap('Konum', SETUP, '{ Kaleye bakın. } { [%cal Ga7h7] } *')
  + chap('Hamleler', SETUP, '{ [%cal Ga7h7] } { Önce açıklama. } 1. Rh7 { [%clk 0:01:00] İyi.\n\nİkinci paragraf. [%csl Gh7] } 1... Kd8 $1 (1... Kf8 { [%eval 0.1] }) 2. Kd2 *')
  + chap('Oyun', '[White "Ali"]\n[Black "Can"]\n[WhiteElo "?"]\n[Round "?"]\n', '1. e4 e5 2. Nf3 1-0').replace('[Date "2024.01.02"]\n[Result "*"]\n[Variant "Standard"]\n[ECO "?"]\n[StudyName "Kaleler"]\n[ChapterName "Oyun"]', '[Date "1999.05.01"]\n[Result "1-0"]\n[Variant "Standard"]\n[ECO "C40"]\n[StudyName "Kaleler"]\n[ChapterName "Oyun"]');
const WANT = `### Giriş

Hoş geldiniz.

1\\. madde \\*yıldızlı\\*<br>\\#2 https://lichess.org/study/a_b_c

### Konum

Kaleye bakın.

[FEN "${FEN}"]
{ [%cal Ga7h7] }

### Hamleler

Önce açıklama.

[Event "Hamleler"]
[Result "*"]
[SetUp "1"]
[FEN "${FEN}"]

{ [%cal Ga7h7] } 1. Rh7 { İyi.

İkinci paragraf. [%csl Gh7] } 1... Kd8 $1 (1... Kf8 ) 2. Kd2 *

### Oyun

[Event "Kaleler"]
[Date "1999.05.01"]
[White "Ali"]
[Black "Can"]
[Result "1-0"]

1. e4 e5 2. Nf3 1-0
`;
test('a study becomes an article', () => {
  const { md, ...r } = studyToMarkdown(PGN); assert.equal(md, WANT); assert.deepEqual(r, { title: 'Kaleler', chapters: 4, games: 2, diagrams: 1, black: 0, variants: 0, lost: 0 }); assert.deepEqual(checkMarkdown(md).errors, []);
});
test('board view, single chapter, black side, start-position arrows, variants', () => {
  assert.equal(studyToMarkdown(PGN, { board: true }).md.match(/\[View "study"\]/g).length, 2);
  const one = studyToMarkdown(chap('Tek', '', '{ [%cal Ge2e4] } 1. e4 *').replace('"white"', '"black"').replace('Standard', 'Atomic'), { chapter: true }); assert.equal(one.title, 'Tek'); assert.ok(!one.md.includes('###')); assert.deepEqual([one.black, one.lost, one.variants], [1, 1, 1]);
});
test('prose', () => { assert.equal(prose('Liste:\n- a\n• b\nson <1600 ve <b>'), 'Liste:\n\n- a\n- b\n\nson <1600 ve \\<b>'); });
test('fetch: only studies, closed studies are explained; the PGN box keeps paragraphs', async () => {
  const ok = async (u) => { assert.match(u, /api\/study\/Ab12Cd34\.pgn/); return new Response(PGN); }; assert.equal((await fetchStudy('https://lichess.org/study/Ab12Cd34', {}, ok)).chapters, 4);
  await assert.rejects(fetchStudy('https://lichess.org/AbCd1234', {}, ok), /benzemiyor/); await assert.rejects(fetchStudy('https://lichess.org/study/Ab12Cd34', {}, async () => new Response('', { status: 403 })), /dışarı verilmiyor/);
  assert.match(cleanLichessPgn('[Event "x"]\n\n1. e4 { a\n\nb } *'), /\{ a\n\nb \}/);
});
