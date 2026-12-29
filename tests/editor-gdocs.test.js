import test from 'node:test';
import assert from 'node:assert/strict';
import { exportUrl, inline, parseDocUrl, tagLines, toMarkdown } from '../src/editor/gdocs-core.ts';
import { checkMarkdown } from '../src/lib/check-markdown.js';

const ID = '1soCG0sMDqcucsMkfXsme4UwZD0AT9ms-O7_yHf8qlKQ';
const p = (t, o = {}) => ({ kind: 'p', runs: Array.isArray(t) ? t : [{ t }], ...o }); const h = (level, t) => ({ kind: 'h', level, runs: [{ t, b: true }] }); const li = (t, o = {}) => ({ kind: 'li', level: 0, runs: [{ t }], ...o });
const md = (...b) => toMarkdown(b).md;

test('document links', () => {
  for (const u of [`https://docs.google.com/document/d/${ID}/edit`, `docs.google.com/document/d/${ID}/edit?usp=sharing`, ` https://docs.google.com/document/u/1/d/${ID}/view `, `https://drive.google.com/open?id=${ID}`, `https://drive.google.com/file/d/${ID}/view`]) assert.equal(parseDocUrl(u)?.id, ID, u);
  assert.equal(exportUrl(parseDocUrl(`https://docs.google.com/document/d/${ID}/edit?tab=t.0#heading=h.x`)), `https://docs.google.com/document/d/${ID}/export?format=html&tab=t.0`);
  for (const u of ['merhaba', 'https://docs.google.com/spreadsheets/d/' + ID, 'https://docs.google.com/document/d/e/2PACX-1vQabcdefghijklmnopq/pub']) assert.equal(parseDocUrl(u), null, u);
});
test('title and dek go to the article fields, headings start at ###', () => {
  const r = toMarkdown([p('Yazının adı', { role: 'title' }), p('Dek cümlesi', { role: 'subtitle' }), p('Giriş.'), h(1, 'Bölüm'), h(3, 'Alt'), p('')], 'Dosya');
  assert.deepEqual([r.title, r.dek, r.md], ['Yazının adı', 'Dek cümlesi', 'Giriş.\n\n### Bölüm\n\n#### Alt\n']);
  assert.equal(toMarkdown([h(1, 'Tek başlık'), h(2, 'A'), p('x')]).title, 'Tek başlık'); const two = toMarkdown([h(1, 'Bir'), h(1, 'İki')], 'Dosya adı'); assert.equal(two.title, 'Dosya adı'); assert.equal(two.md, '### Bir\n\n### İki\n');
});
test('inline formatting', () => {
  assert.equal(inline([{ t: 'Bu ' }, { t: 'kalın ', b: true }, { t: 've', i: true }, { t: ' ' }, { t: 'iki', b: true, i: true }, { t: ' ' }, { t: 'vurgu', mark: true }]), 'Bu **kalın** *ve* ***iki*** ==vurgu==');
  assert.equal(inline([{ t: 'a', b: true }, { t: 'b', b: true }, { t: 'x', href: 'https://e.org/a_(b)' }, { t: '1', sup: true }]), '**ab**[x](https://e.org/a_%28b%29)<sup>1</sup>'); assert.equal(inline([{ t: 'bir\niki', i: true }]), '*bir*<br>*iki*');
});
test('lists, tables, quotes, rules', () => {
  assert.equal(md(li('a'), li('b', { level: 1 }), li('c'), p('ara'), li('x', { n: 1 }), li('y', { n: 2 })), '- a\n   - b\n- c\n\nara\n\n1. x\n2. y\n');
  assert.equal(md({ kind: 'table', rows: [[[{ t: 'A' }], [{ t: 'B|C', b: true }]], [[{ t: '1' }]]] }), '| A | **B\\|C** |\n| --- | --- |\n| 1 |  |\n');
  assert.equal(md(p('Söz', { quote: true }), p('— Kaynak', { quote: true }), p('> elle'), { kind: 'hr' }, p('son')), '> Söz\n>\n> — Kaynak\n>\n> elle\n\n***\n\nson\n'); assert.equal(md(p('1. turda kaybettim')), '1\\. turda kaybettim\n');
});
test('a table of contents is left out, links inside the document become text', () => {
  const r = toMarkdown([p([{ t: 'Giriş', href: '#h.1' }, { t: '\t' }, { t: '2', href: '#h.1' }]), p([{ t: 'Bkz. ' }, { t: 'giriş', href: '#h.1' }])]); assert.ok(r.toc); assert.equal(r.md, 'Bkz. giriş\n');
});
test('what Google Docs does to a game is undone', () => {
  assert.deepEqual(tagLines('[White “Ali "Can" Kaya”] [Black “B”]'), ['[White "Ali ’Can’ Kaya"]', '[Black "B"]']); assert.deepEqual(tagLines('[FEN “8/8/8/8/8/8/8/K1k5 w - - 0 1”] (crop: top-half)'), ['[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"] (crop: top-half)']); assert.equal(tagLines('[D] metin'), null);
  // Başlıklar ayrı paragraf, "1. " numaralı liste, … ve – kendiliğinden düzeltilmiş, yorum birkaç paragraf, kalın hamleler.
  const r = toMarkdown([p('Önce.'), p('[Event “Hızlı”]'), p('[White “A”]\n[Black “B”]'), p('[Result “1–0”]'),
    li('e4 e5', { n: 1 }), p([{ t: '2. Nf3 {', b: true }, { t: 'Güzel ' }, { t: 'hamle', i: true }, { t: ' – değil mi?' }]), p('İkinci paragraf…}'), p('(2. f4 exf4 {kabul})'), p('2… Nc6 3. Bc4 Bc5 4. 0-0 Nf6 1–0'), p('5. turda yine kazandım.')]);
  assert.equal(r.games, 1);
  assert.equal(r.md, 'Önce.\n\n[Event "Hızlı"]\n[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5\n2. Nf3 {Güzel *hamle* – değil mi?\n\nİkinci paragraf…}\n(2. f4 exf4 {kabul})\n2... Nc6 3. Bc4 Bc5 4. O-O Nf6 1-0\n\n5\\. turda yine kazandım.\n');
  const c = checkMarkdown(r.md, 'x'); assert.deepEqual(c.errors ?? c, []);
});
test('two games, diagrams, and an unclosed comment does not swallow the next game', () => {
  const r = toMarkdown([p('[Event “1”]'), p('1. e4 {açık kaldı'), p('metin'), p('[Event “2”]'), p('1. d4 d5'), p('[FEN “8/8/8/8/8/8/8/K1k5 w - - 0 1”]'), p('[FEN “8/8/8/8/8/8/8/K1k5 b - - 0 1”]'), p('Son.')]);
  assert.equal(r.games, 2); assert.equal(r.md, '[Event "1"]\n\n1. e4 {açık kaldı\n\nmetin\n\n[Event "2"]\n\n1. d4 d5\n\n[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"]\n[FEN "8/8/8/8/8/8/8/K1k5 b - - 0 1"]\n\nSon.\n');
});
