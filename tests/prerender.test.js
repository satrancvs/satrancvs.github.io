import test from 'node:test';
import assert from 'node:assert/strict';
import { proseBlocks, blocksHtml, periodStart, articleLd } from '../src/lib/prerender.js';

test('proseBlocks keeps prose and headings, drops games/diagrams/photos', () => {
  const md = '![x](images/a.jpg "c")\n\nİlk paragraf **kalın** ve [bağlantı](/a/).\n\n### Başlık\n\n[Event "X"]\n[White "A"]\n\n1. e4 e5 { yorum\n\nikinci } 2. Nf3\n\n[FEN "8/8/8/8/8/8/8/8 w - - 0 1"]\n\n> Alıntı metni\n> — Kaynak';
  const b = proseBlocks(md);
  assert.deepEqual(b.map((x) => Object.keys(x)[0]), ['p', 'h', 'q']);
  assert.equal(b[0].p, 'İlk paragraf kalın ve bağlantı.');
  assert.ok(!blocksHtml(b).includes('e4'));
});

test('periodStart derives only the issue month', () => {
  assert.equal(periodStart('Ekim–Kasım–Aralık 2026'), '2026-10');
  assert.equal(periodStart('Ocak–Şubat–Mart 2027'), '2027-01');
  assert.equal(periodStart('bilinmiyor'), undefined);
});

test('articleLd has Article and BreadcrumbList', () => {
  const ld = articleLd({ site: 'https://s', url: 'https://s/a/', title: 'T', author: 'A', image: 'https://s/i.jpg', date: 'Ekim–Kasım–Aralık 2026' });
  assert.deepEqual(ld['@graph'].map((x) => x['@type']), ['Article', 'BreadcrumbList']);
});
