// Sitedeki yayınlanmamış yazılar sol panelde listelenir; tıklayınca yerel kopya olarak açılır (üst bilgisiyle), ikinci tıklama aynı kopyayı açar.
import assert from 'node:assert/strict';
import { chromium } from './_auth.mjs';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
await page.goto(process.env.EDITOR_URL || 'http://localhost:4173/editor/'); await page.waitForSelector('.cm-content');
await page.click('.ed-rail:not(.right)'); await page.waitForSelector('.ed-drafts');
const names = await page.$$eval('.ed-drafts .ed-draft span', (s) => s.map((x) => x.textContent));
assert.ok(names.some((n) => /Philidor/.test(n)) && names.some((n) => /Müntehâ/.test(n)) && names.length >= 8, names.join(' | '));
console.log(`ok   ${names.length} unpublished articles listed (taslak + book chapters)`);
await page.click('.ed-drafts .ed-draft:has-text("Philidor")');
await page.waitForFunction(() => document.querySelector('.ed-doc-title')?.value.includes('Philidor'));
const len = (await page.$eval('.cm-content', (e) => e.textContent)).length;
assert.ok(len > 500, 'content loaded: ' + len); console.log(`ok   click opens a local copy with title and body (visible part: ${len} chars)`);
await page.click('.ed-rail:not(.right)');
await page.waitForSelector('.ed-row:has-text("Site taslakları")');
assert.equal(await page.$$eval('.ed-row:has-text("buyuk-philidor")', (r) => r.length), 1);
await page.click('.ed-drafts .ed-draft:has-text("Philidor")');
await page.click('.ed-rail:not(.right)'); await page.waitForSelector('.ed-tree');
assert.equal(await page.$$eval('.ed-row:has-text("buyuk-philidor")', (r) => r.length), 1); console.log('ok   opening again reuses the same copy (no duplicate)');
// Yayındaki yazılar en altta; kopya kendi klasöründe, src/content'teki dosya adıyla
const pub = await page.$$eval('.ed-published .ed-draft span', (s) => s.map((x) => x.textContent));
const all = JSON.parse((await import('node:fs')).readFileSync(new URL('../../src/data/articles.json', import.meta.url), 'utf8'));
assert.equal(pub.length, all.filter((a) => !a.unlisted && !a.draft).length);
if (process.env.SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOT }); }
for (let i = 0; i < pub.length; i++) {
  if (!(await page.$('.ed-published'))) await page.click('.ed-rail:not(.right)');
  await page.click(`.ed-published .ed-draft >> nth=${i}`);
  await page.waitForFunction((t) => document.querySelector('.ed-doc-title')?.value === t && document.querySelector('.cm-content').textContent.length > 300, pub[i]);
  const src = all.find((a) => a.title === pub[i]);
  assert.equal(await page.$eval('.ed-doc-dek', (e) => e.value), src.dek ?? src.excerpt ?? '', 'dek: ' + pub[i]);
}
await page.click('.ed-rail:not(.right)'); await page.waitForSelector('.ed-row:has-text("karlsruhe-ve-yol-ayrimlari.md")');
assert.equal(await page.$$eval('.ed-published em', (e) => e.length), pub.length);
console.log(`ok   ${pub.length} published articles listed at the bottom, each opens as a local copy`);
// Dek'siz eski kopya (ör. dek'i `excerpt`'te olan yazı) yeniden açılınca tamamlanır; elle silinmiş dek ('') boş kalır
const setDek = async (v) => {
  await page.goto(new URL('/favicon.svg', page.url()).href); // editör kapalıyken yazılır, otomatik kayıt üstüne binmez
  await page.evaluate((v) => new Promise((ok, no) => { const r = indexedDB.open('keyval-store'); r.onerror = no; r.onsuccess = () => {
    const st = r.result.transaction('keyval', 'readwrite').objectStore('keyval'); const g = st.get('sv-editor-tree-v1');
    g.onsuccess = () => { const t = g.result; t.nodes.find((n) => n.draftId === 'kapak').meta.dek = v; t.openId = t.nodes.find((n) => n.draftId === 'zebra').id; st.put(t, 'sv-editor-tree-v1').onsuccess = () => { r.result.close(); ok(); }; }; }; }), v);
  await page.goto(process.env.EDITOR_URL || 'http://localhost:4173/editor/'); await page.waitForSelector('.cm-content');
  if (!(await page.$('.ed-published'))) await page.click('.ed-rail:not(.right)');
  await page.click('.ed-published .ed-draft:has-text("Mar del Plata")');
  await page.waitForFunction(() => document.querySelector('.ed-doc-title')?.value.startsWith('Mar del Plata')); await page.waitForTimeout(300);
  return page.$eval('.ed-doc-dek', (e) => e.value);
};
await page.waitForTimeout(1200);
assert.match(await setDek(undefined), /^İlk turda Larsen/); assert.equal(await setDek(''), '');
console.log('ok   an old copy without a dek is completed, a cleared dek stays empty');
assert.deepEqual(errors, []); await browser.close(); console.log('\n5 passed');
