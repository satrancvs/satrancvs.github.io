// Tarayıcı testi: Dosya → Google Docs'tan al (ağ taklit edilir). LIVE=1 ile Google'ın herkese açık örnek belgesi gerçekten çekilir. SHOTS=<klasör> ekran görüntüsü yazar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unzipSync } from 'fflate';
import { chromium } from './_auth.mjs';
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/'; const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 }, acceptDownloads: true })).newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const DOC = `<html><head><meta content="text/html; charset=UTF-8" http-equiv="content-type"><style type="text/css">ol{margin:0}.c1{font-weight:700}.c2{font-style:italic}.c3{background-color:#ffff00}.c4{margin-left:36pt}.c5{background-color:#ffffff;font-weight:400}.c6{color:inherit}.title{font-size:26pt}</style></head><body class="c5 doc-content">
<p class="c7 title" id="h.1"><span class="c5">T&uuml;rk satran&ccedil; tarihi</span></p><p class="c7 subtitle"><span>K&#305;sa bir dek</span></p><p class="c7"><span class="c5"></span></p>
<p class="c7"><span class="c6"><a class="c6" href="#h.2">B&ouml;l&uuml;m</a></span><span>&nbsp;</span><span class="c6"><a href="#h.2">2</a></span></p>
<p class="c7"><span class="c5">Bu </span><span class="c1">kal&#305;n</span><span class="c5">&nbsp;ve </span><span class="c3">vurgulu</span><span>, </span><span><a href="https://www.google.com/url?q=https://example.org/a?b%3D1&amp;sa=D&amp;source=editors&amp;ust=1&amp;usg=x">ba&#287;lant&#305;</a></span><sup><a href="#cmnt1" id="cmnt_ref1">[a]</a></sup><sup><a href="#ftnt1" id="ftnt_ref1">[1]</a></sup></p>
<h2 id="h.2"><span class="c1">B&ouml;l&uuml;m</span></h2><p class="c7"><span><img alt="Salon" src="data:image/png;base64,${PX}" title=""></span></p><p class="c4"><span class="c2">Al&#305;nt&#305;</span></p>
<ul class="c9 lst-kix_a-0 start"><li><span>bir</span></li></ul><ul class="c9 lst-kix_a-1 start"><li><span>i&ccedil;</span></li></ul><ul class="c9 lst-kix_a-0"><li><span>iki</span></li></ul>
<table><tr><td colspan="1"><p><span>A</span></p></td><td><p><span>B</span></p></td></tr><tr><td><p><span>1</span></p></td><td><p><span>2</span></p><p><span>iki</span></p></td></tr><tr><td rowspan="2"><p><span>x</span></p></td><td><p><span>3</span></p></td></tr><tr><td><p><span>4</span></p></td></tr></table>
<p><span>[Event &ldquo;Deneme&rdquo;]</span></p><p><span>[White &ldquo;Ali Kaya&rdquo;]<br>[Black &ldquo;Can Ak&rdquo;]</span></p><p><span></span></p>
<ol class="c9 lst-kix_b-0 start" start="1"><li><span class="c1">e4 e5</span></li><li><span class="c1">Nf3 </span><span>{G&uuml;zel </span><span class="c2">hamle</span><span>} Nc6 1&ndash;0</span></li></ol><p><span>Son s&ouml;z.</span></p>
<hr><div><p><a href="#ftnt_ref1" id="ftnt1">[1]</a><span>&nbsp;Dipnot metni.</span></p></div><div class="c8"><p><a href="#cmnt_ref1" id="cmnt1">[a]</a><span>gizli yorum</span></p></div></body></html>`;
const WANT = `Bu **kalın** ve ==vurgulu==, [bağlantı](https://example.org/a?b=1)<sup>1</sup>

### Bölüm

![Salon](images/turk-tarihi-taslak-1.png)

> *Alıntı*

- bir
   - iç
- iki

| A | B |
| --- | --- |
| 1 | 2<br>iki |
| x | 3 |
|  | 4 |

[Event "Deneme"]
[White "Ali Kaya"]
[Black "Can Ak"]

1. e4 e5
2. Nf3 {Güzel *hamle*} Nc6 1-0

Son söz.

***

<sup>1</sup> Dipnot metni.
`;
const ID = '1abcdefghijklmnopqrstuvwxyz0123456789ABCD'; let asked = ''; let mode = 'ok'; const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Disposition' };
if (!process.env.LIVE) await page.route('https://docs.google.com/**', (r) => { asked = r.request().url(); if (mode === 'closed') return r.abort(); if (mode === 'none') return r.fulfill({ status: 404, headers: cors, body: '' }); return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', headers: { ...cors, 'content-disposition': `attachment; filename="x.html"; filename*=UTF-8''T%C3%BCrk%20tarihi%3A%20taslak.html` }, body: DOC }); });
const open = async () => { await page.click('[role=menubar] >> text=Dosya'); await page.click('[role=menuitem]:has-text("Google Docs’tan al")'); await page.waitForSelector('input[aria-label="Google Docs bağlantısı"]'); };
const ask = async (u) => { await page.fill('input[aria-label="Google Docs bağlantısı"]', u); await page.click('[role=dialog] button:has-text("Getir")'); };
const state = () => page.evaluate(() => new Promise((ok) => { const q = indexedDB.databases ? indexedDB.databases() : Promise.resolve([]); q.then(async (dbs) => { for (const d of dbs) { const db = await new Promise((r) => { const o = indexedDB.open(d.name); o.onsuccess = () => r(o.result); }); for (const st of db.objectStoreNames) { const v = await new Promise((r) => { const g = db.transaction(st).objectStore(st).get('sv-editor-tree-v1'); g.onsuccess = () => r(g.result); g.onerror = () => r(null); }); if (v) { ok(v); return; } } } ok(null); }); }));
const file = async () => { await page.waitForTimeout(900); const s = await state(); return s.nodes.find((n) => n.id === s.openId); };
await page.goto(URL_); await page.waitForSelector('.cm-content');

if (process.env.LIVE) {
  for (const u of process.env.LIVE.split(',')) { await open(); await ask(u); await page.waitForFunction(() => document.querySelector('.ed-gd, .ed-li-err'), null, { timeout: 40000 }); const e = await page.$('.ed-li-err'); if (e) { console.log(`LIVE ${u}: ${await e.textContent()}`); await page.keyboard.press('Escape'); continue; }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/gdoc-live.png` }); console.log('LIVE', await page.textContent('.ed-gd')); await page.click('[role=dialog] button:has-text("Tamam")'); const f = await file(); console.log(f.name, JSON.stringify(f.meta), f.content.length); if (SHOTS) fs.writeFileSync(`${SHOTS}/${f.name}`, f.content); }
  await browser.close(); process.exit(0);
}
await open(); await ask('merhaba'); assert.match(await page.textContent('.ed-li-err'), /benzemiyor/); mode = 'closed'; await ask(`https://docs.google.com/document/d/${ID}/edit`); await page.waitForFunction(() => /Bağlantıya sahip olan herkes/.test(document.querySelector('.ed-li-err')?.textContent)); mode = 'none'; await ask(`https://docs.google.com/document/d/${ID}/edit`); await page.waitForFunction(() => /Böyle bir belge yok/.test(document.querySelector('.ed-li-err')?.textContent)); console.log('ok   wrong link, private and missing documents are explained');
mode = 'ok'; await ask(`https://docs.google.com/document/d/${ID}/edit?tab=t.0`); await page.waitForSelector('.ed-gd'); assert.ok(asked.endsWith(`/document/d/${ID}/export?format=html&tab=t.0`)); const note = await page.textContent('.ed-gd'); for (const x of [/1 oyun bulundu/, /1 fotoğrafın yeri/, /1 yorum alınmadı/, /içindekiler listesi alınmadı/]) assert.match(note, x); if (SHOTS) await page.screenshot({ path: `${SHOTS}/gdoc-done.png` });
const [d] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Fotoğrafları indir")')]); const z = unzipSync(new Uint8Array(fs.readFileSync(await d.path()))); assert.deepEqual(Object.keys(z), ['turk-tarihi-taslak-1.png']); assert.equal(Buffer.from(z['turk-tarihi-taslak-1.png']).toString('base64'), PX); await page.click('[role=dialog] button:has-text("Tamam")');
const f = await file(); assert.equal(f.content, WANT); assert.equal(f.name, 'Türk tarihi taslak.md'); assert.deepEqual([f.meta.title, f.meta.dek], ['Türk satranç tarihi', 'Kısa bir dek']); console.log('ok   text, title, dek, game, photo, footnote; the comment stays out');
if (SHOTS) { await page.click('.ed-rail.right'); await page.waitForTimeout(3500); await page.screenshot({ path: `${SHOTS}/gdoc-text.png` }); }
await open(); await ask(`https://docs.google.com/document/d/${ID}/edit`); await page.waitForSelector('.ed-gd'); await page.keyboard.press('Escape'); assert.equal((await file()).name, 'Türk tarihi taslak (2).md'); assert.equal((await state()).nodes.filter((n) => n.name.startsWith('Türk tarihi')).length, 2); console.log('ok   importing again adds a second copy, nothing is overwritten');
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
