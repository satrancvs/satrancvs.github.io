// Stüdyo: bütün sayı için post, story, reel. Kart sayıyı açar, üç biçim üretilir, ZIP iner, yazı tanıtımı eklenir, saklanır. SHOTS=<klasör> görselleri yazar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const errors = [];
const ready = (p) => p.waitForFunction(() => { const c = [...document.querySelectorAll('.st canvas')]; return c.length > 2 && c.every((x) => x.dataset.ready); });
const count = (p) => p.$$eval('.st-strip > button', (b) => b.length);
await Promise.all([['sayi-1', 9], ['sayi-2', 8]].map(async ([id, n]) => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage(); page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL_); await page.click(`.sg a[href="?yazi=${id}"]`); await ready(page);
  for (const [f, k, H] of [['Post', n + 3, 1350], ['Story', 5, 1920]]) {
    await page.click(`.st-tabs button:has-text("${f}")`); await page.waitForTimeout(200); await ready(page); assert.equal(await count(page), k);
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('.st-top .main')]); const z = unzipSync(new Uint8Array(fs.readFileSync(await d.path()))); const png = Object.keys(z).filter((x) => x.endsWith('.png')); assert.equal(png.length, k);
    for (const x of png) { const v = new DataView(z[x].buffer, z[x].byteOffset); assert.deepEqual([v.getUint32(16), v.getUint32(20)], [1080, H]); if (SHOTS) fs.writeFileSync(`${SHOTS}/${x}`, z[x]); }
    assert.ok(strFromU8(z['aciklama.txt']).includes(`Sayı ${id.at(-1)}`));
  }
  await page.click('.st-tabs button:has-text("Reel")'); await page.waitForTimeout(200); await ready(page); assert.equal(await count(page), n + 3);
  await page.click('.st-tabs button:has-text("Story")'); await page.waitForTimeout(200); await page.selectOption('.st-add', { index: (await page.$$eval('.st-add option', (o) => o.length)) - 1 }); assert.equal(await count(page), 6);
  await page.selectOption('.st-add', 'alinti'); assert.equal(await count(page), 7); assert.match(await page.textContent('.st-side h2'), /Alıntı/); // hemen yenile: bekleyen kayıt kaybolmamalı
  await page.reload(); await ready(page); await page.click('.st-tabs button:has-text("Story")'); assert.equal(await count(page), 7); console.log(`ok   ${id}: post, story, reel; zip; add an article; saved`);
}));
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
