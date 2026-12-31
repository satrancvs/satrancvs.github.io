// Ribbon: anlamsız/yinelenen düğme kalmadı; [D]/[P] yalnızca oyun yorumunda etkin.
import assert from 'node:assert/strict';
import { chromium } from './_auth.mjs';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 800 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(process.env.EDITOR_URL || 'http://localhost:4173/editor/');
await page.waitForSelector('.cm-content');
await page.click('.cm-content'); await page.keyboard.press('Control+a');
await page.keyboard.insertText('Düz paragraf.\n\n[Event "x"]\n[White "A"]\n[Black "B"]\n[Result "*"]\n\n1. e4 { yorum burada } e5 *\n');
const goTo = async (t, off = 0) => { await page.click('.cm-content'); await page.keyboard.press('Control+Home'); await page.keyboard.press('Control+f'); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); for (let i = 0; i < off; i++) await page.keyboard.press('ArrowRight'); };
await page.click('.rt >> text=Satranç');
const labels = await page.$$eval('.rbody .rb', (b) => b.map((x) => x.textContent.trim()));
assert.ok(!labels.includes('Üst yarı'), 'Üst yarı duruyor');
assert.equal(new Set(labels).size, labels.length, 'yinelenen etiket: ' + labels);
const dis = () => page.$$eval('.rbody .rb', (b) => Object.fromEntries(b.filter((x) => /^\[[DP]\]/.test(x.textContent.trim())).map((x) => [x.textContent.trim(), x.disabled])));
await goTo('Düz paragraf');
assert.deepEqual(Object.values(await dis()), [true, true]); console.log('ok   [D]/[P] disabled outside a comment');
await goTo('yorum', 2);
assert.deepEqual(Object.values(await dis()), [false, false]); console.log('ok   [D]/[P] enabled inside a game comment');
await page.click('.rt >> text=Görünüm');
assert.ok(!(await page.$$eval('.rbody .rb', (b) => b.map((x) => x.textContent))).some((t) => t.includes('Siteye aktar'))); console.log('ok   no stray export button in Görünüm');
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
assert.deepEqual(await page.$$eval('.ed-menubar > button', (b) => b.map((x) => x.textContent)), ['Dosya', 'Yardım']);
const pressed = (l) => page.$eval(`.rbody .rb:has-text("${l}")`, (b) => b.getAttribute('aria-pressed'));
for (const l of ['İmleci izle', 'Yazım denetimi']) { const was = await pressed(l); await page.click(`.rbody >> text=${l}`); assert.notEqual(await pressed(l), was); }
await page.click('.rt >> text=Giriş'); await page.click('.rbody >> text=Bul ve değiştir'); await page.waitForSelector('.cm-search');
console.log('ok   menus do not repeat the ribbon; settings and search live in the ribbon');
// hiçbir komut iki sekmede (ya da hem menüde hem şeritte) durmaz
await page.keyboard.press('Escape');
const all = [];
for (const t of ['Giriş', 'Ekle', 'Satranç', 'Görünüm']) {
  await page.click(`.rt >> text=${t}`);
  all.push(...await page.$$eval('.rbody .rb', (b) => b.map((x) => x.textContent.trim())));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', `-${t}.png`), clip: { x: 0, y: 0, width: 1500, height: 190 } });
}
for (const m of ['Dosya', 'Yardım']) {
  await page.click(`.ed-menubar >> text=${m}`); await page.waitForSelector('[role=menuitem]');
  all.push(...await page.$$eval('[role=menu] [role=menuitem]', (b) => b.map((x) => x.textContent.trim())));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', `-${m}.png`), clip: { x: 0, y: 0, width: 420, height: 420 } });
  await page.keyboard.press('Escape'); await page.waitForSelector('[role=menu]', { state: 'detached' });
}
assert.equal(new Set(all).size, all.length, 'yinelenen komut: ' + all.filter((x, i) => all.indexOf(x) !== i)); assert.ok(!all.includes('Şiir') && !all.includes('Fotoğraf sırası')); console.log(`ok   ${all.length} commands, none repeated`);

// yeni bloklar önizlemede gerçekten çizilir
await page.click('.cm-content'); await page.keyboard.press('Control+a'); await page.keyboard.insertText('Giriş paragrafı.');
page.on('dialog', (d) => d.accept('https://www.youtube.com/watch?v=ck6lcXo7vMA&t=1m5s'));
for (const [t, ls] of [['Ekle', ['YouTube videosu', 'Tablo', 'Ayırıcı çizgi']], ['Satranç', ['Diyagram sırası']]]) for (const l of ls) { await page.click(`.rt >> text=${t}`); await page.click(`.rbody >> text=${l}`); }
await page.click('.rt >> text=Görünüm'); if (!(await page.$('.ed-preview'))) await page.click('.rbody >> text=Önizleme');
assert.deepEqual((await page.$$eval('.ed-rtabs button:not([aria-label])', (b) => b.map((x) => x.textContent.replace(/ \(\d+\)$/, '')))).filter((t) => /\p{L}/u.test(t)), ['Önizleme', 'Anahat', 'Tahta', 'Yorumlar', 'Sorunlar']); console.log('ok   right panel tab order');
const fr = page.frameLocator('iframe[src*="preview"]');
for (const q of ['iframe[src*="ck6lcXo7vMA?start=65"]', '.art-table', '.art-hr', '.art-fen-row']) { await fr.locator(q).first().waitFor({ state: 'attached', timeout: 15000 }); }
console.log('ok   every new block renders in the preview');
if (process.env.SHOT) { await fr.locator('.art-table').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOT.replace('.png', '-blok.png') }); }
// seçili metin alıntıya çevrilir
await page.click('.cm-content'); await page.keyboard.press('Control+a'); await page.keyboard.insertText('Seçili cümle.'); await page.keyboard.press('Control+a');
await page.click('.rt >> text=Ekle'); await page.click('.rbody >> text=Alıntı');
assert.equal((await page.$eval('.cm-content', (e) => e.innerText)).trim(), '> Seçili cümle.'); console.log('ok   Alıntı converts the selection');
assert.deepEqual(errors, []);
await browser.close();
