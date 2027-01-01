// public/chesspublica/ (yamalı kopya) ile vendor/chesspublica-upstream/ (değiştirilmemiş kopya) arasındaki farkı
// patches/chesspublica/<dosya>.diff olarak yazar. `node scripts/chesspublica-diff.mjs` yeniden üretir,
// `--check` (pnpm test) yamalı dosya değişip diff güncellenmediyse hata verir: her yama depoda okunur durumda kalır.
// Küçültülmüş paket `;`, `{`, `}` sonrası satıra bölünerek karşılaştırılır (okunabilir diff için).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const UP = path.join(root, 'vendor/chesspublica-upstream');
const LOCAL = path.join(root, 'public/chesspublica');
const OUT = path.join(root, 'patches/chesspublica');
const FILES = ['ChessPublica.all.min.js', 'pgn-player.js', 'pgn-study.js', 'helpers.js', 'pgn.js', 'board.js', 'icons.js', 'init.js'];
const MINIFIED = new Set(['ChessPublica.all.min.js']);

const prep = (file, f) => {
  const t = fs.readFileSync(path.join(file), 'utf8');
  return MINIFIED.has(f) ? t.replace(/([;{}])/g, '$1\n') : t;
};

export function buildDiffs() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-diff-'));
  const out = {};
  for (const f of FILES) {
    const a = path.join(tmp, 'upstream', f), b = path.join(tmp, 'site', f);
    fs.mkdirSync(path.dirname(a), { recursive: true }); fs.mkdirSync(path.dirname(b), { recursive: true });
    fs.writeFileSync(a, prep(path.join(UP, f), f)); fs.writeFileSync(b, prep(path.join(LOCAL, f), f));
    const r = spawnSync('git', ['diff', '--no-index', '--no-color', '-U2', `upstream/${f}`, `site/${f}`], { cwd: tmp, encoding: 'utf8', maxBuffer: 1 << 28 });
    out[f] = r.stdout.replace(/^index .*\n/gm, '');
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const diffs = buildDiffs();
  const check = process.argv.includes('--check');
  let stale = 0;
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of FILES) {
    const file = path.join(OUT, `${f}.diff`);
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (check) { if (cur !== diffs[f]) { stale++; console.error(`güncel değil: patches/chesspublica/${f}.diff`); } }
    else if (diffs[f]) fs.writeFileSync(file, diffs[f]);
    else fs.rmSync(file, { force: true });
  }
  if (check && stale) { console.error('public/chesspublica/ değişti: `node scripts/chesspublica-diff.mjs` çalıştırıp diff\'leri commit edin.'); process.exit(1); }
}
