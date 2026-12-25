import test from 'node:test';
import assert from 'node:assert/strict';
import { articleEntry } from '../src/editor/export.ts';

test('editor export: entry matches what the site expects (id = file name, body present)', () => {
  const { id, name, entry } = articleEntry({ id: 'x', parentId: null, type: 'file', name: 'Yeni yazı.md', content: '', updatedAt: 0, meta: { title: 'Şah ve Mat: Ğüşiöç', author: 'A', date: 'Ocak–Şubat–Mart 2027' } });
  assert.equal(id, 'sah-ve-mat-gusioc');
  assert.equal(name, id);                    // src/content/<name>.md ↔ articles.json "id": articles.ts bunu otomatik eşler
  assert.equal(entry.id, id);
  assert.deepEqual(entry.body, []);          // eksik body, siteyi açılışta çökertir (articles.ts de buna dayanıklı)
});
