import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { byline, extract } from '../src/studio/extract.ts';
import { caption, captionX, cornerText, FORMAT, FORMATS, linkOf, X_MAX, xLength } from '../src/studio/slides.ts';
import { captionFor, issueMaterial, issuesOf, slidesFor } from '../src/studio/issues.ts';

const ARTICLES = JSON.parse(fs.readFileSync(new URL('../src/data/articles.json', import.meta.url)));
const issues = issuesOf(ARTICLES).map((e) => [e, issueMaterial(e.whole.items.map((a) => ({ a, m: extract(a, '') })))]);
const all = [...ARTICLES.map((a) => [a, extract(a, '')]), ...issues];

test('X counts a link as 23, Turkish letters as 1, symbols as 2', () => {
  assert.equal(xLength('ğüşİöç “a” –'), 12); assert.equal(xLength('https://satrancvs.com/cok-uzun-bir-adres/'), 23); assert.equal(xLength('bkz. satrancvs.com’da'), 31); assert.equal(xLength('♘…'), 4);
});
test('every article and issue gives every format within its limit, and an X text that fits', () => {
  for (const [a, m] of all) {
    for (const f of FORMATS) { const s = slidesFor(a, m, f); assert.ok(s.length >= 1 && s.length <= FORMAT[f].max, `${a.id} ${f}: ${s.length}`); if (FORMAT[f].platform !== 'instagram') assert.ok(!s.some((x) => /BİYOGRAFİ/.test(x.button)), `${a.id} ${f}`); }
    const t = captionFor(a, [], m, 'x'); assert.ok(xLength(t) <= X_MAX, `${a.id}: ${xLength(t)}`); assert.ok(t.includes('https://satrancvs.com'));
    const fb = captionFor(a, slidesFor(a, m, 'fbpost'), m, 'facebook'); assert.ok(fb.includes('https://satrancvs.com') && !/biyografi/.test(fb), a.id);
  }
});
test('the address of a hidden draft is never shared', () => {
  const drafts = ARTICLES.filter((a) => a.draft || a.slug.startsWith('taslak/')); assert.ok(drafts.length);
  for (const a of drafts) { assert.equal(linkOf(a), ''); assert.ok(!/taslak/.test(captionX(a) + caption(a, [], extract(a, ''), 'facebook')), a.id); }
  const a = ARTICLES.find((x) => x.id === 'atfil'); assert.ok(captionX(a).endsWith(`https://satrancvs.com/${a.slug}/`));
});
test('foreign author names keep a plain I in capitals', () => {
  assert.equal(byline(ARTICLES.find((a) => a.id === 'mugla')), 'GM AHMAD AL-KHATIB');
});
test('only the Instagram carousel says swipe', () => {
  const s = { kind: 'kapak' }; assert.deepEqual(['post', 'fbpost', 'xpost', 'fbstory', 'xvideo'].map((f) => cornerText(s, 0, 4, f)), ['KAYDIR →', '1 / 4', '1 / 4', '@SATRANCVS', '@SATRANCVS']);
});
