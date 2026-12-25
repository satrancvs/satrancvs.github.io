// Tarayıcı testi: Lichess'ten al (ağ taklit edilir), Lichess'te aç bağlantıları, Anahat, yazım denetimi.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 800 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
let pass = 0; const ok = (n) => { pass++; console.log('ok   ' + n); };

const PGN = `[Event "Rated Blitz game"]
[Site "https://lichess.org/AbCd1234"]
[Round "?"]
[White "alice"]
[Black "bob"]
[Result "1-0"]
[UTCDate "2024.01.02"]

1. e4 { [%clk 0:03:00] } e5 { [%clk 0:02:59] } 2. Nf3 { Güzel. [%clk 0:02:50] } Nc6 3. Bb5 1-0
`;
let asked = '';
await page.route('https://lichess.org/**', (r) => { asked = r.request().url(); r.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: { 'access-control-allow-origin': '*' }, body: PGN }); });

await page.goto(URL_);
await page.waitForSelector('.cm-content'); await page.click('.ed-rail.right');
await page.click('.cm-content'); await page.keyboard.press('Control+a');
await page.keyboard.insertText('# Ana Başlık\n\nGiriş paragrafı burada.\n\n### Alt Bölüm\n\nBaşka bir paragraf.\n\n');

// 1) Lichess'ten al
await page.click('text=Ekle'); await page.click('text=PGN yapıştır / Lichess’ten al…');
await page.fill('input[aria-label="Lichess bağlantısı"]', 'merhaba');
await page.click('button:has-text("Getir")');
await page.waitForSelector('.ed-li-err');
ok('bad link → clear error: ' + (await page.textContent('.ed-li-err')));
await page.fill('input[aria-label="Lichess bağlantısı"]', 'https://lichess.org/AbCd1234/black');
await page.click('button:has-text("Getir")');
await page.waitForFunction(() => document.querySelector('textarea.ed-pgn').value.includes('[Event'));
assert.match(asked, /game\/export\/AbCd1234/);
const got = await page.inputValue('textarea.ed-pgn');
assert.ok(!/%clk|UTCDate|Round "\?"/.test(got), got);
assert.ok(got.includes('{ Güzel. }'));
ok('Lichess game fetched and cleaned');
await page.click('[role=dialog] button:has-text("Ekle")');
await page.waitForTimeout(900);
const text = await page.evaluate(() => document.querySelector('.cm-content').innerText);
assert.ok(text.includes('alice') && text.includes('3. Bb5'));
ok('inserted into the document');

// 2) Lichess'te aç bağlantıları (Tahta sekmesi, imleç oyunda)
await page.keyboard.press('Control+Home'); await page.keyboard.press('Control+f'); await page.keyboard.type('Nf3'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
await page.click('.ed-rtabs >> text=Tahta');
const hrefs = await page.$$eval('a.ed-li', (a) => a.map((x) => x.getAttribute('href')));
assert.ok(hrefs.some((h) => h.startsWith('https://lichess.org/analysis/rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR_w_KQkq_-_0_1')), JSON.stringify(hrefs));
assert.ok(hrefs.includes('https://lichess.org/paste'));
ok('Lichess links on the board tab: ' + hrefs.length);

// 3) Anahat
await page.click('.ed-rtabs >> text=Anahat');
const items = await page.$$eval('.ed-outline button', (b) => b.map((x) => x.textContent.trim()));
assert.deepEqual(items, ['Ana Başlık', 'Alt Bölüm', '♞ alice – bob']);
ok('outline: ' + JSON.stringify(items));
await page.click('.ed-outline button:has-text("Alt Bölüm")');
await page.waitForTimeout(300);
const cur = await page.$eval('.ed-outline button.cur', (b) => b.textContent.trim());
assert.equal(cur, 'Alt Bölüm');
ok('outline click jumps; current section highlighted');

// 4) Yazım denetimi anahtarı
const attr = () => page.$eval('.cm-content', (e) => [e.getAttribute('spellcheck'), e.getAttribute('lang')].join('/'));
assert.equal(await attr(), 'false/tr');
await page.click('text=Görünüm'); await page.click('text=Yazım denetimi (Türkçe)'); await page.keyboard.press('Escape');
assert.equal(await attr(), 'true/tr');
ok('spellcheck toggle (off by default, lang=tr)');

assert.deepEqual(errors, []);
console.log(`\n${pass} passed`);
await browser.close();
