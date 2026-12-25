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
await page.selectOption('.st-add', 'metin'); assert.equal(await page.$$eval('.st-strip > button', (b) => b.length), 7);
await page.click('.st-tools button:has-text("Sil")'); assert.equal(await page.$$eval('.st-strip > button', (b) => b.length), 6); console.log('ok   add / delete');
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow on a phone'); if (SHOTS) await page.screenshot({ path: `${SHOTS}/ui-phone.png`, fullPage: true });
await browser.close(); console.log('passed');
