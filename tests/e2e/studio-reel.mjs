// Paylaşım stüdyosu: story ZIP'i (1080×1920) ve reel MP4'ü (H.264, 1080×1920, 30 kare/sn; ffprobe gerekir). SHOTS=<klasör>: çıktılar oraya da yazılır.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { unzipSync } from 'fflate';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const ready = () => page.waitForFunction(() => { const c = [...document.querySelectorAll('.st canvas')]; return c.length > 1 && c.every((x) => x.dataset.ready); });
const save = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.click(sel)]); return d.path(); };
for (const id of (process.env.IDS || 'atfil,mugla').split(',')) {
  await page.goto(`${URL_}?yazi=${id}`); await ready(); await page.click('.st-tabs button:has-text("Story")'); await ready();
  const zip = unzipSync(new Uint8Array(fs.readFileSync(await save('.st-top .main')))); const png = Object.keys(zip).filter((f) => f.endsWith('.png')); assert.ok(png.length >= 2);
  for (const f of png) { const v = new DataView(zip[f].buffer, zip[f].byteOffset); assert.deepEqual([v.getUint32(16), v.getUint32(20)], [1080, 1920], f); if (SHOTS) fs.writeFileSync(`${SHOTS}/${f}`, zip[f]); }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ui-story-${id}.png` });
  console.log(`ok   ${id}: ${png.length} story images 1080x1920`);
}
await page.goto(`${URL_}?yazi=${process.env.REEL || 'atfil'}`); await ready(); await page.click('.st-tabs button:has-text("Reel")'); await ready();
const time = () => page.$eval('.st-play input', (e) => +e.value);
await page.click('.st-play button'); await page.waitForTimeout(1200); await page.click('.st-play button'); const t1 = await time(); assert.ok(t1 > 0.5, 'plays: ' + t1); await page.waitForTimeout(200); assert.equal(await time(), t1); console.log('ok   preview plays and stops');
await page.click('.st-strip > button:nth-of-type(3)'); assert.ok(await time() > t1); if (SHOTS) await page.screenshot({ path: `${SHOTS}/ui-reel.png` }); console.log('ok   picking a scene seeks to it');
await page.click('.st-theme button[title="Açık temaya geç"]'); if (process.env.ALL_LIGHT) await page.click('.st-theme button:has-text("Tümüne uygula")'); await page.waitForTimeout(400);
await page.click('.st-top .main'); await page.waitForSelector('.st-top progress'); await page.click('.st-top button:has-text("İptal")'); await page.waitForSelector('.st-top .main:has-text("MP4 oluştur")'); console.log('ok   rendering can be cancelled');
const want = +(await page.textContent('.st-top .main')).match(/([\d,]+) sn/)[1].replace(',', '.'); const t0 = Date.now();
const mp4 = await save('.st-top .main'); if (SHOTS) fs.copyFileSync(mp4, `${SHOTS}/reel.mp4`);
const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,pix_fmt,width,height,avg_frame_rate:format=duration,size', '-of', 'json', mp4]));
const v = info.streams[0]; assert.deepEqual([v.codec_name, v.pix_fmt, v.width, v.height, v.avg_frame_rate], ['h264', 'yuv420p', 1080, 1920, '30/1']); assert.ok(Math.abs(info.format.duration - want) < 0.2, `${info.format.duration} vs ${want}`);
assert.deepEqual(errors, []); console.log(`ok   reel mp4 h264 1080x1920 ${info.format.duration}s ${(info.format.size / 1e6).toFixed(1)} MB, rendered in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
await browser.close(); console.log('passed');
