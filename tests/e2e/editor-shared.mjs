// Paylaşılan klasör: iki kullanıcı (iki ayrı tarayıcı bağlamı), GitHub API'si bellekte taklit edilir (gerçek depoya dokunulmaz).
import assert from 'node:assert/strict';
import { chromium } from './_auth.mjs';
const URL_ = process.env.EDITOR_URL || 'http://localhost:4173/editor/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });

// ---- sahte GitHub ----
const gh = { branch: false, files: new Map(), blobs: new Map(), n: 0, calls: [] };
const sha = (c) => { const s = 'sha' + ++gh.n; gh.blobs.set(s, c); return s; };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
async function fake(route) {
  const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname.replace('/repos/satrancvs/satrancvs.github.io', ''));
  const json = (o, status = 200) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(o) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  gh.calls.push(`${req.method()} ${p}`);
  if (p === '' || p === '/') return json({ permissions: { push: true } });
  if (p.startsWith('/git/trees/') && req.method() === 'GET') return gh.branch ? json({ tree: [...gh.files].map(([path, f]) => ({ path, type: 'blob', sha: f.sha })) }) : json({ message: 'Not Found' }, 404);
  if (p.startsWith('/git/blobs/')) return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'text/plain' }, body: gh.blobs.get(p.split('/').pop()) ?? '' });
  if (p.startsWith('/git/ref/heads/')) return gh.branch ? json({}) : json({ message: 'Not Found' }, 404);
  if (p === '/git/trees') return json({ sha: 't1' }, 201);
  if (p === '/git/commits') return json({ sha: 'c1' }, 201);
  if (p === '/git/refs') { gh.branch = true; return json({}, 201); }
  if (p.startsWith('/contents/')) {
    const path = p.slice('/contents/'.length), body = JSON.parse(req.postData() || '{}'), cur = gh.files.get(path);
    if (!gh.branch) return json({ message: 'Branch not found' }, 404);
    if (req.method() === 'PUT') {
      if (cur && body.sha !== cur.sha) return json({ message: 'sha mismatch' }, 409);
      if (!cur && body.sha) return json({ message: 'no such file' }, 422);
      const s = sha(Buffer.from(body.content, 'base64').toString('utf8')); gh.files.set(path, { sha: s });
      return json({ content: { sha: s } });
    }
    if (req.method() === 'DELETE') { if (cur && body.sha !== cur.sha) return json({ message: 'sha mismatch' }, 409); gh.files.delete(path); return json({}); }
  }
  return json({ message: 'unhandled ' + p }, 500);
}
const user = async (token) => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 850 } });
  await ctx.route('https://api.github.com/**', fake);
  if (token) await ctx.addInitScript(() => localStorage.setItem('sv-ed-gh', 'test-token'));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.errors = errors;
  page.on('dialog', (d) => d.accept(page.nextName || ''));
  await page.goto(URL_); await page.waitForSelector('.cm-content');
  return page;
};
const openTree = async (page) => { if (!(await page.$('.ed-tree'))) await page.click('.ed-rail:not(.right)'); await page.waitForSelector('.ed-tree'); };
const focusSync = (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));
const until = async (fn, what, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timeout: ' + what); await new Promise((r) => setTimeout(r, 250)); } };

// A (anahtarlı) paylaşılan klasörde yazı oluşturur
const A = await user(true);
await openTree(A);
await A.waitForSelector('.ed-row:has-text("Paylaşılan")'); console.log('ok   A: "Paylaşılan" folder is in the tree');
await A.click('.ed-row:has-text("Paylaşılan")'); await A.click('.ed-row:has-text("Paylaşılan")');   // seç (kapanır) + yeniden aç
A.nextName = 'Ortak yazı'; await A.click('.ed-tree-head button[title="Yeni yazı"]');
await A.waitForSelector('.ed-row:has-text("Ortak yazı.md")'); await A.click('.ed-backdrop', { position: { x: 900, y: 400 } });
await A.click('.cm-content'); await A.keyboard.press('Control+a'); await A.keyboard.insertText('Ortak metin birinci sürüm.');
await A.fill('.ed-doc-title', 'Ortak başlık');
await until(() => gh.files.has('editor-files/Ortak yazı.md'), 'A pushes the file');
assert.equal(gh.blobs.get(gh.files.get('editor-files/Ortak yazı.md').sha), 'Ortak metin birinci sürüm.');
console.log('ok   A: saved file reaches the shared branch (branch created on first write)');
await until(() => gh.files.has('editor-files/Ortak yazı.md.meta.json'), 'A pushes meta');
assert.match(gh.blobs.get(gh.files.get('editor-files/Ortak yazı.md.meta.json').sha), /Ortak başlık/); console.log('ok   A: title/dek (meta) travel as a sidecar file');

// B (anahtarsız) dosyayı görür ve açar
const B = await user(false);
await openTree(B);
await B.waitForSelector('.ed-row:has-text("Ortak yazı.md")', { timeout: 20000 });
await B.click('.ed-row:has-text("Ortak yazı.md")');
await until(async () => (await B.$eval('.cm-content', (e) => e.textContent)).includes('Ortak metin birinci sürüm.'), 'B sees the text');
assert.equal(await B.$eval('.ed-doc-title', (e) => e.value), 'Ortak başlık');
console.log('ok   B (no token): sees and opens the file, with its title');

// B anahtarsız değişiklik yapar: gönderilmez, durum "anahtar gerekli"
await B.click('.cm-content'); await B.keyboard.press('Control+End'); await B.keyboard.insertText(' B-nin notu.');
await until(async () => (await B.$eval('.ed-share-chip', (e) => e.textContent)).includes('anahtar gerekli'), 'B shows token needed', 15000);
assert.equal(gh.blobs.get(gh.files.get('editor-files/Ortak yazı.md').sha), 'Ortak metin birinci sürüm.'); console.log('ok   B without a token cannot write (status: anahtar gerekli), remote untouched');

// A güncelleme yapar → B, B'nin yerel değişikliği yüzünden çakışma görür; çözümü "Paylaşılanı al"
await A.click('.cm-content'); await A.keyboard.press('Control+End'); await A.keyboard.insertText(' A-nın eki.');
await until(() => gh.blobs.get(gh.files.get('editor-files/Ortak yazı.md').sha) === 'Ortak metin birinci sürüm. A-nın eki.', 'A pushes update');
await focusSync(B);
await until(async () => (await B.$eval('.ed-share-chip', (e) => e.textContent)).includes('çakışma'), 'B sees the conflict', 15000);
console.log('ok   both edited → conflict shown, nothing overwritten');
await B.click('.ed-share-chip'); await B.click('button:has-text("Paylaşılanı al")');
await until(async () => (await B.$eval('.cm-content', (e) => e.textContent)).includes('A-nın eki'), 'B takes remote');
assert.ok(!(await B.$eval('.cm-content', (e) => e.textContent)).includes('B-nin notu')); console.log('ok   "Paylaşılanı al" takes the remote text (own version goes to history)');
await B.keyboard.press('Escape');

// B temiz: A'nın yeni değişikliği çakışmasız gelir
await A.keyboard.insertText(' Üçüncü.');
await until(() => gh.blobs.get(gh.files.get('editor-files/Ortak yazı.md').sha).endsWith('Üçüncü.'), 'A pushes 3rd');
await focusSync(B);
await until(async () => (await B.$eval('.cm-content', (e) => e.textContent)).endsWith('Üçüncü.'), 'B gets the clean update', 15000);
console.log('ok   clean copy follows the other user\'s edits');

// A siler → B'den de kaybolur
await openTree(A);
await A.hover('.ed-row:has-text("Ortak yazı.md")'); await A.click('.ed-row:has-text("Ortak yazı.md") button[title="Sil"]', { force: true });
await until(() => !gh.files.has('editor-files/Ortak yazı.md'), 'A deletes remote');
await focusSync(B);
await until(async () => !(await B.$('.ed-row:has-text("Ortak yazı.md")')), 'B loses the file', 15000);
console.log('ok   deleting a shared file removes it for others too');
assert.deepEqual([...A.errors, ...B.errors], []); await browser.close(); console.log('\n8 passed');
