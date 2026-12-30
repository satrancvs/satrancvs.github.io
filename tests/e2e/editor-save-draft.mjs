// Taslak kaydet: GitHub API'si bellekte taklit edilir (gerçek depoya ve siteye dokunulmaz). SHOTS=<klasör> ekran görüntüsü yazar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from './_auth.mjs';
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/'; const { SHOTS } = process.env;
const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const PH = 'src/content/buyuk-philidor.md', JS = 'src/data/articles.json', NEW = 'src/content/yeni-taslagim.md';
const gh = { head: 'c0', files: { [PH]: read(PH), [JS]: read(JS) }, trees: {}, commits: { c0: { tree: 't0' } }, writes: [], auth: [], run: 'queued', race: false, deny: false };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
async function fake(route) {
  const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname.replace('/repos/satrancvs/satrancvs.github.io', '')), m = req.method();
  const json = (o, status = 200) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(o) });
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const body = m === 'GET' ? null : JSON.parse(req.postData());
  if (m !== 'GET') gh.writes.push(`${m} ${p}`);
  if (p === '/git/ref/heads/main') return json({ object: { sha: gh.head } });
  if (p.startsWith('/contents/')) { assert.equal(u.searchParams.get('ref'), gh.head); if (!(p.slice(10) in gh.files)) return json({ message: 'Not Found' }, 404); return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8' }, body: gh.files[p.slice(10)] }); }
  if (m === 'GET' && p.startsWith('/git/commits/')) return json({ tree: { sha: gh.commits[p.split('/').pop()].tree } });
  if (p === '/actions/runs') { gh.auth.push(req.headers().authorization); return json({ workflow_runs: [{ name: 'Deploy', status: gh.run === 'queued' ? 'queued' : 'completed', conclusion: gh.run === 'queued' ? null : gh.run }] }); }
  if (m === 'POST' && p === '/git/trees') { if (gh.deny) return json({ message: 'Resource not accessible' }, 403); assert.equal(body.base_tree, gh.commits[gh.head].tree); const s = 't' + gh.writes.length; gh.trees[s] = body.tree; return json({ sha: s }, 201); }
  if (m === 'POST' && p === '/git/commits') { assert.deepEqual(body.parents, [gh.head]); const s = 'c' + gh.writes.length; gh.commits[s] = body; return json({ sha: s }, 201); }
  if (m === 'PATCH' && p === '/git/refs/heads/main') {
    assert.equal(body.force, false);
    if (gh.race) { gh.race = false; return json({ message: 'Update is not a fast forward' }, 422); }
    gh.head = body.sha; for (const f of gh.trees[gh.commits[body.sha].tree]) gh.files[f.path] = f.content;
    return json({});
  }
  return json({ message: 'Not Found' }, 404);
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 } })).newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.route('https://api.github.com/**', fake); await page.goto(URL_); await page.waitForSelector('.cm-content'); await page.evaluate(() => localStorage.setItem('sv-ed-gh', 'test-token'));
const D = '.ed-pub', BTN = '.ed-export.draft', GO = `${D} button:text-is("Taslağı kaydet")`; const text = async (t) => { await page.click('.cm-content'); await page.keyboard.press('Control+a'); await page.keyboard.insertText(t); await page.waitForTimeout(300); };
const open = async () => { await page.click(BTN); await page.waitForSelector(D); }; const close = async () => { await page.click(`${D} .ed-btn.ghost`); await page.waitForSelector(D, { state: 'detached' }); };
const entries = () => JSON.parse(gh.files[JS]); const was = JSON.parse(read(JS));

// yeni yazı → yeni taslak
await text('İlk paragraf.\n\n![x](images/henuz-yok.jpg "a")\n'); await page.fill('.ed-doc-title', 'Yeni taslağım'); await open(); await page.waitForSelector(`${D} >> text=Boş bırakılan alanları doldurun: Yazar, Köşe, Dönem`); assert.equal(await page.$(GO), null); await close(); console.log('ok   missing fields are named');
await page.fill('input[placeholder^="Yazar"]', 'Ali Kaya'); await page.fill('input[placeholder^="Dönem"]', 'Ocak-Şubat-Mart 2027'); await page.click('text=Diğer bilgiler…'); const cat = page.locator('[role=dialog]').getByLabel('Köşe'); if (await cat.evaluate((e) => e.tagName) === 'SELECT') await cat.selectOption('Satranç tarihi'); else await cat.fill('Satranç tarihi'); await page.keyboard.press('Escape'); await page.waitForSelector('[role=dialog]', { state: 'detached' });
await open(); await page.waitForSelector(GO); const t = await page.textContent(D); for (const x of ['satrancvs.com/taslak/yeni-taslagim', '1 fotoğraf sitede yok', 'yayına alınmaz', 'Ocak–Şubat–Mart 2027']) assert.ok(t.includes(x), x); if (SHOTS) await page.screenshot({ path: `${SHOTS}/draft-new.png` });
await page.click(GO); await page.waitForSelector(`${D} >> text=siteye konuyor`); assert.equal(gh.files[NEW], 'İlk paragraf.\n\n![x](images/henuz-yok.jpg "a")\n');
const now = entries(); assert.deepEqual(now.pop(), { id: 'yeni-taslagim', slug: 'taslak/yeni-taslagim', unlisted: true, title: 'Yeni taslağım', author: 'Ali Kaya', cat: 'Satranç tarihi', date: 'Ocak–Şubat–Mart 2027' }); assert.deepEqual(now, was); assert.match(gh.commits[gh.head].message, /^Taslak eklendi: Yeni taslağım/); console.log('ok   a new article is saved as an unlisted draft in one commit');
gh.run = 'success'; await page.waitForSelector(`${D} a[href="https://satrancvs.com/taslak/yeni-taslagim/"]`, { timeout: 30000 }); if (SHOTS) await page.screenshot({ path: `${SHOTS}/draft-done.png` }); await close(); assert.ok(await page.isDisabled('.ed-export.pub')); console.log('ok   the address is shown when it is up; it is not published');
// aynı yazı ikinci kez: günceller, çoğaltmaz (sayfa yenilendikten sonra da)
await page.waitForTimeout(1200); await page.reload(); await page.waitForSelector('.cm-content'); await text('Değişen paragraf.\n'); await open(); await page.waitForSelector(GO); assert.ok((await page.textContent(D)).includes('Sitedeki taslak güncellenir')); await page.click(GO); await page.waitForFunction(() => !document.querySelector('.ed-pub button:disabled')); await page.waitForSelector(`${D} >> text=siteye konuyor`);
assert.equal(gh.files[NEW], 'Değişen paragraf.\n'); assert.equal(entries().length, was.length + 1); assert.match(gh.commits[gh.head].message, /^Taslak güncellendi/); await close(); console.log('ok   saving again updates the same draft');
// oyun hatası durdurur
await text('[Event "x"]\n[White "A"]\n[Black "B"]\n[Result "*"]\n\n1. e4 e5 2. Ke3 *\n'); await open(); await page.waitForSelector(`${D} >> text=Önce düzeltilmesi gerekenler`); assert.ok(await page.isDisabled(GO)); await close(); console.log('ok   an illegal move blocks saving');
// sitedeki taslağın kopyası
await page.click('.ed-rail:not(.right)'); await page.click('.ed-draft:has-text("Philidor")'); await page.waitForFunction(() => document.querySelector('.ed-doc-title')?.value.includes('Philidor')); await page.fill('.ed-doc-dek', 'Yeni dek.'); await open(); await page.waitForSelector(GO); if (SHOTS) await page.screenshot({ path: `${SHOTS}/draft-old.png` }); await page.click(GO); await page.waitForSelector(`${D} >> text=siteye konuyor`);
const p = entries().find((a) => a.id === 'philidor'); assert.deepEqual(p, { ...was.find((a) => a.id === 'philidor'), dek: 'Yeni dek.' }); assert.equal(gh.files[PH], read(PH)); await close(); console.log('ok   a site draft is updated and stays unlisted');
// yayındaki yazı
await page.click('.ed-rail:not(.right)'); await page.click('.ed-published .ed-draft:has-text("Mar del Plata")'); await page.waitForFunction(() => document.querySelector('.ed-doc-title')?.value.startsWith('Mar del Plata')); assert.ok(await page.isDisabled(BTN)); assert.ok(await page.isEnabled('.ed-export.pub')); console.log('ok   a published article cannot be saved as a draft');
assert.deepEqual(errors, []); await browser.close(); console.log('passed');
