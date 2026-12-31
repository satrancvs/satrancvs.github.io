import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extract } from '../src/studio/extract.ts';
import { issuesOf, issueMaterial, issueSlides, issueCaption } from '../src/studio/issues.ts';

// Sayıların içeriği burada sabittir: editörden kaydedilen yeni bir taslak ya da dönem değişikliği testi (ve Deploy'u) bozmasın.
const PUB = 'kapak karlsruhe zebra palavan mugla atfil aronian giris ilk-adim'.split(' '), DRAFTS = 'dunya-sampiyonasi gomori muntehe dergiler philidor alekhine-capablanca psikoloji closing-gambit'.split(' ');
const ARTICLES = JSON.parse(fs.readFileSync(new URL('../src/data/articles.json', import.meta.url))).filter((a) => PUB.includes(a.id) || DRAFTS.includes(a.id) || a.slug.startsWith('satranca-ilk-adim/')).map(({ issue, ...a }) => (PUB.includes(a.id) ? { ...a, date: 'Ekim–Kasım–Aralık 2026', unlisted: undefined } : DRAFTS.includes(a.id) ? { ...a, date: 'Ocak–Şubat–Mart 2027', unlisted: true } : a));
const names = Object.fromEntries([...fs.readFileSync(new URL('../src/editor/site-drafts.ts', import.meta.url), 'utf8').matchAll(/'?([\w-]+)'?: '([\w/-]+)'/g)].map((m) => [m[1], m[2]]));
const body = (a) => { const f = new URL(`../src/content/${names[a.id] ?? a.id}.md`, import.meta.url); return fs.readFileSync(f, 'utf8'); };
const issues = issuesOf(ARTICLES); const mats = issues.map((e) => issueMaterial(e.whole.items.map((a) => ({ a, m: extract(a, body(a)) }))));

test('issue 1 = everything published, issue 2 = every draft; book chapters belong to none', () => {
  assert.deepEqual(issues.map((e) => [e.id, e.whole.no, e.whole.period, e.whole.upcoming]), [['sayi-1', 1, 'Ekim–Kasım–Aralık 2026', false], ['sayi-2', 2, 'Ocak–Şubat–Mart 2027', true]]);
  assert.deepEqual(issues[0].whole.items.map((a) => a.id), PUB); assert.deepEqual(issues[1].whole.items.map((a) => a.id), DRAFTS);
});
test('a new period becomes the next issue, in time order', () => {
  assert.deepEqual(issuesOf([{ id: 'x', slug: 'x', title: 'X', author: 'Y', date: 'Nisan–Mayıs–Haziran 2027' }, ...ARTICLES]).map((e) => e.whole.period), ['Ekim–Kasım–Aralık 2026', 'Ocak–Şubat–Mart 2027', 'Nisan–Mayıs–Haziran 2027']);
});
test('post and reel show every article once, the list names all of them, captions fit Instagram', () => {
  issues.forEach((e, i) => {
    const m = mats[i]; const n = e.whole.items.length;
    for (const f of ['post', 'reel', 'story']) {
      const s = issueSlides(e, m, f); assert.equal(s.filter((x) => x.name === 'Yazı').length, f === 'story' ? 3 : n); assert.ok(s.length <= 20);
      assert.equal(s.find((x) => x.kind === 'liste').body.split('\n').length, n); const pics = s.filter((x) => x.photo).map((x) => x.photo); assert.equal(new Set(pics).size, pics.length, 'no photo twice');
      const c = issueCaption(e, s, m); assert.ok(c.length <= 2200, `${e.id} ${f}: ${c.length}`); for (const a of e.whole.items) assert.ok(c.includes(a.author));
    }
    assert.equal(/yakında/i.test(issueCaption(e, issueSlides(e, m, 'post'), m)), e.whole.upcoming);
  });
});

test('a first article without photos: the cover photo is not repeated; an issue of one article works', () => {
  const ph = (src) => ({ src, alt: '', credit: '', caption: '', fy: 0.5 }), mk = (id, photos) => ({ a: { id, slug: id, title: id, author: 'B', unlisted: true }, m: { photos, quotes: [], lines: [], boards: [] } });
  for (const parts of [[mk('a', []), mk('b', [ph('images/1.jpg'), ph('images/2.jpg')])], [mk('a', [])]]) for (const f of ['post', 'story', 'reel', 'xpost']) {
    const e = { id: 'sayi-9', slug: '', title: '9. sayı', author: '', issue: 9, whole: { no: 9, period: 'Ocak 2030', items: parts.map((x) => x.a), upcoming: true } };
    const pics = issueSlides(e, issueMaterial(parts), f).filter((x) => x.photo).map((x) => x.photo); assert.equal(new Set(pics).size, pics.length);
  }
});

test('an issue can have its own cover photo, framed for every format', async () => {
  const { COVERS } = await import('../src/studio/issues.ts'); const own = COVERS[2]; const pic = (src) => ({ src, alt: '', credit: '© FIDE', caption: '', fy: 0.5 });
  const a = { id: 'a', slug: 'a', title: 'A', author: 'B', unlisted: true }; const m = { photos: [pic('images/ilk.jpg'), pic('images/iki.jpg'), pic(own.photo)], quotes: [], lines: [], boards: [] };
  const e = { id: 'sayi-2', slug: '', title: '2. sayı', author: '', issue: 2, whole: { no: 2, period: 'Ocak 2027', items: [a], upcoming: true } };
  for (const f of ['post', 'story', 'reel', 'xpost']) { const s = issueSlides(e, issueMaterial([{ a, m }]), f); assert.equal(s[0].photo, own.photo); assert.ok(s[0].zoom > 1 && s[0].off.credit); assert.equal(s.find((x) => x.name === 'Yazı').photo, 'images/ilk.jpg'); }
  assert.match(issueCaption(e, issueSlides(e, issueMaterial([{ a, m }]), 'post'), issueMaterial([{ a, m }])), /© FIDE/);
  const without = issueSlides(e, issueMaterial([{ a, m: { ...m, photos: m.photos.slice(0, 2) } }]), 'post'); assert.equal(without[0].photo, 'images/ilk.jpg'); assert.equal(without[0].zoom, 1);
});
