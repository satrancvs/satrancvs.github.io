// Stockfish.js 18 (lite, tek iş parçacığı) repoda tutulmaz (7 MB WASM); build/dev öncesi bu betik `public/stockfish/` içine indirir.
// Dosyalar npm paketi stockfish@18.0.8'den (unpkg) gelir ve SHA-256 ile doğrulanır: hash tutmazsa ya da indirilemezse hata verir.
// Lisans (Copying.txt) ve README.txt repoda kalır. Sürüm değişirse VERSION ve HASH'leri birlikte güncelleyin. `node scripts/fetch-stockfish.mjs`
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const VERSION = '18.0.8';
const DIR = path.resolve(import.meta.dirname, '../public/stockfish');
const FILES = {
  'stockfish-18-lite-single.js': '5243fd9b276cab7dfe3ad1d43ab9ead73568fac76468c614242977a210c4a391',
  'stockfish-18-lite-single.wasm': 'a8fbc05ec6920b56d7485826dcb02c5ffd2826bcbf751cf973046f237a9096f1',
};
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

fs.mkdirSync(DIR, { recursive: true });
for (const [name, hash] of Object.entries(FILES)) {
  const file = path.join(DIR, name);
  if (fs.existsSync(file) && sha(fs.readFileSync(file)) === hash) continue;
  let buf, err;
  for (let i = 0; i < 3 && !buf; i++) {
    try {
      const r = await fetch(`https://unpkg.com/stockfish@${VERSION}/bin/${name}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      buf = Buffer.from(await r.arrayBuffer());
    } catch (e) { err = e; await new Promise((res) => setTimeout(res, 2000 * (i + 1))); }
  }
  if (!buf) { console.error(`Stockfish indirilemedi (${name}): ${err?.message}`); process.exit(1); }
  if (sha(buf) !== hash) { console.error(`Stockfish hash tutmuyor (${name}): beklenen ${hash}, gelen ${sha(buf)}`); process.exit(1); }
  fs.writeFileSync(file, buf);
  console.log(`indirildi: public/stockfish/${name}`);
}
