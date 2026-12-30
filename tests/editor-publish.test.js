import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildDraft, buildPlan, diffText, missingImages } from '../src/editor/publish-core.ts';

const json = fs.readFileSync(new URL('../src/data/articles.json', import.meta.url), 'utf8');
const list = JSON.parse(json);
const metaOf = (id) => { const a = list.find((x) => x.id === id); return { title: a.title, dek: a.dek ?? a.excerpt, author: a.author, translator: a.translator, cat: a.cat, date: a.date, slug: a.slug }; };
const plan = (id, o = {}) => buildPlan({ id, content: 'A\n\nB\n', siteBody: 'A\n\nB\n', siteJson: json, ...o, meta: { ...metaOf(id), ...o.meta } });
const after = (p, id) => JSON.parse(p.json).find((x) => x.id === id);

test('articles.json is written in its own format, so a publish changes only the edited lines', () => assert.equal(JSON.stringify(list, null, 2) + '\n', json));
test('an untouched copy of any published article has nothing to publish', () => {
  for (const a of list.filter((x) => !x.unlisted && !x.draft)) { const p = plan(a.id); assert.deepEqual([p.body, p.fields, p.json, p.errors], [null, [], null, []], a.id); }
});
test('dek goes back to the field it came from (excerpt / dek)', () => {
  const k = after(plan('kapak', { meta: { dek: 'Yeni' } }), 'kapak'); assert.equal(k.excerpt, 'Yeni'); assert.equal(k.dek, undefined);
  assert.equal(after(plan('zebra', { meta: { dek: 'Yeni' } }), 'zebra').dek, 'Yeni');
  assert.equal(after(plan('zebra', { meta: { dek: '' } }), 'zebra').dek, undefined);
});
test('a changed title drops titleLines; cats keeps its first item in step with cat; other entries stay', () => {
  const t = plan('karlsruhe', { meta: { title: 'Yeni başlık' } }); assert.equal(after(t, 'karlsruhe').titleLines, undefined); assert.equal(t.notes.length, 2);
  const c = after(plan('palavan', { meta: { cat: 'Özel dosya' } }), 'palavan'); assert.equal(c.cat, 'Özel dosya'); assert.equal(c.cats[0], 'Özel dosya');
  assert.deepEqual(JSON.parse(t.json).filter((x) => x.id !== 'karlsruhe'), list.filter((x) => x.id !== 'karlsruhe'));
});
test('required fields and body cannot be emptied; unpublished articles are refused; address stays', () => {
  assert.match(plan('kapak', { meta: { title: ' ' } }).errors[0], /Başlık/); assert.match(plan('kapak', { content: ' ' }).errors[0], /boş/);
  assert.match(plan('philidor').errors[0], /yayında değil/);
  const s = plan('kapak', { meta: { slug: 'x' } }); assert.equal(s.json, null); assert.match(s.notes[0], /Adres/);
});
test('a site change made after the copy was opened: kept when untouched here, a conflict when both changed', () => {
  const base = { content: 'A\n\nB\n', meta: metaOf('kapak') };
  assert.equal(plan('kapak', { base, siteBody: 'A\n\nB2\n' }).body, null);
  const c = plan('kapak', { base, siteBody: 'A\n\nB2\n', content: 'A1\n\nB\n' }); assert.equal(c.body, 'A1\n\nB\n'); assert.deepEqual(c.conflict, ['Metin']);
  assert.deepEqual(plan('kapak', { base, content: 'A1\n\nB\n' }).conflict, []);
  const b2 = { ...base, meta: { ...base.meta, author: 'Eski ad' } };
  assert.deepEqual(plan('kapak', { base: b2, meta: { author: 'Eski ad' } }).fields, []);
  assert.deepEqual(plan('kapak', { base: b2, meta: { author: 'Başka' } }).conflict, ['Yazar']);
});
test('saving a draft: existing drafts are updated and stay unlisted; published articles are refused', () => {
  for (const a of list.filter((x) => x.unlisted)) { const p = plan(a.id, { draft: true }); assert.deepEqual([p.body, p.fields, p.json, p.errors], [null, [], null, []], a.id); }
  const p = plan('philidor', { draft: true, content: 'Yeni\n', meta: { dek: 'Yeni dek' } }); assert.equal(p.body, 'Yeni\n'); const e = after(p, 'philidor'); assert.equal(e.dek, 'Yeni dek'); assert.equal(e.unlisted, true); assert.match(e.slug, /^taslak\//);
  assert.match(plan('kapak', { draft: true }).errors[0], /artık yayında/); assert.match(buildPlan({ id: 'yok', content: 'A', siteBody: 'A', siteJson: json, draft: true }).errors[0], /bulunamadı/);
});
test('a new article becomes a new unlisted entry; missing fields and taken addresses are reported', () => {
  const meta = { title: 'Yeni yazı', author: 'Ali Kaya', cat: 'Satranç tarihi', date: 'Ocak - Şubat - Mart 2027', dek: '' }; const mk = (o = {}) => buildDraft({ id: 'yeni-yazi', content: 'A\r\nB\n', siteBody: '', siteJson: json, ...o, meta: { ...meta, ...o.meta } });
  const p = mk(); assert.deepEqual(p.errors, []); assert.equal(p.body, 'A\nB\n'); const now = JSON.parse(p.json); assert.deepEqual(now.pop(), { id: 'yeni-yazi', slug: 'taslak/yeni-yazi', unlisted: true, title: 'Yeni yazı', author: 'Ali Kaya', cat: 'Satranç tarihi', date: 'Ocak–Şubat–Mart 2027' }); assert.deepEqual(now, list);
  assert.match(mk({ meta: { author: '', cat: undefined } }).errors[0], /Yazar, Köşe/); assert.match(mk({ meta: { date: '2027' } }).errors[0], /biçiminde/); assert.match(mk({ content: ' ' }).errors[0], /boş/);
  for (const id of ['kapak', 'buyuk-philidor', 'closing-gambit-belgeseli']) assert.match(mk({ id }).errors[0], /zaten var/, id); assert.match(mk({ siteBody: 'x' }).errors[0], /zaten var/);
});
test('diff lists only changed lines, word by word', () => {
  assert.deepEqual(diffText('bir\niki üç\ndört', 'bir\niki beş\ndört\nyeni'), [[{ t: 'same', text: 'iki ' }, { t: 'del', text: 'üç' }, { t: 'add', text: 'beş' }], [{ t: 'add', text: 'yeni' }]]);
  assert.deepEqual(diffText('a\nb', 'a\nb'), []); assert.equal(diffText('a\nb', 'a\n\nb').length, 1);
  assert.deepEqual(diffText('İlk turda yenilen oyuncu nasıl kazandı?', 'Yeni bir cümle nasıl')[0].map((s) => s.t), ['del', 'add']);
});
// Dosya adı id'si olan taslaklar hariç: editör eksik fotoğraflı taslağı kaydetmeye izin verir.
test('every photo used on the site is known; an unknown one is reported', () => {
  const known = Object.keys(JSON.parse(fs.readFileSync(new URL('../src/data/image-meta.json', import.meta.url), 'utf8')));
  const dir = new URL('../src/content/', import.meta.url);
  for (const f of fs.readdirSync(dir, { recursive: true }).filter((x) => String(x).endsWith('.md') && !list.some((a) => a.unlisted && `${a.id}.md` === String(x)))) assert.deepEqual(missingImages(fs.readFileSync(new URL(String(f), dir), 'utf8'), known), [], String(f));
  assert.deepEqual(missingImages('![x](images/yok.jpg "a")', known), ['yok.jpg']);
});
