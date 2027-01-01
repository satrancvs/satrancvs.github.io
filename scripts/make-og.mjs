#!/usr/bin/env node
// Paylaşım önizlemesi görselleri (1200 × 630, summary_large_image): yayınlanmış her yazı için public/og/<id>.jpg.
// Koyu zemin, solda köşe etiketi + başlık + yazar, sağda fotoğraf (scripts/og-images.json: yazı id -> [dosya, x, y]; yoksa yalnızca yazı).
// Fotoğraflar sitedeki gibi gri tonlu (scripts/image-color.json'dakiler renkli). Yazı tipleri Google Fonts'tan yüklenir (ağ gerekir).
// Kullanım: CHROMIUM_PATH=/opt/pw-browsers/chromium node scripts/make-og.mjs [id ...]   (id verilmezse hepsi)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { toTypography } from '../src/lib/curly.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const photos = read('scripts/og-images.json');
const colors = new Set(read('scripts/image-color.json').colors ?? []);
const only = process.argv.slice(2);
const articles = read('src/data/articles.json').filter((a) => !a.draft && !a.unlisted && (!only.length || only.includes(a.id)));

const FONTS = 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300&family=Newsreader:ital,opsz,wght@0,6..72,400;1,6..72,400&family=JetBrains+Mono:wght@500&display=swap';
const cats = (a) => (a.cats ?? (a.cat ? [a.cat] : [])).join(' · ');

function page(a) {
  const p = photos[a.id];
  const title = toTypography(a.title);
  const size = title.length > 70 ? 54 : title.length > 48 ? 62 : 72;
  const img = p && pathToFileURL(path.join(ROOT, 'public/images', p[0])).href;
  const gray = p && !colors.has(p[0]);
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#0E0C0A;color:#F1E9DC;position:relative;overflow:hidden;font-family:'Newsreader',serif}
.photo{position:absolute;right:0;top:0;width:500px;height:630px;background:url('${img ?? ''}') ${p ? `${p[1] * 100}% ${p[2] * 100}%` : ''}/cover;${gray ? 'filter:grayscale(1);' : ''}opacity:.92}
.fade{position:absolute;right:0;top:0;width:500px;height:630px;background:linear-gradient(90deg,#0E0C0A 0,rgba(14,12,10,.35) 55%,rgba(14,12,10,0) 100%)}
.text{position:absolute;left:72px;top:64px;bottom:64px;width:${p ? 590 : 1056}px;display:flex;flex-direction:column}
.cat{font:500 22px 'JetBrains Mono',monospace;letter-spacing:.2em;text-transform:uppercase;color:#C8893E}
h1{margin-top:28px;font:300 ${p ? size : size + 10}px/1.06 'Fraunces',serif;letter-spacing:-.03em;font-variation-settings:'opsz' 72}
.by{margin-top:auto;font-size:30px;color:rgba(241,233,220,.8)}
.brand{margin-top:22px;display:flex;align-items:center;gap:14px;font:500 20px 'JetBrains Mono',monospace;letter-spacing:.2em;text-transform:uppercase}
.logo{width:28px;height:28px;border:1px solid #F1E9DC;position:relative}.logo:before{content:'';position:absolute;left:0;top:0;width:13px;height:13px;background:#C8893E}.logo:after{content:'';position:absolute;right:0;bottom:0;width:13px;height:13px;background:#F1E9DC}
</style></head><body>${p ? '<div class="photo"></div><div class="fade"></div>' : ''}
<div class="text"><div class="cat">${esc(cats(a))}</div><h1>${esc(title)}</h1><div class="by">${esc(a.author)}</div><div class="brand"><span class="logo"></span>Satranç vs.</div></div></body></html>`;
}

const out = path.join(ROOT, 'public/og');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const pg = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const a of articles) {
  const file = path.join(ROOT, 'scripts/.og-tmp.html');
  fs.writeFileSync(file, page(a));
  await pg.goto(pathToFileURL(file).href, { waitUntil: 'networkidle' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(out, `${a.id}.jpg`), type: 'jpeg', quality: 86 });
  console.log(a.id);
}
fs.rmSync(path.join(ROOT, 'scripts/.og-tmp.html'), { force: true });
await browser.close();
