import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, metaStr, SHARED_ROOT, ensureFolders } from '../src/editor/shared-core.ts';

const root = { id: SHARED_ROOT, parentId: null, type: 'folder', name: 'Paylaşılan', content: '', updatedAt: 0 };
const file = (id, name, content, remote, parentId = SHARED_ROOT, meta) => ({ id, parentId, type: 'file', name, content, updatedAt: 0, remote, meta });
const rem = (path, sha, base, baseMeta = '', msha) => ({ path, sha, base, baseMeta, msha });
const kinds = (a) => a.map((x) => x.k);

test('new remote file → pullNew', () => {
  assert.deepEqual(plan([root], [{ path: 'a.md', sha: 's1' }], []), [{ k: 'pullNew', path: 'a.md', sha: 's1', msha: undefined }]);
});
test('unchanged both sides → nothing', () => {
  assert.deepEqual(plan([root, file('1', 'a.md', 'x', rem('a.md', 's1', 'x'))], [{ path: 'a.md', sha: 's1' }], []), []);
});
test('only remote changed → pullUpdate; only local changed → push with sha', () => {
  const n = file('1', 'a.md', 'x', rem('a.md', 's1', 'x'));
  assert.deepEqual(kinds(plan([root, n], [{ path: 'a.md', sha: 's2' }], [])), ['pullUpdate']);
  const d = file('1', 'a.md', 'y', rem('a.md', 's1', 'x'));
  assert.deepEqual(plan([root, d], [{ path: 'a.md', sha: 's1' }], []), [{ k: 'push', id: '1', path: 'a.md', sha: 's1', msha: undefined }]);
});
test('both changed → conflict, never overwrites', () => {
  const d = file('1', 'a.md', 'y', rem('a.md', 's1', 'x'));
  assert.deepEqual(plan([root, d], [{ path: 'a.md', sha: 's2' }], []), [{ k: 'conflict', id: '1', path: 'a.md', why: 'both' }]);
});
test('meta changes count as edits (title/dek), key order does not', () => {
  assert.equal(metaStr({ b: 1, a: 2 }), metaStr({ a: 2, b: 1 }));
  assert.equal(metaStr({}), ''); assert.equal(metaStr(undefined), '');
  const n = file('1', 'a.md', 'x', rem('a.md', 's1', 'x', ''), SHARED_ROOT, { title: 'T' });
  assert.deepEqual(kinds(plan([root, n], [{ path: 'a.md', sha: 's1' }], [])), ['push']);
  const same = file('1', 'a.md', 'x', rem('a.md', 's1', 'x', metaStr({ title: 'T', dek: 'D' })), SHARED_ROOT, { dek: 'D', title: 'T' });
  assert.deepEqual(plan([root, same], [{ path: 'a.md', sha: 's1' }], []), []);
});
test('new local file is pushed; empty one is not; same name as remote = conflict', () => {
  assert.deepEqual(kinds(plan([root, file('1', 'n.md', 'hi')], [], [])), ['push']);
  assert.deepEqual(plan([root, file('1', 'n.md', '')], [], []), []);
  assert.deepEqual(plan([root, file('1', 'a.md', 'mine')], [{ path: 'a.md', sha: 's1' }], []), [{ k: 'conflict', id: '1', path: 'a.md', why: 'name' }]);
});
test('remote deleted: clean local dropped, dirty local kept and re-sent as new', () => {
  assert.deepEqual(plan([root, file('1', 'a.md', 'x', rem('a.md', 's1', 'x'))], [], []), [{ k: 'dropLocal', id: '1' }]);
  assert.deepEqual(plan([root, file('1', 'a.md', 'y', rem('a.md', 's1', 'x'))], [], []), [{ k: 'detach', id: '1' }]);
});
test('local delete (tombstone) deletes remote; gone remote just forgets it', () => {
  assert.deepEqual(plan([root], [{ path: 'a.md', sha: 's1', msha: 'm1' }], [{ path: 'a.md', sha: 's1' }]), [{ k: 'pushDelete', path: 'a.md', sha: 's1', msha: 'm1' }]);
  assert.deepEqual(plan([root], [], [{ path: 'a.md', sha: 's1' }]), [{ k: 'forget', path: 'a.md' }]);
});
test('tombstoned path is not pulled back', () => {
  assert.deepEqual(kinds(plan([root], [{ path: 'a.md', sha: 's1' }], [{ path: 'a.md', sha: 's1' }])), ['pushDelete']);
});
test('rename → push to the new path and delete the old', () => {
  const n = file('1', 'b.md', 'x', rem('a.md', 's1', 'x', '', 'm'));
  assert.deepEqual(plan([root, n], [{ path: 'a.md', sha: 's1', msha: 'm' }], []), [{ k: 'push', id: '1', path: 'b.md', oldPath: 'a.md', oldSha: 's1', oldMsha: 'm' }]);
  assert.deepEqual(kinds(plan([root, n], [{ path: 'a.md', sha: 's1' }, { path: 'b.md', sha: 'z' }], [])), ['conflict']);
});
test('moved out of the shared folder → remote delete', () => {
  const n = file('1', 'a.md', 'x', rem('a.md', 's1', 'x'), null);
  assert.deepEqual(plan([root, n], [{ path: 'a.md', sha: 's1' }], []), [{ k: 'pushDelete', path: 'a.md', sha: 's1', msha: undefined, id: '1' }]);
});
test('folders are created from the remote path', () => {
  let i = 0; const r = ensureFolders([root], 'x/y/z.md', () => 'f' + ++i);
  assert.deepEqual(r.nodes.filter((n) => n.type === 'folder').map((n) => [n.id, n.parentId, n.name]), [[SHARED_ROOT, null, 'Paylaşılan'], ['f1', SHARED_ROOT, 'x'], ['f2', 'f1', 'y']]);
  assert.equal(r.parentId, 'f2'); assert.equal(r.name, 'z.md');
});
