import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDiffs } from '../scripts/chesspublica-diff.mjs';
import fs from 'node:fs';

// public/chesspublica/ değiştirilirse patches/chesspublica/*.diff de güncellenmeli (node scripts/chesspublica-diff.mjs).
test('ChessPublica yama diff\'leri güncel', () => {
  const diffs = buildDiffs();
  for (const [f, d] of Object.entries(diffs)) {
    const file = new URL(`../patches/chesspublica/${f}.diff`, import.meta.url);
    const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    assert.equal(cur, d, `patches/chesspublica/${f}.diff güncel değil`);
  }
});
