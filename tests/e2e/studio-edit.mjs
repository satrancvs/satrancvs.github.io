// Stüdyo: görselde tıklanan öğenin ayarı sağ panelde açılır; boş kartlarla başlama; otomatik kayıt ve kaldığı yerden devam. SHOTS=<klasör> ekran görüntüsü yazar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unzipSync } from 'fflate';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }); const errors = [];
const fresh = async (q = '', o = {}) => { const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true, ...o })).newPage(); p.on('pageerror', (e) => errors.push(String(e))); p.on('dialog', (d) => d.accept()); await p.goto(URL_ + q); if (q) await ready(p); return p; };
const ready = (p) => p.waitForFunction(() => { const c = [...document.querySelectorAll('.st canvas')]; return c.length > 1 && c.every((x) => x.dataset.ready); });
const tab = async (p, t) => { await p.click(`.st-tabs button:has-text("${t}")`); await p.waitForTimeout(250); await ready(p); };
const active = (p) => p.evaluate(() => { const l = [...document.querySelectorAll('.st-side [data-active]')]; if (l.length !== 1) return `${l.length} active`; const r = l[0].getBoundingClientRect(); const s = document.querySelector('.st-side').getBoundingClientRect(); return r.top >= s.top - 1 && r.top < Math.min(s.bottom, innerHeight) ? l[0].dataset.part : `${l[0].dataset.part} not visible`; });
/** Görseli tarar; her çerçeveye bir kez tıklar, açılan ayarları döndürür. */
const clickAll = async (p, touch) => {
  const b = await p.locator('.st-stage canvas').boundingBox(); const got = new Set(); const done = new Set();
  for (let y = 4; y < b.height; y += 11) for (let x = 8; x < b.width; x += 45) {
    await p.mouse.move(b.x + x, b.y + y); const k = await p.evaluate(() => document.querySelector('.st-hit')?.getAttribute('style') ?? ''); if (!k || done.has(k)) continue; done.add(k);
    await p.mouse.click(b.x + x, b.y + y); got.add(await active(p));
  }
  return [...got].sort();
};
const F = ['brand', 'corner', 'logo', 'rule'];
const clicks = async (id, tabs, want) => {
  const p = await fresh(`?yazi=${id}`); for (const t of tabs) await tab(p, t);
  for (const [n, parts] of Object.entries(want)) { await p.click(`.st-strip > button:nth-of-type(${n})`); await p.waitForTimeout(400); assert.deepEqual(await clickAll(p), [...F, ...parts].sort(), `${id} ${tabs} ${n}`); }
  if (SHOTS) { await p.click('.st-strip > button:nth-of-type(1)'); await p.waitForTimeout(400); const b = await p.locator('.st-stage canvas').boundingBox(); const s = b.width / (tabs[0] ? 1920 : 1080); await p.mouse.click(b.x + 120 * s, b.y + (tabs[0] ? 970 : 1240) * s); await p.screenshot({ path: `${SHOTS}/click-${id}-${tabs.join('')}.png` }); }
  await p.close(); console.log(`ok   ${id} ${tabs.join(' ') || 'Post'}: a click on any element opens its control`);
};
const reel = async () => {
  const p = await fresh('?yazi=atfil'); await tab(p, 'Reel'); await p.click('.st-strip > button:nth-of-type(3)'); await p.waitForTimeout(400); const b = await p.locator('.st-stage canvas').boundingBox(); const s = b.width / 1080;
  const box = async () => { for (let y = 300; y < 700; y += 15) { await p.mouse.move(b.x + 150 * s, b.y + y * s); await p.mouse.click(b.x + 150 * s, b.y + y * s); const a = await active(p); if (a === 'title' || a === 'moves') return a; } };
  assert.equal(await box(), 'title'); await p.$eval('.st-play input', (r) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, String(+r.value + 6)); r.dispatchEvent(new Event('input', { bubbles: true })); }); assert.equal(await box(), 'moves');
  await p.close(); console.log('ok   reel: the question and the played move have their own controls');
};
const typing = async () => { // tıkla ve yaz; panelde başka ayara geçince vurgu geçer; telefonda klavye açılmaz
  const p = await fresh('?yazi=atfil'); const b = await p.locator('.st-stage canvas').boundingBox(); const s = b.width / 1080; await p.mouse.click(b.x + 130 * s, b.y + 110 * s); assert.equal(await active(p), 'label'); await p.keyboard.press('Control+A'); await p.keyboard.type('YENİ ETİKET'); await p.waitForTimeout(400);
  assert.ok((await p.evaluate(() => localStorage.getItem('sv-studio:atfil'))).includes('YENİ ETİKET')); await p.focus('.st-side textarea'); assert.equal(await active(p), 'title'); await p.close();
  const m = await fresh('?yazi=atfil', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await m.locator('.st-stage canvas').scrollIntoViewIfNeeded(); const c = await m.locator('.st-stage canvas').boundingBox(); await m.touchscreen.tap(c.x + (118 * c.width) / 1080, c.y + (1244 * c.width) / 1080); await m.waitForTimeout(300);
  assert.equal(await active(m), 'logo'); assert.notEqual(await m.evaluate(() => document.activeElement.tagName), 'TEXTAREA'); await m.close(); console.log('ok   click, then type; tap on a phone scrolls to the control');
};
const blank = async () => {
  const p = await fresh(); await p.waitForSelector('.sg-start'); assert.ok(await p.evaluate(() => document.querySelector('.sg-lead').getBoundingClientRect().bottom < document.querySelector('.sg-start').getBoundingClientRect().bottom && document.querySelector('.sg-start').getBoundingClientRect().bottom < document.querySelector('.sg section').getBoundingClientRect().top));
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/start.png` });
  await p.click('.sg-start .main'); await ready(p); assert.match(p.url(), /\?yazi=bos-/); assert.equal(await p.$$eval('.st-strip > button', (b) => b.length), 3); if (SHOTS) await p.screenshot({ path: `${SHOTS}/blank.png` });
  // Örnek yazılar indirilen görselde yok: başlığın yeri düz zemin.
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('.st-top .main')]); assert.equal(d.suggestedFilename(), 'satrancvs-post.zip'); const z = unzipSync(new Uint8Array(fs.readFileSync(await d.path()))); const png = Buffer.from(z['satrancvs-post-02.png']).toString('base64');
  const seen = (src) => p.evaluate(async (u) => { const c = document.createElement('canvas'); const i = new Image(); i.src = u ?? document.querySelector('.st-strip > button:nth-of-type(2) canvas').toDataURL(); await i.decode(); c.width = 1080; c.height = 1350; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 1080, 1350); const v = x.getImageData(90, 60, 900, 1100).data; let n = 0; for (let k = 0; k < v.length; k += 4) if (v[k] > 40) n++; return n; }, src);
  assert.equal(await seen(`data:image/png;base64,${png}`), 0); assert.ok(await seen() > 1000, 'examples show in the preview');
  await p.click('[aria-label="Tüm yazılar"]'); await p.waitForSelector('.sg-start'); assert.equal(await p.$$eval('.sg-own li', (l) => l.length), 0, 'untouched work is not kept');
  await p.click('.sg-start .main'); await ready(p); const url = p.url(); const b = await p.locator('.st-stage canvas').boundingBox(); let hit = ''; for (let y = 0.3; y < 0.9 && hit !== 'title'; y += 0.03) { await p.mouse.click(b.x + b.width * 0.2, b.y + b.height * y); hit = await active(p); } assert.equal(hit, 'title', 'examples are clickable'); await p.keyboard.type('Sıfırdan *başlık*');
  await p.selectOption('.st-add', 'konum'); const f = (l) => p.locator('.st-field', { has: p.locator(`label:text-is("${l}")`) }); await f('Oyun ekle (PGN)').locator('textarea').fill('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'); assert.match(await p.textContent('.st-side'), /1 oyun bulundu/); assert.equal(await p.$('.st-hit'), null, 'no frame left over from the previous card'); assert.equal(await f('Oyun bilgisi').locator('textarea').inputValue(), ''); assert.match(await f('FEN').locator('input').inputValue(), /Q/);
  await p.waitForTimeout(500); assert.match(await p.textContent('.st-saved'), /Kaydedildi \d\d:\d\d/); if (SHOTS) await p.screenshot({ path: `${SHOTS}/blank-2.png` });
  await tab(p, 'X (Twitter)'); await p.waitForTimeout(400); await p.reload(); await ready(p); assert.equal(p.url(), url); assert.equal(await p.textContent('.st-tabs[aria-label="Biçim"] .on'), 'Görsel', 'opens where it was left'); await tab(p, 'Instagram'); assert.equal(await p.$$eval('.st-strip > button', (l) => l.length), 4);
  await p.click('.st-strip > button:nth-of-type(2)'); assert.match(await f('Oyun ekle (PGN)').locator('textarea').inputValue(), /Qxf7#/);
  await tab(p, 'Reel'); await p.selectOption('.st-add', 'oyun'); await p.locator('.st-side [data-part=board] select').selectOption('0'); assert.match(await p.textContent('.st-side'), /Oynanan: \d+ yarım hamle/); await p.waitForTimeout(400);
  await p.click('[aria-label="Tüm yazılar"]'); await p.waitForSelector('.sg-own li'); assert.match(await p.textContent('.sg-own'), /Sıfırdan başlık.*bugün/); await p.click('.sg-own a'); await ready(p); assert.equal(await p.textContent('.st-tabs[aria-label="Biçim"] .on'), 'Reel'); await p.click('[aria-label="Tüm yazılar"]'); await p.click('.sg-own li button'); await p.waitForFunction(() => !document.querySelector('.sg-own')); await p.close(); console.log('ok   blank cards: examples only in the preview, PGN, saved, continued, deleted');
};
const autosave = async () => {
  const p = await fresh('?yazi=atfil'); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => localStorage.getItem('sv-studio:atfil')), null, 'just looking saves nothing'); assert.equal(await p.$('.st-saved'), null);
  await p.click('.st-strip > button:nth-of-type(3)'); await p.fill('.st-side textarea', 'Yarım kalan alıntı'); await p.waitForTimeout(500); await p.goto(URL_); await p.waitForSelector('.sg-own li'); if (SHOTS) await p.screenshot({ path: `${SHOTS}/continue.png` });
  await p.click('.sg-own a'); await ready(p); assert.equal(await p.inputValue('.st-side textarea'), 'Yarım kalan alıntı', 'same slide'); await p.click('button:has-text("Yeniden üret")'); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => localStorage.getItem('sv-studio:atfil')), null); await p.goto(URL_); await p.waitForSelector('.sg-start'); assert.equal(await p.$('.sg-own'), null); await p.close(); console.log('ok   autosave: only real edits, listed on the opening screen, back to the same slide');
};
await Promise.all([
  clicks('atfil', [], { 1: ['label', 'title', 'source', 'credit', 'photo'], 3: ['label', 'title', 'source', 'quote'], 4: ['label', 'title', 'source', 'board'], 6: ['label', 'title', 'body', 'source', 'button'] }),
  clicks('sayi-2', ['Story'], { 2: ['label', 'title', 'body', 'nums', 'authors', 'sticker'] }), clicks('mugla', ['X (Twitter)'], { 1: ['label', 'title', 'source', 'motif'], 3: ['label', 'title', 'source', 'board'] }),
  reel(), typing(), blank(), autosave(),
]);
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
