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
const chapter = (a) => a.slug.startsWith('satranca-ilk-adim/');
assert.deepEqual((await cards()).sort(), ['sayi-1', 'sayi-2', ...all.filter((a) => !chapter(a)).map((a) => a.id)].sort()); assert.deepEqual(await page.$$eval('.sg section h2', (s) => s.map((x) => x.textContent)), ['2. sayı', '1. sayı', 'Sayılar']); assert.deepEqual((await cards()).slice(-2), ['sayi-2', 'sayi-1']); console.log('ok   issues and their articles on the opening screen, newest first');
await pics(); assert.equal(await page.$$eval('.sg-pic', (l) => l.filter((x) => !x.firstElementChild).length), 0); 
assert.ok(await page.$$eval('.sg-pic img', (l) => l.every((i) => Math.abs(i.offsetHeight - i.parentElement.offsetHeight) < 2)), 'photos fit their box');
assert.ok(await page.$$eval('.sg-pic canvas', (l) => l.length > 0 && l.every((c) => { const a = c.getBoundingClientRect(); const b = c.parentElement.getBoundingClientRect(); return a.top >= b.top && a.bottom <= b.bottom && Math.abs(a.width - a.height) < 1; })), 'boards are not cut'); assert.deepEqual(await page.$$eval('.sg-issues li', (l) => l.map((x) => { const p = x.querySelectorAll('.sg-page'); const r = p[0].getBoundingClientRect(); return [p.length, x.querySelectorAll('.sg-pic, .sg-shot').length, (r.height / r.width).toFixed(2)].join(); })), ['1,1,1.41', '1,1,1.41']); assert.ok(await page.$$eval('.sg-issues li', (l) => l.every((x) => x.querySelector('.sg-about').getBoundingClientRect().top >= x.querySelector('.sg-page').getBoundingClientRect().bottom)), 'the text is under the cover'); assert.ok(await page.$$eval('.sg-page', (l) => l.every((p) => { const i = p.querySelector(':is(.sg-mast, .sg-foot) img'); const t = p.querySelector(':is(.sg-mast, .sg-foot) span').getBoundingClientRect(); return i.naturalWidth > 0 && t.right <= p.getBoundingClientRect().right - 8; })), 'logo and name fit the cover'); console.log('ok   every card has a picture, boards are whole, an issue is one A4 page');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/gallery.png`, fullPage: true });
await page.click('.sg-nav button:has-text("1. sayı")'); await page.waitForTimeout(900); const y = await page.evaluate(() => scrollY); assert.ok(y > 300);
const top = () => page.$eval('.sg-grid a[href="?yazi=atfil"]', (x) => x.getBoundingClientRect().top); const y0 = await top(); await page.click('.sg a[href="?yazi=atfil"]'); await page.waitForSelector('.st-side textarea'); assert.ok(page.url().endsWith('?yazi=atfil'));
await page.click('.st-strip > button:nth-of-type(2)'); await page.fill('.st-side textarea', 'Hemen çıkış'); await page.click('.st-icons button[title="Tüm yazılar"]'); // kayıt gecikmesinden önce
await page.waitForSelector('.sg-grid'); assert.ok(!page.url().includes('yazi=')); assert.ok(Math.abs((await top()) - y0) < 5, 'menu keeps its place');
assert.ok((await page.evaluate(() => localStorage.getItem('sv-studio:atfil'))).includes('Hemen çıkış')); console.log('ok   open, back to the menu at the same place, the last edit is saved');
await page.goBack(); await page.waitForSelector('.st-main'); assert.equal(await page.inputValue('.st-top select[aria-label="Yazı"]'), 'atfil'); await page.goBack(); await page.waitForSelector('.sg-grid'); console.log('ok   browser back');
// Kitabın bölümleri, kitabın sayfasının altından açılır.
await page.click('.sg a[href="?yazi=ilk-adim"]'); await page.waitForSelector('.st-side textarea'); const inBook = () => page.$$eval('.st-book li a', (l) => l.map((x) => new URL(x.href).searchParams.get('yazi')));
assert.deepEqual(await inBook(), all.filter(chapter).map((a) => a.id)); assert.ok(await page.$eval('.st-book h2', (h) => h.getBoundingClientRect().bottom <= innerHeight), 'the heading is on the first screen');
if (SHOTS) { await page.waitForTimeout(800); await page.screenshot({ path: `${SHOTS}/book.png`, fullPage: true }); }
await page.click('.st-book li:nth-child(3) a'); await page.waitForSelector('.st-book [aria-current]'); await page.waitForSelector('.st-side textarea'); assert.ok(page.url().endsWith(`?yazi=${all.filter(chapter)[2].id}`)); assert.equal(await page.evaluate(() => scrollY), 0);
await page.click('.st-book .sg-head a'); await page.waitForFunction(() => location.search === '?yazi=ilk-adim'); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await page.setViewportSize({ width: 1440, height: 900 }); console.log('ok   book chapters under the book page');
await page.goto(`${URL_}?yazi=yok`); await page.waitForSelector('.sg-grid');
for (const [w, n] of [[820, 'tablet'], [390, 'phone']]) { await page.setViewportSize({ width: w, height: 844 }); await pics(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: no horizontal overflow`); if (SHOTS) await page.screenshot({ path: `${SHOTS}/gallery-${n}.png`, fullPage: true }); }
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
