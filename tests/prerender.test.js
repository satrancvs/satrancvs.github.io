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

test('wrap is visible markup (no inline hiding) so the page reads without JavaScript', async () => {
  const { wrap } = await import('../src/lib/prerender.js');
  const h = wrap('<h1>X</h1>');
  assert.ok(h.includes('id="prerender"') && !h.includes('clip:rect') && !h.includes('style='));
});

test('rssFeed builds items with permalink guid and escaped content', async () => {
  const { rssFeed } = await import('../src/lib/prerender.js');
  const x = rssFeed({ site: 'https://s', title: 'T & Co', description: 'd', updated: new Date('2026-12-01T00:00:00Z'), items: [{ title: 'A<b>', url: 'https://s/a/', date: new Date('2026-10-01T00:00:00Z'), author: 'Y', html: '<p>]]></p>' }] });
  assert.ok(x.includes('<title>T &amp; Co</title>') && x.includes('<guid isPermaLink="true">https://s/a/</guid>') && x.includes('<title>A&lt;b&gt;</title>'));
  assert.ok(!x.includes('<![CDATA[<p>]]></p>'));
});
