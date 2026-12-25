// Editörün Tahta sekmesi hamle metnini ağaca çevirip yeniden yazar (src/editor/pgn-tree.ts).
// Bu yazma işlemi hiçbir hamleyi, yorumu (karakteri karakterine), varyantı ya da işareti kaybetmemeli.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseMovetext, writeMovetext } from '../src/editor/pgn-tree.ts';
import { chunksWithPos, tagValue } from '../src/editor/doc-chunks.ts';

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith('.md') ? [join(d, f)] : []));

/** Hamle metnini sıra bağımsız bir belirteç listesine indirger: yorumlar aynen, hamle numaraları atılır. */
export function signature(text) {
  const out = [];
  const re = /\{[^}]*\}|;[^\n]*|\(|\)|[^\s(){}]+/g;
  let m;
  while ((m = re.exec(text))) {
    const t = m[0];
    if (t[0] === '{') out.push('C:' + t.slice(1, -1).trim());
    else if (t[0] === ';') out.push('C:' + t.slice(1).trim());
    else if (t === '(' || t === ')') out.push(t);
    else {
      const tok = t.replace(/^\d+(\.\.\.|\.)+/, '').replace(/^…/, '');
      if (tok) out.push(tok.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O'));
    }
  }
  return out;
}

function games() {
  const out = [];
  for (const f of walk('src/content')) {
    const doc = readFileSync(f, 'utf8');
    const cs = chunksWithPos(doc);
    for (let i = 0; i < cs.length; i++) {
      if (!/^\[Event\s/.test(cs[i].text.trim())) continue;
      const mv = cs[i + 1] && /^\s*(\d+\s*\.|\{)/.test(cs[i + 1].text) ? cs[i + 1] : null;
      if (mv) { i++; out.push({ file: f, header: cs[i - 1].text, moves: mv.text }); }
    }
  }
  return out;
}

test('editor round trip: every site game survives parse → write unchanged', () => {
  const all = games();
  assert.ok(all.length > 20, 'oyun bulunamadı: ' + all.length);
  const bad = [];
  for (const g of all) {
    const fen = tagValue(g.header, 'FEN');
    const tree = parseMovetext(g.moves, fen || undefined);
    const written = writeMovetext(tree);
    const a = signature(g.moves), b = signature(written);
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      const k = a.findIndex((x, i) => x !== b[i]);
      bad.push(`${g.file}: ${tagValue(g.header, 'White')}–${tagValue(g.header, 'Black')}: ilk fark #${k}: «${String(a[k]).slice(0, 80)}» → «${String(b[k]).slice(0, 80)}»`);
    }
    // ikinci tur aynı metni vermeli (kararlılık)
    const again = writeMovetext(parseMovetext(written, fen || undefined));
    if (again !== written) bad.push(`${g.file}: ${tagValue(g.header, 'White')}: ikinci yazım farklı`);
  }
  assert.deepEqual(bad, []);
});

test('editor round trip: comment text is kept character for character', () => {
  const src = '1. e4 { iki  boşluk\n\nikinci paragraf  \n- madde } e5 ( 1... c5 { **kalın**  metin } ) *';
  const out = writeMovetext(parseMovetext(src));
  assert.ok(out.includes('{ iki  boşluk\n\nikinci paragraf  \n- madde }'), out);
  assert.ok(out.includes('{ **kalın**  metin }'), out);
});
