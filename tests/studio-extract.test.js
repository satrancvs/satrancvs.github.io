import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extract, TOP_PHOTO, mainline, plain, creditOf, accentTitle } from '../src/studio/extract.ts';
import { autoSlides, autoReel, autoStory, sceneSec, caption } from '../src/studio/slides.ts';

const ARTICLES = JSON.parse(fs.readFileSync(new URL('../src/data/articles.json', import.meta.url)));
const get = (id, file) => { const a = ARTICLES.find((x) => x.id === id); return [a, extract(a, fs.readFileSync(new URL(`../src/content/${file}.md`, import.meta.url), 'utf8'))]; };

test('mainline skips comments and variations, finds the puzzle marker and the first strong move', () => {
  assert.deepEqual(mainline('1. e4 { x (1. d4) } e5 ( 1... c5 2. Nf3 ( 2. c3 ) ) 2. Nf3! {[P7] soru} 2... Nc6 $3 1-0'), { sans: ['e4', 'e5', 'Nf3', 'Nc6'], puzzle: 3, strong: 2 });
  assert.equal(mainline('1. e4 $6 e5 $1').strong, 1);
});
test('plain text keeps highlights as *…* and strips links, html and emphasis', () => {
  assert.equal(plain('**A** [kitap](https://x.y/a_(b)) <span lang="en">Zed</span> ==çok== _iyi_', true), 'A kitap Zed *çok* iyi');
});
test('short credit = author + licence', () => {
  assert.equal(creditOf('<i>X</i> · Fotoğraf: <span lang="nl">Frans P.</span> · Lisans: [CC BY-SA 2.0](https://c.c) · Kaynak: [W](https://w)'), 'Fotoğraf: Frans P. · CC BY-SA 2.0');
});
test('title accent', () => {
  assert.equal(accentTitle({ title: 'At ve fil: Hangisi?' }), 'At ve fil:\n*Hangisi?*');
  assert.equal(accentTitle({ title: 'x', titleLines: ['Karlsruhe', 've yol ayrımları'] }), 'Karlsruhe\n*ve yol ayrımları*');
});
test('a real article gives a full carousel', () => {
  const [a, m] = get('atfil', 'at-ve-fil');
  assert.ok(m.photos.length >= 6 && m.quotes.length > 10 && m.boards.length > 5 && m.lines.length > 2);
  const s = autoSlides(a, m);
  assert.deepEqual(s.map((x) => x.kind), ['kapak', 'metin', 'alinti', 'konum', 'fotograf', 'kapanis']);
  assert.ok(caption(a, s, m).includes('Oğul Köseoğlu'));
});
test('the photo at the top of the Timman page (in code, not in the text) comes first, with the credit shown on the site', () => {
  const [a, m] = get('kapak', 'mar-del-plata-1982');
  assert.equal(m.photos[0].src, 'images/jan-timman-1973.jpg'); assert.equal(m.photos[0].credit, 'Fotoğraf: Rob Mieremet / Anefo · CC0 1.0 (Kamu Bağışı)');
  assert.equal(autoSlides(a, m)[0].photo, m.photos[0].src);
  const src = fs.readFileSync(new URL('../src/components/PhotoCredit.tsx', import.meta.url), 'utf8');
  assert.ok(src.includes(TOP_PHOTO.src) && src.includes(TOP_PHOTO.alt));
  assert.equal(plain(src.match(/<p className[^\n]*\n([\s\S]*?)<\/p>/)[1].replace(/\{' '\}/g, ' ')), TOP_PHOTO.caption);
  assert.equal(extract({ ...a, photo: false }, '').photos.length, 0);
});
test('puzzle marker decides the board position (Palavan – Euwe: Black to move, seen from Black)', () => {
  const [, m] = get('palavan', 'selim-palavan'); const b = m.boards.find((x) => x.puzzle);
  assert.equal(b.positions[b.start].fen.split(' ')[1], 'b'); assert.equal(b.flip, true);
});
test('story asks and answers; reel plays from the question', () => {
  const [a, m] = get('atfil', 'at-ve-fil');
  assert.deepEqual(autoStory(a, m).map((s) => s.label), ['YENİ YAZI · ÖZEL DOSYA', 'HAMLE SİZDE', 'CEVAP', 'YAZIDAN']);
  const r = autoReel(a, m); assert.deepEqual(r.map((s) => s.kind), ['kapak', 'metin', 'oyun', 'kapanis']);
  assert.equal(r[2].line[0].fen, r[2].fen); assert.equal(r[2].line.length, 9);
  assert.ok(r.reduce((n, s) => n + sceneSec(s), 0) < 60);
});
test('every article gives a story and a reel, with or without games and photos', () => {
  for (const a of ARTICLES) for (const f of [autoStory, autoReel]) assert.ok(f(a, extract(a, '')).length >= 1, a.id);
});
