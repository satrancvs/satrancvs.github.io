// Yorumlar: ekleme, konumun metinle kayması, yeniden yükleme, yanıt/çözme/silme.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 800 } });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
let pass = 0; const ok = (n) => { pass++; console.log('ok   ' + n); };
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/';
await page.goto(URL_); await page.waitForSelector('.cm-content');
await page.click('.cm-content'); await page.keyboard.press('Control+a');
await page.keyboard.insertText('Birinci paragraf burada.\n\nİkinci paragrafta KRİTİK ifade yer alıyor.\n\nÜçüncü paragraf.\n');
const find = async (t) => { await page.click('.cm-content'); await page.keyboard.press('Control+Home'); await page.keyboard.press('Control+f'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); };

// 1) metni seç, Ctrl+Alt+M ile yorum ekle
await find('KRİTİK ifade');                      // arama eşleşmeyi seçili bırakır
await page.keyboard.press('Control+Alt+m');
await page.waitForSelector('.ed-cthread.draft');
await page.fill('.ed-cthread.draft textarea', 'Bu ifadeyi kaynaklandır.');
await page.click('.ed-cthread.draft >> text=Gönder');
await page.waitForSelector('.ed-cthread:not(.draft)');
assert.equal(await page.$eval('.cm-cmt', (e) => e.textContent), 'KRİTİK ifade');
ok('comment added on the selected text, highlighted in the editor');
assert.match(await page.textContent('.ed-rtabs'), /Yorumlar \(1\)/);

// 2) başa metin ekle: vurgu metinle birlikte kaymalı
await page.click('.cm-content'); await page.keyboard.press('Control+Home');
await page.keyboard.insertText('Yeni başlangıç cümlesi eklendi. ');
assert.equal(await page.$eval('.cm-cmt', (e) => e.textContent), 'KRİTİK ifade');
ok('highlight moves with the text when typing before it');

// 3) yeniden yükle: yorum yerinde
await page.waitForTimeout(2500);
await page.reload(); await page.waitForSelector('.cm-content');
await page.waitForSelector('.cm-cmt');
assert.equal(await page.$eval('.cm-cmt', (e) => e.textContent), 'KRİTİK ifade');
ok('comment survives a reload (re-anchored)');

// 4) yanıt, çözüldü, yeniden aç, sil
await page.click('.ed-rail.right').catch(() => {});
await page.click('.ed-rtabs >> text=Yorumlar');
await page.click('.ed-cthread >> text=Yanıtla');
await page.fill('.ed-cthread textarea', 'Tamam, ekledim.');
await page.click('.ed-cthread >> text=Gönder');
await page.waitForSelector('.ed-ctext.reply');
ok('reply added');
await page.click('.ed-cthread >> text=Çözüldü');
await page.waitForFunction(() => !document.querySelector('.cm-cmt'));
assert.match(await page.textContent('.ed-cdone'), /Çözülenler \(1\)/);
ok('resolving removes the highlight and moves the thread to Çözülenler');
await page.click('.ed-cdone'); await page.click('.ed-cthread.done >> text=Yeniden aç');
await page.waitForSelector('.cm-cmt');
ok('reopen restores it');

// 5) metin tümüyle silinirse yorum "metin silindi" olur, kaybolmaz
await find('KRİTİK ifade');
await page.keyboard.press('Delete');
await page.waitForSelector('blockquote.orphan', { timeout: 5000 });
ok('deleting the commented text keeps the comment, marked as orphan');

page.on('dialog', (d) => d.accept());
await page.click('.ed-cthread button[aria-label="Yorumu sil"]');
await page.waitForFunction(() => !document.querySelector('.ed-cthread'));
ok('delete removes the thread');

assert.deepEqual(errors, []);
console.log(`\n${pass} passed`);
await browser.close();
