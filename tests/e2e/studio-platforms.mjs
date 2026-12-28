// Stüdyo: X ve Facebook biçimleri. ZIP ölçüleri, X'in 5 MB ve 4 görsel sınırı, eski kayıtların korunması, X videosu (ffprobe). SHOTS=<klasör> çıktıları yazar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const errors = []; const open = async (id, before) => { const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); if (before) await c.addInitScript(before); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(String(e))); await p.goto(`${URL_}?yazi=${id}`); await ready(p); return p; };
const ready = (p) => p.waitForFunction(() => { const c = [...document.querySelectorAll('.st canvas')]; return c.length > 1 && c.every((x) => x.dataset.ready); });
const tab = async (p, t) => { await p.click(`.st-tabs button:has-text("${t}")`); await p.waitForTimeout(200); await ready(p); };
const save = async (p, timeout = 30000) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout }), p.click('.st-top .main')]); return [d.suggestedFilename(), await d.path()]; };
const zip = async (p, w, h, id) => {
  const [name, path] = await save(p); const z = unzipSync(new Uint8Array(fs.readFileSync(path))); const png = Object.keys(z).filter((x) => x.endsWith('.png'));
  for (const x of png) { const v = new DataView(z[x].buffer, z[x].byteOffset); assert.deepEqual([v.getUint32(16), v.getUint32(20)], [w, h], x); assert.ok(z[x].length < 5e6, `${x}: ${z[x].length}`); if (SHOTS) fs.writeFileSync(`${SHOTS}/${x}`, z[x]); }
  assert.ok(name.startsWith(id)); return [png.length, strFromU8(z['aciklama.txt'])];
};
const images = async (id) => {
  const p = await open(id); await tab(p, 'X (Twitter)'); const [n, t] = await zip(p, 1920, 1080, id); assert.ok(n >= 2 && n <= 4); assert.ok(t.includes('https://satrancvs.com'));
  assert.equal(await p.$eval('.st-add', (x) => x.disabled), n === 4); if (SHOTS) await p.screenshot({ path: `${SHOTS}/ui-x-${id}.png` });
  await p.click('.st-theme button[title="Açık temaya geç"]'); await p.click('.st-theme button:has-text("Tümüne uygula")'); await p.waitForTimeout(500); if (SHOTS) { fs.mkdirSync(`${SHOTS}/light`, { recursive: true }); const [, path] = await save(p); const z = unzipSync(new Uint8Array(fs.readFileSync(path))); for (const x of Object.keys(z)) if (x.endsWith('.png')) fs.writeFileSync(`${SHOTS}/light/${x}`, z[x]); }
  await tab(p, 'Facebook'); assert.equal(await p.textContent('.st-tabs[aria-label="Biçim"] .on'), 'Post'); const [k, f] = await zip(p, 1080, 1350, id); assert.ok(k >= 3 && !f.includes('biyografi') && f.includes('https://satrancvs.com'));
  await tab(p, 'Story'); await zip(p, 1080, 1920, id); await p.close(); console.log(`ok   ${id}: X ${n} images 1920x1080 under 5 MB, Facebook post and story`);
};
const old = async () => { // yalnızca Instagram varken kaydedilmiş çalışma: metin ve slaytlar korunur, yeni biçimler üretilir
  const p = await open('atfil'); await p.fill('.st-side textarea[aria-label="Gönderi açıklaması"]', 'Eski metnim'); await p.click('.st-strip > button:nth-of-type(2)'); await p.fill('.st-side textarea', 'Eski slaydım'); await p.waitForTimeout(500);
  await p.evaluate(() => { const k = 'sv-studio:atfil'; const { sets, texts } = JSON.parse(localStorage.getItem(k)); const v = JSON.stringify({ sets: { post: sets.post, story: sets.story, reel: sets.reel }, text: texts.instagram }); addEventListener('pagehide', () => localStorage.setItem(k, v)); });
  await p.reload(); await ready(p); assert.equal(await p.inputValue('[aria-label="Gönderi açıklaması"]'), 'Eski metnim'); await p.click('.st-strip > button:nth-of-type(2)'); assert.equal(await p.inputValue('.st-side textarea'), 'Eski slaydım');
  await tab(p, 'X (Twitter)'); assert.equal(await p.$$eval('.st-strip > button', (b) => b.length), 4); const x = '[aria-label="Gönderi açıklaması"]'; assert.match(await p.textContent('.st-side'), /\d+ \/ 280 karakter/);
  await p.fill(x, 'X metnim'); await tab(p, 'Instagram'); assert.equal(await p.inputValue(x), 'Eski metnim'); await p.reload(); await ready(p); await tab(p, 'X (Twitter)'); assert.equal(await p.inputValue(x), 'X metnim'); await p.close(); console.log('ok   old saves keep their work; each platform has its own text');
};
const video = async () => {
  const p = await open('atfil'); await tab(p, 'X (Twitter)'); await tab(p, 'Video');
  for (const r of await p.$$('.st-strip > button')) { await r.click(); const s = await p.$('.st-range input[max="10"]'); await s.evaluate((e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '1.5'); e.dispatchEvent(new Event('input', { bubbles: true })); }); } // kısa olsun
  await p.click('.st-strip > button:nth-of-type(3)'); await p.waitForTimeout(500); const at = await p.$eval('.st-play input', (e) => +e.value); assert.ok(at > 3 && at < 4.5, `preview is at the picked scene: ${at}`); // süre değişince de
  assert.ok(await p.$eval('.st-top', (e) => e.offsetHeight < 70), 'top bar is one row');
  if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/ui-x-video.png` }); }
  await p.waitForTimeout(400); const [name, mp4] = await save(p, 110000); assert.equal(name, 'atfil-x-video.mp4'); if (SHOTS) fs.copyFileSync(mp4, `${SHOTS}/x.mp4`);
  const v = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,pix_fmt,width,height,avg_frame_rate', '-of', 'json', mp4])).streams[0]; assert.deepEqual([v.codec_name, v.pix_fmt, v.width, v.height, v.avg_frame_rate], ['h264', 'yuv420p', 1920, 1080, '30/1']);
  await tab(p, 'Facebook'); assert.equal(await p.textContent('.st-tabs[aria-label="Biçim"] .on'), 'Reel'); assert.match(await p.textContent('.st-top .main'), /MP4 oluştur/); await p.close(); console.log('ok   X video h264 1920x1080');
};
await Promise.all([...(process.env.IDS || 'atfil,mugla,sayi-1,sayi-2').split(',').map(images), old(), video()]);
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
