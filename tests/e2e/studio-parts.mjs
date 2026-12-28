// Stüdyo: sağ paneldeki her göz düğmesi görseli gerçekten değiştirir ve geri getirir; alt bilgi yazıları düzenlenir, tümüne uygulanır, saklanır. SHOTS=<klasör> ekran görüntüsü yazar.
import assert from 'node:assert/strict';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); const errors = [];
const open = async (id) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e))); await p.goto(`${URL_}?yazi=${id}`); await ready(p); return p; };
const ready = (p) => p.waitForFunction(() => { const c = [...document.querySelectorAll('.st canvas')]; return c.length > 2 && c.every((x) => x.dataset.ready); });
const hash = (p) => p.$eval('.st-stage canvas', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2]) | 0; return h; });
const until = async (p, want, why) => { for (let k = 0; k < 60; k++) { if (want(await hash(p))) return; await p.waitForTimeout(80); } assert.fail(why); };
const steady = async (p) => { let a = await hash(p); for (let k = 0; k < 40; k++) { await p.waitForTimeout(200); const b = await hash(p); if (a === b) return a; a = b; } assert.fail('canvas never settles'); };
const seen = new Set();
const sweep = async (id, format, platform) => {
  const p = await open(id); if (platform) { await p.click(`.st-tabs button:has-text("${platform}")`); await p.waitForTimeout(300); await ready(p); } if (format !== 'Post') { await p.click(`.st-tabs button:has-text("${format}")`); await p.waitForTimeout(300); await ready(p); }
  const n = await p.$$eval('.st-strip > button', (b) => b.length);
  for (let i = 1; i <= n; i++) {
    await p.click(`.st-strip > button:nth-of-type(${i})`); const names = await p.$$eval('.st-eye', (l) => l.map((x) => x.getAttribute('aria-label')));
    const before = await steady(p); // her göz geri açılınca bu hale döner
    for (const name of names) {
      if (/^Oynanan/.test(name)) continue; // hamleler başlayınca görünür: aşağıda ayrıca
      const eye = `.st-eye[aria-label="${name}"]`; const empty = await p.$eval(eye, (e) => { const f = e.closest('.st-field')?.querySelector('input, textarea'); return !!f && !f.value.trim(); }); if (empty) continue;
      const why = `${id} ${format} ${i}: ${name}`;
      await p.click(eye); await until(p, (h) => h !== before, `${why} does not hide anything`); await p.click(eye); await until(p, (h) => h === before, `${why} does not come back`); seen.add(name.replace(' görünsün', ''));
    }
  }
  if (format === 'Reel' || format === 'Video') {
    const at = await p.$$eval('.st-strip > button', (l) => l.findIndex((b) => /Oynayan/.test(b.textContent)) + 1);
    if (at) { await p.click(`.st-strip > button:nth-of-type(${at})`); await p.waitForTimeout(300); await p.$eval('.st-play input', (r) => { const v = +r.value + 6; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, String(v)); r.dispatchEvent(new Event('input', { bubbles: true })); });
      const before = await steady(p); await p.click('.st-eye[aria-label^="Oynanan"]'); await until(p, (h) => h !== before, 'move text does not hide'); seen.add('Oynanan hamlenin yazısı'); }
  }
  assert.ok(await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'the page itself does not scroll');
  await p.close(); console.log(`ok   ${id} ${format}: every eye hides and restores its element`);
};
await Promise.all([sweep('atfil', 'Post'), sweep('kapak', 'Story'), sweep('atfil', 'Reel'), sweep('mugla', 'Post'), sweep('sayi-2', 'Story'), sweep('mugla', 'Görsel', 'X (Twitter)'), sweep('sayi-2', 'Görsel', 'X (Twitter)'), sweep('atfil', 'Video', 'X (Twitter)')]);
console.log('     ' + [...seen].join(', '));
for (const x of ['Üst etiket', 'Başlık / metin', 'Alıntı', 'Tırnak işareti', 'Yazar satırı', 'Kaynak', 'Oyun bilgisi', 'Düğme', 'Alt metin', 'Görsel kredisi', 'Logo', 'Marka adı', 'Sağ alt yazı', 'Alt çizgi', 'Bağlantı çıkartması boşluğu', 'Kare deseni', 'Tahta harf ve rakamları', 'Son hamlenin karesi', 'Geri sayım çizgisi', 'Üst etiketin zemini', 'Yazılar', 'Yazar adları', 'Ara çizgiler', 'Kare numaraları (a1, b2…)']) assert.ok(seen.has(x), `not covered: ${x}`);
{ const p = await open('palavan'); const f = (l) => p.locator('.st-field', { has: p.locator(`label:text-is("${l}")`) });
  assert.equal(await f('Sağ alt yazı').locator('input').inputValue(), 'KAYDIR →'); await f('Sağ alt yazı').locator('input').fill('DEVAMI VAR →'); await f('Marka adı').locator('input').fill('Satranç vs. *dergisi* ve çok uzun bir marka adı denemesi');
  await p.click('.st-eye[aria-label="Logo görünsün"]'); await steady(p); if (SHOTS) { await p.$eval('.st-side', (n) => n.scrollTo(0, 700)); await p.screenshot({ path: `${SHOTS}/ui-parts.png` }); }
  await p.click('button:has-text("Alt bilgiyi tümüne uygula")'); await p.click('.st-strip > button:nth-of-type(2)'); assert.equal(await f('Sağ alt yazı').locator('input').inputValue(), 'DEVAMI VAR →'); assert.equal(await p.getAttribute('.st-eye[aria-label="Logo görünsün"]', 'aria-pressed'), 'false');
  await p.click('button:has-text("Otomatiğe dön")'); assert.match(await f('Sağ alt yazı').locator('input').inputValue(), /^2 \/ \d$/); await p.waitForTimeout(500);
  await p.reload(); await ready(p); assert.match(await p.textContent('.st-side h2'), /^2\./); await p.click('.st-strip > button:nth-of-type(1)'); assert.equal(await f('Sağ alt yazı').locator('input').inputValue(), 'DEVAMI VAR →'); assert.equal(await p.getAttribute('.st-eye[aria-label="Logo görünsün"]', 'aria-pressed'), 'false'); console.log('ok   footer texts: edit, apply to all, back to automatic, saved'); }
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
