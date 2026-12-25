// Klasöre kayıt mantığı, bellek içi sahte bir dosya sistemiyle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFolder, saveFolder, hash, META_FILE } from '../src/editor/fs-access.ts';

function fakeDir(name, tree = {}) {
  const dir = {
    name, tree,
    async *values() { for (const [k, v] of Object.entries(tree)) yield { kind: typeof v === 'string' ? 'file' : 'directory', name: k }; },
    async getFileHandle(n, o) {
      if (typeof tree[n] !== 'string') { if (!o?.create) throw new Error('NotFound'); tree[n] = ''; }
      return { async getFile() { return { text: async () => tree[n] }; }, async createWritable() { let buf = ''; return { write: async (d) => { buf = d; }, close: async () => { tree[n] = buf; } }; } };
    },
    async getDirectoryHandle(n, o) {
      if (!tree[n] || typeof tree[n] === 'string') { if (!o?.create) throw new Error('NotFound'); tree[n] = {}; }
      return fakeDir(n, tree[n]);
    },
  };
  return dir;
}

test('fs: reads folder, applies meta sidecar, skips dotfiles', async () => {
  const d = fakeDir('yazilar', { 'a.md': 'metin a', alt: { 'b.md': 'metin b' }, '.git': {}, [META_FILE]: JSON.stringify({ version: 1, files: { 'alt/b.md': { title: 'B başlık' } } }) });
  const { nodes } = await readFolder(d, 'root');
  assert.deepEqual(nodes.map((n) => n.name).sort(), ['a.md', 'alt', 'b.md', 'yazilar']);
  assert.equal(nodes.find((n) => n.name === 'b.md').meta.title, 'B başlık');
});

test('fs: writes only changed files, never deletes, saves meta', async () => {
  const tree = { 'a.md': 'A', 'b.md': 'B', 'diskte-kalan.md': 'X' };
  const d = fakeDir('k', tree);
  const { link, nodes } = await readFolder(d, 'root');
  // editörde yalnızca a.md değişti; diskteki "diskte-kalan.md" editörde yok (silinmiş gibi)
  const edited = nodes.filter((n) => n.name !== 'diskte-kalan.md').map((n) => (n.name === 'a.md' ? { ...n, content: 'A2', meta: { title: 'T' } } : n));
  const r = await saveFolder(link, edited);
  assert.deepEqual(r.written, ['a.md']);
  assert.deepEqual(r.conflicts, []);
  assert.equal(tree['a.md'], 'A2');
  assert.equal(tree['diskte-kalan.md'], 'X');                 // silinmedi
  assert.equal(JSON.parse(tree[META_FILE]).files['a.md'].title, 'T');
  const again = await saveFolder(link, edited);               // değişiklik yok => yazma yok
  assert.deepEqual(again.written, []);
});

test('fs: does not overwrite a file changed on disk by someone else', async () => {
  const tree = { 'a.md': 'A' };
  const { link, nodes } = await readFolder(fakeDir('k', tree), 'root');
  tree['a.md'] = 'A (git pull ile değişti)';
  const r = await saveFolder(link, nodes.map((n) => (n.name === 'a.md' ? { ...n, content: 'A (editörde)' } : n)));
  assert.deepEqual(r.conflicts, ['a.md']);
  assert.equal(tree['a.md'], 'A (git pull ile değişti)');
});

test('fs: new file is created; existing unknown file is a conflict, not overwritten', async () => {
  const tree = { 'var.md': 'önceden vardı' };
  const { link, nodes } = await readFolder(fakeDir('k', tree), 'root');
  const withNew = [...nodes, { id: 'n1', parentId: 'root', type: 'file', name: 'yeni.md', content: 'yeni', updatedAt: 0 }];
  assert.deepEqual((await saveFolder(link, withNew)).written, ['yeni.md']);
  // bağlantı kaydedilip yeniden açıldığında (known diskten bilinmeyen) aynı ada sahip farklı dosya ezilmez
  const fresh = { ...link, known: {} };
  const clash = [...nodes, { id: 'n2', parentId: 'root', type: 'file', name: 'var.md', content: 'başka', updatedAt: 0 }].filter((n) => n.id !== nodes.find((x) => x.name === 'var.md').id);
  assert.deepEqual((await saveFolder(fresh, clash)).conflicts, ['var.md']);
  assert.equal(tree['var.md'], 'önceden vardı');
});

test('fs: hash differs for different text', () => { assert.notEqual(hash('a'), hash('b')); assert.equal(hash('x'), hash('x')); });
