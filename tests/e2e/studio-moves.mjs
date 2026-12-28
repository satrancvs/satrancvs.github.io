// Stüdyo: “Oynayan tahta” sahnesi: ilk/son hamle seçimi, hamle metni, tahtada oynama, geri alma, süreler. SHOTS=<klasör> ekran görüntüsü yazar.
import assert from 'node:assert/strict';
import { chromium } from './_auth.mjs';
const URL_ = process.env.STUDIO_URL || 'http://localhost:4173/studyo/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }); const errors = [];
const open = async (id, o = {}) => { const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...o })).newPage(); p.on('pageerror', (e) => errors.push(String(e))); await p.goto(`${URL_}?yazi=${id}`); await p.click('.st-tabs button:has-text("Reel")'); await p.waitForTimeout(400); return p; };
const scene = (p) => p.evaluate((id) => { const s = JSON.parse(localStorage.getItem(`sv-studio:${id}`)).sets.reel.find((x) => x.kind === 'oyun'); return { ...s, moves: s.line.slice(1).map((m) => m.san) }; }, new URL(p.url()).searchParams.get('yazi'));
const wait = (p) => p.waitForTimeout(450); const text = (p) => p.locator('.st-moves textarea'); const sq = (p, s) => p.locator('.st-moves .ed-sq').nth((8 - +s[1]) * 8 + 'abcdefgh'.indexOf(s[0]));
const pixels = (p) => p.$eval('.st-stage canvas', (c) => c.toDataURL().length + c.toDataURL().slice(20000, 90000));

const article = async () => {
  const p = await open('atfil'); await p.click('.st-strip > button:nth-of-type(3)'); await wait(p); const from = p.getByLabel('İlk hamle', { exact: true }); const to = p.getByLabel('Son hamle', { exact: true }); const f0 = +(await from.inputValue()); const l0 = +(await to.inputValue()); assert.ok(f0 >= 1 && l0 >= f0);
  if (SHOTS) { await p.locator('.st-moves').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/moves.png` }); }
  await from.selectOption(String(f0 + 1)); await wait(p); assert.equal(await to.inputValue(), String(l0), 'the end stays'); let s = await scene(p); assert.equal(s.moves.length, l0 - f0); assert.match(s.title, s.fen.includes(' b ') ? /^Siyah/ : /^Beyaz/);
  await to.selectOption(String(f0 + 3)); await wait(p); s = await scene(p); assert.equal(s.moves.length, 3); assert.equal(await p.$$eval('.st-chips button', (b) => b.length), 4);
  await p.click('[aria-label="Son hamle: bir ileri"]'); await wait(p); assert.equal((await scene(p)).moves.length, 4); await p.click('[aria-label="Hamle değişikliğini geri al"]'); await wait(p); assert.equal((await scene(p)).moves.length, 3);
  // Hamle düğmesi önizlemeyi o hamleye götürür.
  const q = await pixels(p); await p.click('.st-chips button:nth-of-type(3)'); await wait(p); assert.notEqual(await pixels(p), q); assert.equal(await p.getAttribute('.st-chips button:nth-of-type(3)', 'aria-pressed'), 'true');
  await p.getByRole('button', { name: 'Son hamleyi sil' }).click(); await wait(p); assert.equal((await scene(p)).moves.length, 2);
  const before = (await scene(p)).line[1].fen; await p.click('.st-chips button:nth-of-type(2)'); await p.getByRole('button', { name: 'Soruyu buradan başlat' }).click(); await wait(p); s = await scene(p); assert.equal(s.fen, before); assert.equal(s.moves.length, 1);
  await p.close(); console.log('ok   article game: first and last move, step, undo, seek, delete, start here');
};
const own = async () => {
  const p = await open('bos-test'); await p.selectOption('.st-add', 'oyun'); await wait(p); const t = text(p); await t.fill('1. e4 e5 2. Nf3! Nc6 3. Bb5'); await wait(p); let s = await scene(p); assert.deepEqual(s.moves, ['1. e4', '1... e5', '2. Nf3!', '2... Nc6', '3. Bb5']);
  await t.fill('1. e4 e5 2. Nf3! Nc6 3. Bb5 Qx'); await wait(p); assert.match(await p.textContent('.st-moves small'), /“Qx” oynanamıyor \(3\. hamle, Siyah\)/); assert.match(await t.inputValue(), /Qx$/, 'what is being typed stays'); assert.equal((await scene(p)).moves.length, 5);
  // Harf harf yazma: imleç ve metin bozulmaz.
  await t.fill(''); await t.pressSequentially('1. d4 d5 2. c4 e6', { delay: 15 }); await wait(p); assert.equal(await t.inputValue(), '1. d4 d5 2. c4 e6'); assert.equal((await scene(p)).moves.length, 4);
  // Tahtada: sonuna hamle ekle, ortada başka hamle yap.
  await p.click('.st-chips button:last-of-type'); await sq(p, 'b1').click(); await sq(p, 'c3').click(); await wait(p); assert.equal(await t.inputValue(), '1. d4 d5 2. c4 e6 3. Nc3'); if (SHOTS) await p.screenshot({ path: `${SHOTS}/moves-own.png` });
  await p.click('.st-chips button:nth-of-type(3)'); await sq(p, 'g1').click(); await sq(p, 'f3').click(); await wait(p); assert.equal(await t.inputValue(), '1. d4 d5 2. Nf3'); await p.click('[aria-label="Hamle değişikliğini geri al"]'); await wait(p); assert.equal(await t.inputValue(), '1. d4 d5 2. c4 e6 3. Nc3');
  const total = async () => (await scene(p)).hold; await p.locator('.st-range', { hasText: 'Sonda bekleme' }).locator('input').fill('4'); await wait(p); assert.equal(await total(), 4); assert.match(await p.textContent('.st-side'), /Oynanan: 5 yarım hamle/);
  const fen = p.getByLabel('Başlangıç konumu (FEN)'); await fen.fill('bozuk'); await wait(p); assert.match(await p.textContent('.st-side'), /Bu konum geçerli değil/); await fen.fill('7k/P7/8/8/8/8/8/K7 w - - 0 9'); await wait(p); await sq(p, 'a7').click(); await sq(p, 'a8').click(); await p.click('.ed-promo button:nth-of-type(4)'); await wait(p); assert.deepEqual((await scene(p)).moves, ['9. a8=N']);
  await p.click('[aria-label="Hamle değişikliğini geri al"]'); await p.click('[aria-label="Hamle değişikliğini geri al"]'); await wait(p); assert.equal(await t.inputValue(), '1. d4 d5 2. c4 e6 3. Nc3', 'undo brings back the line lost with the FEN');
  await p.reload(); await wait(p); assert.equal((await scene(p)).moves.length, 5); await p.close(); console.log('ok   own moves: typing, errors, board, promotion, undo, end pause, saved');
};
const phone = async () => { const p = await open('atfil', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await p.click('.st-strip > button:nth-of-type(3)'); await wait(p); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); const b = await p.locator('.st-moves .ed-board').boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 390 && Math.abs(b.width - b.height) < 6); await p.close(); console.log('ok   fits a phone'); };
await Promise.all([article(), own(), phone()]); assert.deepEqual(errors, []); await browser.close(); console.log('passed');
