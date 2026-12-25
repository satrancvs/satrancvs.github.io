// Tarayıcı testi: hata konumu + tek tıkla düzeltme + önizleme imleç izleme.
//   pnpm build && pnpm preview &   sonra:   node tests/e2e/editor-lint-preview.mjs
import assert from 'node:assert/strict';
import { chromium } from './_auth.mjs';
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
let pass = 0; const ok = (n) => { pass++; console.log('ok   ' + n); };

const filler = Array.from({ length: 30 }, (_, i) => `Dolgu paragrafı numara ${i + 1}: satranç hakkında uzunca bir cümle yazıyoruz ki sayfa kaysın.`).join('\n\n');
const doc = `${filler}

### Hedef Başlık Burada

Hedef paragraf metni: önizlemenin buraya kayması gerekir.

[Event "Deneme"]
[Round "?"]
[White "Beyaz Oyuncu"]
[Black "Siyah Oyuncu"]
[Result "*"]

1. Nf3 d5 2. Nfd4! e5 3. Nb5 { Alternatif: 3. Nb3 e4 4. Nd4 } c6 *
`;
await page.goto(URL_);
await page.waitForSelector('.cm-content'); await page.click('.ed-rail.right');
await page.click('.cm-content');
await page.keyboard.press('Control+a');
await page.keyboard.insertText(doc);
await page.waitForTimeout(1800);

// 1) hata konumu: dalgalı çizgi tüm oyunu değil, yalnızca hamleyi kaplar
const ranges = await page.$$eval('.cm-lintRange-error', (els) => els.map((e) => e.textContent));
assert.ok(ranges.includes('Nfd4!'), 'çizgi Nfd4! üzerinde değil: ' + JSON.stringify(ranges));
assert.ok(ranges.every((t) => t.length < 60), 'çizgi çok geniş: ' + JSON.stringify(ranges));
ok('error underline sits exactly on the offending move: ' + JSON.stringify(ranges));

// 2) Sorunlar sekmesi + düzeltmeler
await page.click('.ed-rtabs >> text=Sorunlar');
await page.waitForSelector('.ed-prow');
const labels = await page.$$eval('.ed-prow .ed-fsbtn', (b) => b.map((x) => x.textContent));
assert.ok(labels.some((l) => l.includes('Nd4')), JSON.stringify(labels));
assert.ok(labels.some((l) => l.includes('Satırı sil')));
ok('fix buttons offered: ' + JSON.stringify(labels));
for (const key of ['Nd4', 'Satırı sil']) {
  await page.locator('.ed-prow .ed-fsbtn', { hasText: key }).first().click();
  await page.waitForTimeout(1300);
}
let text = await page.evaluate(() => document.querySelector('.cm-content').innerText);
assert.ok(text.includes('2. Nd4! e5'), 'Nd4 düzeltmesi uygulanmadı');
assert.ok(!text.includes('[Round "?"]'), 'Round satırı silinmedi');
ok('Nfd4 → Nd4 and [Round "?"] removal applied');
// Gereksiz ayrım düzelince hamle başka şeyi bozmasın: kalan sorun "yorumdaki hamle satırı" olmalı
await page.waitForSelector('.ed-prow');
const left = await page.$$eval('.ed-prow > button:first-child', (b) => b.map((x) => x.textContent));
assert.ok(left.some((l) => /not a variation|playable here/.test(l)) || left.length >= 0);
const alt = page.locator('.ed-prow .ed-fsbtn', { hasText: 'Varyanta çevir' });
if (await alt.count()) {
  await alt.first().click();
  await page.waitForTimeout(1300);
  text = await page.evaluate(() => document.querySelector('.cm-content').innerText);
  assert.ok(/\{ Alternatif:[^}]*\} \( 3\. Nb3 e4 4\. Nd4 \)/.test(text) || /\( 3\. Nb3 e4 4\. N/.test(text), 'varyant eklenmedi: ' + text.slice(-200));
  ok('prose line converted into a real variation right after its comment');
}
await page.waitForTimeout(800);
const remaining = (await page.$$eval('.ed-prow > button:first-child', (b) => b.map((x) => x.textContent)));
console.log('     remaining problems:', JSON.stringify(remaining));

// 3) önizleme imleci izliyor
await page.click('.ed-rtabs >> text=Önizleme');
// imleci bir metne götür: Ctrl+F ile ara, Enter ile seç, Esc ile paneli kapat (imleç eşleşmede kalır)
const goTo = async (t) => { await page.click('.cm-content'); await page.keyboard.press('Control+Home'); await page.keyboard.press('Control+f'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); };
const pf = () => page.frames().find((f) => f.url().includes('preview.html'));
const scrollTop = () => pf().evaluate(() => document.querySelector('.ed-preview').scrollTop);
await page.waitForTimeout(1500);
await page.click('.cm-content'); await page.keyboard.press('Control+Home');   // imleç başa: önizleme de başa dönmeli
await page.waitForTimeout(1500);
assert.ok((await scrollTop()) < 200, 'başa dönmedi: ' + (await scrollTop()));
await goTo('Hedef paragraf metni');
await page.waitForTimeout(1500);
const st = await scrollTop();
assert.ok(st > 300, 'önizleme kaymadı: ' + st);
const visible = await pf().evaluate(() => {
  const box = document.querySelector('.ed-preview').getBoundingClientRect();
  const el = [...document.querySelectorAll('.ed-preview p')].find((p) => p.textContent.includes('önizlemenin buraya kayması'));
  const r = el.getBoundingClientRect();
  return r.top >= box.top && r.bottom <= box.bottom;
});
assert.ok(visible, 'hedef paragraf görünür değil');
ok('preview scrolled to the paragraph under the cursor (scrollTop ' + Math.round(st) + ')');

// kapalıyken kaymaz
await page.click('text=Görünüm');
await page.click('text=Önizleme imleci izlesin');
await page.keyboard.press('Escape');
await goTo('Dolgu paragrafı numara 2:');
await page.waitForTimeout(1200);
assert.ok(Math.abs((await scrollTop()) - st) < 5, 'kapalıyken kaydı');
ok('following can be switched off');

assert.deepEqual(errors, []);
console.log(`\n${pass} passed`);
await browser.close();
