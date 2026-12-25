// Önizleme duyarlı: panel dar → mobil düzen, geniş → masaüstü düzeni; cihaz düğmeleri genişliği sabitler.
import assert from 'node:assert/strict';
import { chromium } from './_auth.mjs';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 850 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(process.env.EDITOR_URL || 'http://localhost:4173/editor/'); await page.waitForSelector('.cm-content');
await page.click('.cm-content'); await page.keyboard.press('Control+a');
await page.keyboard.insertText('### Duyarlı Başlık\n\nBu paragraf önizlemede görünmeli.\n');
await page.click('.ed-rail.right');
const pf = () => page.frames().find((f) => f.url().includes('preview.html'));
await page.waitForFunction(() => { const f = [...document.querySelectorAll('iframe')][0]; return f?.contentDocument?.body?.textContent?.includes('Bu paragraf önizlemede'); }, null, { timeout: 15000 });
const info = () => pf().evaluate(() => ({ w: innerWidth, wide: matchMedia('(min-width: 56em)').matches, text: document.body.textContent.includes('Bu paragraf önizlemede görünmeli') }));
let i = await info();
assert.ok(i.text); assert.ok(Math.abs(i.w - 460) < 40 && !i.wide, JSON.stringify(i)); console.log(`ok   panel ~460 px → narrow layout (frame ${i.w}px, min-width:56em = ${i.wide})`);
// paneli sürükleyerek 1000 px'e genişlet → geniş düzen
const h = await page.$eval('.ed-resize', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + 3, y: r.top + r.height / 2 }; });
await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x - 560, h.y, { steps: 8 }); await page.mouse.up();
await page.waitForTimeout(600);
i = await info(); assert.ok(i.w > 800 && i.wide, JSON.stringify(i)); console.log(`ok   wide panel → desktop layout (frame ${i.w}px)`);
// yalnızca iki seçenek: Panel ve Masaüstü (piksel yazısı yok)
const pills = await page.$$eval('.ed-devbar button', (b) => b.map((x) => x.textContent.trim()));
assert.deepEqual(pills, ['Panel', 'Masaüstü']); console.log('ok   only Panel and Masaüstü pills: ' + pills.join(', '));
await page.click('.ed-devbar >> text=Masaüstü'); await page.waitForTimeout(600);
i = await info(); assert.equal(i.w, 1280); assert.ok(i.wide); console.log('ok   Masaüstü → 1280 px frame, desktop layout');
const fw = await page.$eval('.ed-frame', (e) => e.getBoundingClientRect().width), dw = await page.$eval('.ed-dock', (e) => e.getBoundingClientRect().width);
assert.ok(fw <= dw + 2); console.log(`ok   scaled to fit the panel (${Math.round(fw)} ≤ ${Math.round(dw)} px)`);
await page.click('.ed-devbar >> text=Panel'); await page.waitForTimeout(600);
// paneli daralt: yeniden mobil düzen
const h2 = await page.$eval('.ed-resize', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + 3, y: r.top + r.height / 2 }; });
await page.mouse.move(h2.x, h2.y); await page.mouse.down(); await page.mouse.move(h2.x + 560, h2.y, { steps: 8 }); await page.mouse.up();
await page.waitForTimeout(600);
i = await info(); assert.ok(i.w < 520 && !i.wide, JSON.stringify(i)); console.log(`ok   narrowing the panel goes back to the narrow layout (frame ${i.w}px)`);
assert.deepEqual(errors, []); console.log('\n6 passed');
await browser.close();
