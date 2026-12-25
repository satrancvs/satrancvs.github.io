// Tarayıcı testi (Playwright): iki sekme koruması, sürüm geçmişi, silinenler.
//   pnpm build && pnpm preview &   sonra:   node tests/e2e/editor-safety.mjs   (CHROMIUM_PATH=/opt/pw-browsers/chromium)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
const errors = [];
let pass = 0;
const ok = (n) => { pass++; console.log('ok   ' + n); };

const a = await ctx.newPage();
a.on('pageerror', (e) => errors.push('A: ' + e));
await a.goto(URL_);
await a.waitForSelector('.cm-content');
await a.waitForFunction(() => document.querySelector('.ed-save')?.textContent.includes('kaydedildi'));
ok('editor loads, first tab becomes the writer');

// ikinci sekme: kilit alınamaz => engelleyici uyarı
const b = await ctx.newPage();
b.on('pageerror', (e) => errors.push('B: ' + e));
await b.goto(URL_);
await b.waitForSelector('.ed-lock');
assert.match(await b.textContent('.ed-lock'), /başka bir sekmede açık/);
ok('second tab is blocked with a clear message');

// A'da yaz => IndexedDB'ye kaydedilir; B yazmaz
await a.click('.cm-content');
await a.keyboard.press('Control+End');
await a.keyboard.type('\n\nA sekmesinde yazılan ÖZEL CÜMLE.');
await a.waitForTimeout(1200);
await a.waitForFunction(() => document.querySelector('.ed-save')?.textContent.includes('kaydedildi'));

// B devralır: A'nın yazdığını görmeli (eski veriyle ezmemeli)
await b.click('.ed-lock button');
await b.waitForSelector('.ed-lock', { state: 'detached' });
await b.waitForFunction(() => document.querySelector('.cm-content')?.textContent.includes('ÖZEL CÜMLE'));
ok('takeover reloads the latest save (nothing from tab A is lost)');

// A artık salt-okunur (kilit çalındı)
await a.waitForSelector('.ed-lock');
ok('the old tab is blocked after takeover');
await a.close();

// B: Ctrl+S elle sürüm kaydeder; sürüm geçmişi penceresi listeler
await b.click('.cm-content');
await b.keyboard.press('Control+End');
await b.keyboard.type(' İkinci düzenleme.');
await b.keyboard.press('Control+s');
await b.waitForTimeout(800);
await b.click('text=Dosya');
await b.click('text=Sürüm geçmişi…');
await b.waitForSelector('.ed-hist');
await b.waitForSelector('.ed-hrow');
const rows = await b.$$eval('.ed-hrow', (r) => r.map((x) => x.textContent));
assert.ok(rows.length >= 1, 'sürüm yok');
assert.ok(rows.some((r) => /Elle kaydedildi|Otomatik/.test(r)), rows.join('|'));
ok('version history lists snapshots (' + rows.length + ')');

// geri yükle: ilk sürüm (örnek metin) — onay penceresi
b.once('dialog', (d) => d.accept());
const before = await b.textContent('.cm-content');
await b.click('.ed-hrow:last-child >> text=Geri yükle');
await b.waitForTimeout(600);
const after = await b.textContent('.cm-content');
assert.notEqual(before, after);
assert.ok(!after.includes('İkinci düzenleme'));
ok('restore returns the older text');
// geri yüklemeden önceki hali de sürüm olarak durmalı (Ctrl+S ile alınan sürümle aynıysa tekrar kaydedilmez)
await b.click('text=Dosya'); await b.click('text=Sürüm geçmişi…'); await b.waitForSelector('.ed-hrow');
const texts = [];
const n = (await b.$$('.ed-hrow')).length;
for (let i = 0; i < n; i++) { await b.locator('.ed-hrow').nth(i).locator('text=Göster').click(); texts.push(await b.locator('.ed-hrow textarea').inputValue()); }
assert.ok(texts.some((t) => t.includes('İkinci düzenleme')), 'geri yüklenen metin geçmişte yok');
ok('the text before restore is still in the history');
await b.keyboard.press('Escape');

// silme -> Silinenler -> geri getir
b.on('dialog', (d) => d.accept());
await b.click('.ed-rail:not(.right)');   // dosya ağacı çekmecesi
const rowSel = '[draggable="true"]';
await b.waitForSelector(rowSel);
await b.hover(rowSel);
const del = await b.$(`${rowSel} button[title*="Sil"], ${rowSel} button[aria-label*="Sil"]`);
assert.ok(del, 'sil düğmesi bulunamadı');
await del.click();
await b.waitForSelector('.ed-empty');
await b.keyboard.press('Escape');
await b.click('text=Dosya'); await b.click('text=Silinenler…');
await b.waitForSelector('.ed-hrow');
await b.click('.ed-hrow >> text=Geri getir');
await b.waitForSelector('.cm-content');
assert.ok((await b.textContent('.cm-content')).includes('Bu bir örnek yazıdır'));
ok('deleted file is recoverable from Silinenler');

assert.deepEqual(errors, []);
console.log(`\n${pass} passed`);
await browser.close();
