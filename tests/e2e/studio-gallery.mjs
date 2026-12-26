// Stüdyo'nun açılış ekranı: bütün yazılar bölümlerde görünür, kart yazıyı açar, geri menüye döner, bekleyen düzenleme kaybolmaz. SHOTS=<klasör> ekran görüntüsü yazar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const all = JSON.parse(fs.readFileSync(new URL('../../src/data/articles.json', import.meta.url)));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const cards = () => page.$$eval('.sg-main a', (l) => l.map((x) => new URL(x.href).searchParams.get('yazi')));
const pics = async () => { // kartlar ekrana yaklaştıkça yüklenir
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
  await page.waitForFunction(() => [...document.querySelectorAll('.sg-pic')].every((x) => x.dataset.ready && [...x.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth)));
  await page.evaluate(() => scrollTo(0, 0));
};
await page.goto(URL_); await page.waitForSelector('.sg-grid');
assert.deepEqual((await cards()).sort(), all.map((a) => a.id).sort()); assert.equal(await page.$$eval('.sg section', (s) => s.length), 3); console.log('ok   every article is on the opening screen, in three sections');
await pics(); assert.equal(await page.$$eval('.sg-pic', (l) => l.filter((x) => !x.firstElementChild).length), 0); 
assert.ok(await page.$$eval('.sg-pic img', (l) => l.every((i) => Math.abs(i.offsetHeight - i.parentElement.offsetHeight) < 2)), 'photos fit their box');
assert.ok(await page.$$eval('.sg-pic canvas', (l) => l.length > 0 && l.every((c) => { const a = c.getBoundingClientRect(); const b = c.parentElement.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom && Math.abs(a.width - a.height) < 1; })), 'boards are not cut'); console.log('ok   every card has a picture, boards are whole');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/gallery.png`, fullPage: true });
await page.click('.sg-nav button:has-text("Taslaklar")'); await page.waitForTimeout(900); const y = await page.evaluate(() => scrollY); assert.ok(y > 300);
await page.click('.sg a[href="?yazi=gomori"]'); await page.waitForSelector('.st-side textarea'); assert.ok(page.url().endsWith('?yazi=gomori'));
await page.click('.st-strip > button:nth-of-type(2)'); await page.fill('.st-side textarea', 'Hemen çıkış'); await page.click('.st-icons button[title="Tüm yazılar"]'); // kayıt gecikmesinden önce
await page.waitForSelector('.sg-grid'); assert.ok(!page.url().includes('yazi=')); assert.ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 5, 'menu keeps its place');
assert.ok((await page.evaluate(() => localStorage.getItem('sv-studio:gomori'))).includes('Hemen çıkış')); console.log('ok   open, back to the menu at the same place, the last edit is saved');
await page.goBack(); await page.waitForSelector('.st-main'); assert.equal(await page.inputValue('.st-top select[aria-label="Yazı"]'), 'gomori'); await page.goBack(); await page.waitForSelector('.sg-grid'); console.log('ok   browser back');
await page.goto(`${URL_}?yazi=yok`); await page.waitForSelector('.sg-grid');
for (const [w, n] of [[820, 'tablet'], [390, 'phone']]) { await page.setViewportSize({ width: w, height: 844 }); await pics(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: no horizontal overflow`); if (SHOTS) await page.screenshot({ path: `${SHOTS}/gallery-${n}.png`, fullPage: true }); }
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
