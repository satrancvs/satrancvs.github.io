// Sitede yayınla: GitHub API'si bellekte taklit edilir (gerçek depoya ve siteye dokunulmaz).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from './_auth.mjs';
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/';
const read = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const MD = 'src/content/mar-del-plata-1982.md', JS = 'src/data/articles.json';
const gh = { head: 'c0', files: { [MD]: read(MD), [JS]: read(JS) }, trees: {}, commits: { c0: { tree: 't0' } }, writes: [], auth: [], run: 'queued', race: false, deny: false };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
async function fake(route) {
  const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname.replace('/repos/satrancvs/satrancvs.github.io', '')), m = req.method();
  const json = (o, status = 200) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(o) });
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const body = m === 'GET' ? null : JSON.parse(req.postData());
  if (m !== 'GET') gh.writes.push(`${m} ${p}`);
  if (p === '/git/ref/heads/main') return json({ object: { sha: gh.head } });
  if (p.startsWith('/contents/')) { assert.equal(u.searchParams.get('ref'), gh.head); return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8' }, body: gh.files[p.slice(10)] }); }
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
const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 }, permissions: ['clipboard-read', 'clipboard-write'] })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.route('https://api.github.com/**', fake);
await page.goto(URL_); await page.waitForSelector('.cm-content');
assert.ok(await page.isDisabled('.ed-export.pub')); console.log('ok   an ordinary local file cannot be published');
await page.click('.ed-rail:not(.right)'); await page.click('.ed-published .ed-draft:has-text("Mar del Plata")');
await page.waitForFunction(() => document.querySelector('.ed-doc-title')?.value.startsWith('Mar del Plata'));
const D = '.ed-pub', GO = `${D} button:text-is("Yayınla")`, ASK = '.ed-ask';
const go = async () => { await page.click(GO); await page.click(`${ASK} >> text=Evet, yayınla`); await page.waitForSelector(ASK, { state: 'detached' }); };
const openPub = async () => { await page.click('.ed-export.pub'); await page.waitForSelector(D); };
const close = async () => { await page.click(`${D} .ed-btn.ghost`); await page.waitForSelector(D, { state: 'detached' }); };
const type = async (t) => { await page.waitForTimeout(300); await page.click('.cm-content'); await page.waitForTimeout(200); await page.keyboard.press('Control+End'); await page.waitForTimeout(200); await page.keyboard.press('Control+End'); await page.evaluate((x) => navigator.clipboard.writeText(x), t); await page.keyboard.press('Control+v'); await page.waitForTimeout(200); };
const undo = async () => { await page.waitForTimeout(300); await page.click('.cm-content'); await page.keyboard.press('Control+z'); await page.waitForTimeout(200); };
await page.waitForTimeout(1500); assert.match(await page.textContent('.ed-status'), /0 hata/); // sitede izinli notlar hata sayılmaz
await openPub(); await page.waitForSelector(`${D} >> text=Anahtar gir`); assert.equal(await page.$(GO), null); await close();
console.log('ok   without a key nothing can be sent');
await page.evaluate(() => localStorage.setItem('sv-ed-gh', 'test-token'));
await openPub(); await page.waitForSelector(`${D} >> text=Yayınlanacak bir değişiklik yok`); await close(); console.log('ok   an untouched copy has nothing to publish');

await type('\n\n[Event "x"]\n[White "A"]\n[Black "B"]\n[Result "*"]\n\n1. e4 e5 2. Ke3 *\n');
await openPub(); await page.waitForSelector(`${D} >> text=Önce düzeltilmesi gerekenler`); assert.ok(await page.isDisabled(GO)); await close(); await undo();
console.log('ok   an illegal move blocks publishing');

const TXT = '\n\nEditörden eklenen ı ğ ş paragraf.\n';
await type(TXT); await page.fill('.ed-doc-dek', 'Yeni dek cümlesi.');
await openPub(); await page.waitForSelector(GO);
assert.match(await page.$eval(`${D} .ed-diff ins`, (e) => e.textContent), /Yeni|dek/); assert.ok((await page.textContent(D)).includes('Editörden eklenen ı ğ ş paragraf.'));
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
{ // son onay: Vazgeç hiçbir şey göndermez
  const h = gh.head; await page.click(GO); await page.waitForSelector(`${ASK} >> text=Sitede yayınlanacak, emin misiniz?`);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Vazgeç'); await page.waitForTimeout(400);
  if (process.env.SHOT3) await page.screenshot({ path: process.env.SHOT3 });
  await page.click(`${ASK} >> text=Vazgeç`); await page.waitForSelector(ASK, { state: 'detached' });
  await page.click(GO); await page.waitForSelector(ASK); await page.keyboard.press('Escape'); await page.waitForSelector(ASK, { state: 'detached' });
  await page.waitForTimeout(500); assert.equal(gh.head, h); assert.ok(await page.isEnabled(GO)); console.log('ok   a last confirmation is asked; cancelling sends nothing');
}
gh.deny = true; await go(); await page.waitForSelector(`${D} >> text=yazma izni yok`); gh.deny = false; console.log('ok   a key without write access gives a clear message');
gh.race = true; const before = gh.head; await go(); await page.waitForSelector(`${D} >> text=Bu arada site değişti`); assert.equal(gh.head, before); console.log('ok   if main moves meanwhile nothing is overwritten');
await page.waitForSelector(GO); await go(); await page.waitForSelector(`${D} >> text=yayına alınıyor`);
assert.equal(gh.files[MD], read(MD) + TXT);
const was = JSON.parse(read(JS)), now = JSON.parse(gh.files[JS]); was.find((a) => a.id === 'kapak').excerpt = 'Yeni dek cümlesi.'; assert.deepEqual(now, was);
assert.equal(gh.files[JS].split('\n').filter((l, i) => l !== read(JS).split('\n')[i]).length, 1);
assert.match(gh.commits[gh.head].message, /^Yazı güncellendi: Mar del Plata/); console.log('ok   text and dek go out in one commit, nothing else changes');
gh.run = 'success'; await page.waitForSelector(`${D} >> text=Yayında.`, { timeout: 30000 }); assert.ok(gh.auth.length && gh.auth.every((a) => !a)); await close(); console.log('ok   deploy status is followed (without the key)');

// başkası sitede değiştirdi, burada da değişti → açık onay istenir
gh.files[MD] = gh.files[MD].replace('Editörden eklenen', 'Sitede düzeltilen'); await type('Son cümle.\n');
await openPub(); await page.waitForSelector(`${D} >> text=sitede de değişmiş`); assert.ok(await page.isDisabled(GO));
if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
await page.check(`${D} input[type=checkbox]`); assert.ok(await page.isEnabled(GO)); await close(); console.log('ok   a change made on the site meanwhile needs explicit consent');
await page.waitForTimeout(1200); await page.reload(); await page.waitForSelector('.cm-content'); await openPub(); await page.waitForSelector(`${D} >> text=sitede de değişmiş`); console.log('ok   the base survives a reload');
assert.deepEqual(errors, []); await browser.close(); console.log('\n11 passed');
