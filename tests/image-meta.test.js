import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const meta = read('image-meta.json'), lite = read('image-meta-lite.json'), lqip = read('image-lqip.json');
const thumbs = new Set(read('articles.json').filter((a) => a.thumb).map((a) => a.thumb));

// image-meta.json ana kayıttır; uygulama ikisini kullanır: lite (paket) + lqip (tembel). `python3 scripts/image-meta-split.py` ile yenilenir.
test('image-meta-lite and image-lqip match image-meta', () => {
  assert.deepEqual(Object.keys(lite), Object.keys(meta));
  for (const [k, m] of Object.entries(meta)) {
    const { lqip: q, ...rest } = m;
    const { lqip: lq, ...liteRest } = lite[k];
    assert.deepEqual(liteRest, rest, k);
    assert.equal(lqip[k], q, k);
    assert.equal(lq, thumbs.has(k) ? q : undefined, `${k}: lite lqip only for home-card thumbs`);
  }
});
