import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// ProgressiveImage.tsx her yerel .jpg için yanındaki .webp'yi <source> olarak verir; dosya yoksa tarayıcı JPEG'e düşmez (404). scripts/make-webp.py üretir.
test('every public/images/*.jpg has a .webp next to it', () => {
  const dir = new URL('../public/images/', import.meta.url);
  const missing = fs.readdirSync(dir).filter((f) => f.endsWith('.jpg') && !fs.existsSync(new URL(f.replace(/\.jpg$/, '.webp'), dir)));
  assert.deepEqual(missing, [], 'python3 scripts/make-webp.py çalıştırın');
});
