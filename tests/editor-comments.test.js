import test from 'node:test';
import assert from 'node:assert/strict';
import { reanchor, applyRanges, newId } from '../src/editor/comments-core.ts';
import { articleEntry } from '../src/editor/export.ts';

const doc = 'Giriş. Önemli cümle burada. Sonra başka. Önemli cümle burada. Son.';
test('reanchor: stays when the text is where it was', () => {
  const from = doc.indexOf('Önemli'); assert.deepEqual(reanchor(doc, { from, to: from + 6, quote: 'Önemli' }), { from, to: from + 6 });
});
test('reanchor: finds the nearest occurrence after text shifted', () => {
  const second = doc.lastIndexOf('Önemli');
  assert.equal(reanchor(doc, { from: second - 10, to: second - 4, quote: 'Önemli' }).from, second);
  const first = doc.indexOf('Önemli');
  assert.equal(reanchor(doc, { from: first + 3, to: first + 9, quote: 'Önemli' }).from, first);
});
test('reanchor: deleted text → null; empty quote → null', () => {
  assert.equal(reanchor(doc, { from: 0, to: 3, quote: 'yok böyle bir şey' }), null);
  assert.equal(reanchor(doc, { from: 0, to: 0, quote: '' }), null);
});
test('applyRanges: only changed positions, same array when nothing changed', () => {
  const l = [{ id: 'a', from: 1, to: 3, quote: 'x', text: 't', time: 1 }, { id: 'b', from: 5, to: 8, quote: 'y', text: 't', time: 1 }];
  assert.equal(applyRanges(l, [{ id: 'a', from: 1, to: 3 }, { id: 'b', from: 5, to: 8 }]), l);
  const o = applyRanges(l, [{ id: 'b', from: 9, to: 12 }]);
  assert.notEqual(o, l); assert.deepEqual([o[0].from, o[1].from, o[1].to], [1, 9, 12]);
  assert.equal(o[0], l[0]);
});
test('ids are unique', () => { assert.equal(new Set(Array.from({ length: 500 }, newId)).size, 500); });
test('comments never leak into the site export entry', () => {
  const { entry } = articleEntry({ id: 'x', parentId: null, type: 'file', name: 'a.md', content: '', updatedAt: 0, meta: { title: 'T', comments: [{ id: 'c', from: 0, to: 1, quote: 'q', text: 'gizli not', time: 1 }] } });
  assert.ok(!JSON.stringify(entry).includes('gizli not'));
});
