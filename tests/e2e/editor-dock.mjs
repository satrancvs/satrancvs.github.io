// Sağ panel sayfanın yanına yerleşir: editörle çakışmaz, sürüklenince boyutlanır.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 800 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(process.env.EDITOR_URL || 'http://localhost:4173/editor/'); await page.waitForSelector('.cm-content');
const box = (s) => page.$eval(s, (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width }; });
const deskBefore = await box('.ed-desk');
await page.click('.ed-rail.right');
const desk = await box('.ed-desk'), dock = await box('.ed-dock');
assert.ok(desk.r <= dock.l + 1, `üst üste biniyor: masa sağı ${desk.r}, panel solu ${dock.l}`);
assert.ok(desk.w < deskBefore.w - 300, 'editör daralmadı');
console.log('ok   dock sits beside the page (editor shrinks, no overlap)');
// yazmaya devam: editör tıklanabilir ve panel kapalı değil
await page.click('.cm-content'); await page.keyboard.insertText('x');
assert.ok(await page.isVisible('.ed-dock')); console.log('ok   editing while the panel is open');
// sürükle: sola çek → panel genişler
const h = await page.$eval('.ed-resize', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + 3, y: r.top + r.height / 2 }; });
await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x - 150, h.y, { steps: 5 }); await page.mouse.up();
const dock2 = await box('.ed-dock'); assert.ok(Math.abs(dock2.w - (dock.w + 150)) < 6, `${dock.w} → ${dock2.w}`);
const desk2 = await box('.ed-desk'); assert.ok(desk2.r <= dock2.l + 1);
console.log(`ok   resize by dragging (${Math.round(dock.w)} → ${Math.round(dock2.w)} px), still no overlap`);
await page.reload(); await page.waitForSelector('.ed-dock');
assert.ok(Math.abs((await box('.ed-dock')).w - dock2.w) < 3); console.log('ok   width and open state remembered');
await page.click('.ed-close'); assert.equal(await page.$('.ed-dock'), null);
assert.ok(Math.abs((await box('.ed-desk')).w - deskBefore.w) < 4); console.log('ok   closing gives the space back');
assert.deepEqual(errors, []);
await browser.close();
