// Paylaşım stüdyosu (/studyo/): slaytlar çizilir, düzenleme kaydedilir, ZIP 1080×1350 PNG'ler içerir. SHOTS=<klasör> verilirse ekran görüntüsü ve PNG'ler oraya yazılır.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const ready = (p) => p.waitForFunction(() => { const c = [...document.querySelectorAll('.st canvas')]; return c.length > 2 && c.every((x) => x.dataset.ready); });
const zipOf = async (p) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('.st-top .main')]); return unzipSync(new Uint8Array(fs.readFileSync(await d.path()))); };
const ids = (process.env.IDS || 'atfil,kapak,mugla,karlsruhe').split(',');
await Promise.all(ids.map(async (id) => {
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${URL_}?yazi=${id}`); await ready(page);
  const files = await zipOf(page); const png = Object.keys(files).filter((f) => f.endsWith('.png'));
  assert.equal(png.length, await page.$$eval('.st-strip > button', (b) => b.length));
  for (const f of png) { const v = new DataView(files[f].buffer, files[f].byteOffset); assert.deepEqual([v.getUint32(16), v.getUint32(20)], [1080, 1350], f); if (SHOTS) fs.writeFileSync(`${SHOTS}/${f}`, files[f]); }
  assert.ok(strFromU8(files['aciklama.txt']).includes('#satrançvs')); assert.deepEqual(errors, []);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ui-${id}.png` });
  console.log(`ok   ${id}: ${png.length} slides, zip 1080x1350`);
}));
const page = await ctx.newPage(); await page.goto(`${URL_}?yazi=atfil`); await ready(page);
await page.click('.st-strip > button:nth-of-type(2)'); await page.fill('.st-side textarea', 'Deneme *metni*'); await page.waitForTimeout(500);
await page.reload(); await ready(page); await page.click('.st-strip > button:nth-of-type(2)');
assert.equal(await page.inputValue('.st-side textarea'), 'Deneme *metni*'); console.log('ok   edits survive a reload');
await page.click('.st-strip > button:nth-of-type(4)'); const fen = () => page.$$eval('.st-field', (f) => f.find((x) => x.textContent.startsWith('FEN')).querySelector('input').value);
const f0 = await fen(); await page.click('.st-ply button[aria-label="Sonraki hamle"]'); assert.notEqual(await fen(), f0); console.log('ok   stepping changes the position');
{ const [plus, back] = await page.$eval('.st-stage .st-icons', (n) => [...n.children].slice(0, 2).map((x) => { const r = x.getBoundingClientRect(); return { title: x.title, right: r.right, left: r.left, top: r.top }; }));
  assert.equal(await page.$eval('.st-plus', (n) => getComputedStyle(n).opacity), '1');  assert.equal(plus.title, 'Ekle'); assert.equal(back.title, 'Öne al'); assert.ok(plus.right < back.left && plus.top === back.top); if (SHOTS) await page.screenshot({ path: `${SHOTS}/ui-add.png` }); }
await page.selectOption('.st-add', 'metin'); assert.equal(await page.$$eval('.st-strip > button', (b) => b.length), 7);
assert.deepEqual(await page.$$eval('.st-stage .st-icons button', (b) => b.map((x) => [x.textContent, x.title, !!x.querySelector('svg')])), ['Öne al', 'Arkaya al', 'Sil', 'Yalnızca bunu indir'].map((t) => ['', t, true]));
{ const nth = () => page.$$eval('.st-strip > button', (b) => b.findIndex((x) => x.classList.contains('on'))); const n = await nth(); await page.click('.st-icons button[title="Öne al"]'); assert.equal(await nth(), n - 1); await page.click('.st-icons button[title="Arkaya al"]'); assert.equal(await nth(), n);
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('.st-icons button[title="Yalnızca bunu indir"]')]); assert.match(d.suggestedFilename(), /\.png$/); console.log('ok   icon buttons move and download'); }
await page.click('.st-icons button[title="Sil"]'); assert.equal(await page.$$eval('.st-strip > button', (b) => b.length), 6); console.log('ok   add / delete');
const px = (n) => page.$eval(`.st-strip > button:nth-of-type(${n}) canvas`, (c) => [...c.getContext('2d').getImageData(3, c.height - 4, 1, 1).data].slice(0, 3)); const lit = async (n) => (await px(n))[0] > 200;
await page.click('.st-strip > button:nth-of-type(2)'); await page.click('.st-theme button[title="Açık temaya geç"]'); await page.waitForTimeout(700); assert.deepEqual([await lit(1), await lit(2), await lit(3)], [false, true, false]);
assert.equal(await page.$$eval('.st-theme .st-icons button', (b) => b.length), 1); await page.click('.st-theme button[title="Koyu temaya geç"]'); await page.waitForTimeout(700); assert.equal(await lit(2), false); await page.click('.st-theme button[title="Açık temaya geç"]'); await page.waitForTimeout(700); assert.equal(await lit(2), true);
await page.reload(); await ready(page); assert.ok(await lit(2) && !(await lit(1))); await page.click('.st-strip > button:nth-of-type(2)');
await page.click('.st-theme button:has-text("Tümüne uygula")'); await page.waitForTimeout(900); for (const n of [1, 2, 3, 4, 5, 6]) assert.ok(await lit(n), `slide ${n} light`);
{ const q = await page.$eval('.st-stage canvas', (c) => { const g = c.getContext('2d'); const y = c.height - 128; return [[11, 11], [33, 11], [11, 33], [33, 33]].map(([a, b]) => [...g.getImageData(96 + a, y + b, 1, 1).data].slice(0, 3)); });
  assert.deepEqual(q, [[200, 137, 62], [14, 12, 10], [14, 12, 10], [241, 233, 220]], 'logo colours are the same on light'); }
if (SHOTS) { const z = await zipOf(page); for (const f of Object.keys(z)) if (f.endsWith('.png')) fs.writeFileSync(`${SHOTS}/light-${f}`, z[f]); await page.screenshot({ path: `${SHOTS}/ui-light.png` });
  await page.click('.st-tabs button:has-text("Story")'); await ready(page); await page.click('.st-theme button[title="Açık temaya geç"]'); await page.click('.st-theme button:has-text("Tümüne uygula")'); await page.waitForTimeout(500); const y = await zipOf(page); for (const f of Object.keys(y)) if (f.endsWith('.png')) fs.writeFileSync(`${SHOTS}/light-${f}`, y[f]); }
console.log('ok   light theme per slide, saved, and applied to all');
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow on a phone'); if (SHOTS) await page.screenshot({ path: `${SHOTS}/ui-phone.png`, fullPage: true });
await browser.close(); console.log('passed');
