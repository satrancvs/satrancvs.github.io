import test from 'node:test';
import assert from 'node:assert/strict';
import { addSnapshot, AUTO_MS, MAX_SNAPS } from '../src/editor/history-core.ts';

const S = (t, content, why = 'auto', meta) => ({ t, content, why, meta });

test('history: first snapshot is kept, identical content is not repeated', () => {
  let l = addSnapshot([], S(0, 'a'));
  assert.equal(l.length, 1);
  assert.equal(addSnapshot(l, S(AUTO_MS * 10, 'a')), l);
  assert.equal(addSnapshot(l, S(AUTO_MS * 10, 'a', 'manual')), l);
});

test('history: auto snapshots are spaced, manual ones are not', () => {
  let l = addSnapshot([], S(0, 'a'));
  assert.equal(addSnapshot(l, S(1000, 'b')), l);                       // çok erken
  assert.equal(addSnapshot(l, S(AUTO_MS, 'b')).length, 2);              // süre doldu
  assert.equal(addSnapshot(l, S(1000, 'b', 'manual')).length, 2);       // elle her zaman
});

test('history: a meta-only change is a new version', () => {
  const l = addSnapshot([], S(0, 'a', 'auto', { title: 'x' }));
  assert.equal(addSnapshot(l, S(AUTO_MS, 'a', 'auto', { title: 'y' })).length, 2);
});

test('history: cap drops oldest auto versions first and keeps manual ones', () => {
  let l = addSnapshot([], S(0, 'v0', 'manual'));
  for (let i = 1; i <= MAX_SNAPS + 20; i++) l = addSnapshot(l, S(i * AUTO_MS, 'v' + i));
  assert.equal(l.length, MAX_SNAPS);
  assert.equal(l[0].content, 'v0');                                     // elle kaydedilen yaşıyor
  assert.equal(l[l.length - 1].content, 'v' + (MAX_SNAPS + 20));        // en yeni yaşıyor
});
