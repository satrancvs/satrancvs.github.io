// Şerit varsayılan kapalı ve metne girince kapanır; İndir yalnızca .md indirir; sağ panel sekmeleri tek satır.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from './_auth.mjs';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 800 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const url = process.env.EDITOR_URL || 'http://localhost:4173/editor/';
await page.goto(url); await page.waitForSelector('.cm-content');
const open = () => page.$eval('.rbody', (e) => !e.hidden);
assert.equal(await open(), false); console.log('ok   ribbon is closed on load');
await page.reload(); await page.waitForSelector('.cm-content');
await page.click('.rt >> text=Ekle'); assert.equal(await open(), true); console.log('ok   clicking a tab opens it');
await page.reload(); await page.waitForSelector('.cm-content');
assert.equal(await open(), false); console.log('ok   still closed after reload (state not remembered)');
await page.click('.rt >> text=Giriş'); assert.equal(await open(), true);
await page.click('.cm-content'); assert.equal(await open(), false); console.log('ok   clicking into the text closes it');
await page.click('.rt >> text=Giriş'); assert.equal(await open(), true);
await page.keyboard.press('Control+b'); assert.equal(await open(), true);   // kısayol kapatmaz
await page.click('.rt >> text=Giriş').catch(() => {});
await page.focus('.cm-content'); await page.keyboard.type('a'); assert.equal(await open(), false); console.log('ok   typing closes it');
// İndir
assert.equal(await page.$('.ed-export:has-text("Siteye aktar")'), null);
await page.click('.cm-content'); await page.keyboard.press('Control+a'); await page.keyboard.insertText('# Merhaba\n\nİçerik.\n');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.ed-export:has-text("İndir")')]);
// (başsız Chromium Türkçe karakterli adı 'download' bildirir; ad doğrulaması ASCII adla ayrıca yapılır)
const txt = fs.readFileSync(await dl.path(), 'utf8'); assert.ok(txt.includes('# Merhaba')); console.log('ok   İndir downloads the .md content (' + dl.suggestedFilename() + ')');
await page.click('text=Dosya'); const items = await page.$$eval('[role=menuitem]', (e) => e.map((x) => x.textContent)); assert.ok(!items.some((t) => /Siteye aktar/.test(t))); await page.keyboard.press('Escape'); console.log('ok   no zip export entry left in the File menu');
// başlık ve dek sayfada yazılır, önizlemede görünür
await page.fill('.ed-doc-title', 'Deneme Başlığı'); await page.fill('.ed-doc-dek', 'Bu bir dek cümlesidir.');
await page.click('.ed-rail.right');
await page.waitForFunction(() => { const t = document.querySelector('iframe')?.contentDocument?.body?.textContent || ''; return t.includes('Deneme Başlığı') && t.includes('Bu bir dek cümlesidir'); }, null, { timeout: 15000 });
const h1 = await page.frames().find((f) => f.url().includes('preview.html')).evaluate(() => document.querySelector('h1')?.textContent);
assert.equal(h1, 'Deneme Başlığı'); console.log('ok   title and dek typed on the page appear in the preview');
await page.waitForTimeout(1500);   // otomatik kayıt ~0,5 sn gecikmeli
await page.reload(); await page.waitForSelector('.ed-doc-title');
assert.equal(await page.inputValue('.ed-doc-title'), 'Deneme Başlığı'); assert.equal(await page.inputValue('.ed-doc-dek'), 'Bu bir dek cümlesidir.'); console.log('ok   title and dek are saved');
{ const box = () => page.$eval('.ed-doc-title', (e) => ({ h: e.clientHeight, sh: e.scrollHeight, sw: e.scrollWidth, w: e.clientWidth })); const one = await box();
  await page.fill('.ed-doc-title', 'Mar del Plata, 1982: Jan Timman ve uzun bir zaferin ayrıntılı anatomisi üzerine notlar'); await page.waitForTimeout(100); const b = await box();
  assert.ok(b.h > one.h * 1.5 && b.sh <= b.h && b.sw <= b.w, JSON.stringify(b)); await page.fill('.ed-doc-title', 'Deneme Başlığı'); console.log('ok   a long title wraps instead of scrolling'); }
// sekmeler tek satır
if (!(await page.$('.ed-dock'))) await page.click('.ed-rail.right');
const rows = await page.$$eval('.ed-rtabs button', (bs) => bs.map((b) => Math.round(b.getBoundingClientRect().height)));
assert.ok(rows.every((h) => h < 48), 'sekme iki satıra düştü: ' + rows);
await page.click('.ed-rtabs >> text=Yorumlar');
const r2 = await page.$$eval('.ed-rtabs button', (bs) => bs.map((b) => Math.round(b.getBoundingClientRect().height))); assert.ok(r2.every((h) => h < 48));
console.log('ok   panel tab titles stay on one line: heights ' + r2.join(','));
// parola kapısı: yanlış parola girmez, doğru parola girer; kilitle çıkış yapar
const raw = await browser.newContext(); await raw.clearCookies();
const g = await raw.newPage();
await g.addInitScript(() => { if (!sessionStorage.getItem('gate-t')) { sessionStorage.setItem('gate-t', '1'); localStorage.removeItem('sv-ed-auth'); } });
await g.goto(url); await g.waitForSelector('.ed-gate');
assert.equal(await g.$('.cm-content'), null); console.log('ok   without the password only the gate is shown');
await g.fill('.ed-gate input', 'yanlis-parola'); await g.click('.ed-gate button'); await g.waitForSelector('.ed-gate-err');
assert.equal(await g.$('.cm-content'), null); console.log('ok   wrong password is refused');
const pw = process.env.EDITOR_PASSWORD;
if (pw) { await g.fill('.ed-gate input', pw); await g.click('.ed-gate button'); await g.waitForSelector('.cm-content', { timeout: 15000 }); console.log('ok   correct password opens the editor');
  await g.reload(); await g.waitForSelector('.cm-content'); console.log('ok   and is remembered'); }
else console.log('skip correct-password check (set EDITOR_PASSWORD)');
assert.deepEqual(errors, []); await browser.close();
