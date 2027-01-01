# Satranç vs. (satranckahvesi.github.io)

React + Vite + Tailwind site, deployed to GitHub Pages from `main` (`.github/workflows/deploy.yml`) at the root of
https://satrancvs.com. Articles live in `src/data/articles.json` (metadata) and `src/content/*.md` (body).

## Read this before touching chess rendering
**`docs/chesspublica-quirks.md`** documents the undocumented ChessPublica behavior the old site (`satranckahvesi-eski`)
had to work around. Read it before changing anything that involves ChessPublica: `public/chesspublica/*` (a patched local
copy of the bundle), `src/lib/chesspublica.ts`, game rendering in `src/components/ArticleBody.tsx`, or the diagram/comment
CSS in `src/site.css`. The note at the top of that file lists how this site differs from the old one.

## Rule: nothing in an article may be lost silently (new articles AND every new/edited game)
ChessPublica drops or mangles text it cannot parse, so every game that is added or edited goes through this checklist:
1. **`pnpm check:games`** (`scripts/check-games.mjs`; also run by `pnpm build`, `pnpm test` and the deploy workflow). It uses chess.js in
   *strict* mode (ChessPublica rejects redundant disambiguation such as `Nfd6` when `Nd6` is enough, and ambiguous `Ne2`) and fails on:
   an illegal move anywhere (main line, variations), unbalanced or nested `{ }` / `( )`, a `(12. Ne2 …)` line inside a comment that cannot be
   played from there (ChessPublica would delete it), a game header without movetext, `[Round "?"]`, `[#]` in a `<pgn>` game, and **move lines in
   comment prose that are not a real variation** (2+ numbered plies; book style `9 e5` without a dot counts too, and a `( … )`/`[ … ]` in the prose breaks a run). Genuine exceptions (move-order notes from the start position, threats, source
   typos waiting for the author) go in `scripts/check-games.allow.json` with a reason; never allowlist something that can be a variation.
2. **Every move that is playable from the position becomes a real variation** (`( 12. Ne2 f5 … )`, placed after the move it replaces and its
   comment; a continuation line goes after the *next* main-line move as an alternative to it). Keep the prose in the comment as well. Single
   numbered moves are only warnings (`pnpm check:games --warnings`), but convert them too when they are alternatives. A variation whose last move has no evaluation mark (`!`, `?`, `#`, NAG, `+-`, `=` …) and no comment after it is always reported as a `warn` line (never fails the build): add a mark or a short comment.
3. **`pnpm build && pnpm preview` then `pnpm check:render`** (`scripts/check-render.mjs`, Playwright; set `CHROMIUM_PATH=/opt/pw-browsers/chromium`
   in this environment) renders every published article and fails on `Error parsing PGN`, invalid moves or the red ⚠ marker. Look at the page, too.
4. ChessPublica itself must never delete content quietly: the patched bundle shows `⚠ Geçersiz hamle dizisi: …` (`<mark>`) for an unplayable
   inline line (see `docs/chesspublica-quirks.md`). If you find another place where it swallows text, patch it to show an error and add a check.
5. Check the prose too: move numbers must match the position (`12… ♗e6`, not `15. ♗e6`; `♘ge2` when both knights can go), and a line the
   author describes must actually be playable. Ask the author when the source text cannot be right.

## Ayrıntılı notlar (ihtiyaç duyduğunuzda okuyun)
Bu dosya kısa tutulur; ayrıntılar konuya göre ayrı dosyalarda:
- **`docs/site-features.md`**: yazı/ana sayfa davranışları, oyun oynatıcıları (`pgn-player`, `pgn-study`, üç sütun düzeni, bulmacalar), fotoğraf standardı, yazı ekleme/adres değiştirme, taslak klasörü, kitap, Dünya Şampiyonası yazısı, yazı tipleri, kaydırma/tema/paylaşım düğmeleri. Yazı, `site.css`, `ArticleBody.tsx` ya da `articles.json`'a dokunmadan önce burada ilgili maddeyi arayın.
- **`docs/editor.md`**: `/editor/` yazı editörü (CodeMirror, Tahta sekmesi, veri güvenliği, paylaşılan klasör, Yayınla/Taslak kaydet, Lichess/Google Docs/Study içe aktarma, Stockfish, parola kapısı).
- **`docs/studio.md`**: `/studyo/` paylaşım stüdyosu (Post/Story/Reel, platformlar, slayt modeli, `draw.ts`, otomatik kayıt).
- **`docs/chesspublica-quirks.md`**: ChessPublica'nın belgelenmemiş davranışları (yukarıya bakın).

## ChessPublica yamaları
`public/chesspublica/` yamalı bir kopyadır; değiştirilmemiş yukarı akış kopyaları `vendor/chesspublica-upstream/` altındadır (kaynak ve sürüm: `SOURCE.txt`; paket v0.1.0'a sabitlidir, `assets/` dosyaları etiketsizdir). Aradaki **okunabilir farklar `patches/chesspublica/*.diff`** dosyalarındadır. `public/chesspublica/`'de bir şeyi değiştirdikten sonra `node scripts/chesspublica-diff.mjs` çalıştırıp diff'leri commit edin; `pnpm test` (`tests/chesspublica-patches.test.js`) diff güncel değilse başarısız olur. ChessPublica'yı güncellerken: `vendor/` dosyalarını yenisiyle değiştirip diff'i yeniden üretin, yamaların hâlâ geçerli olup olmadığını `pnpm run check:render` ve `docs/chesspublica-quirks.md` ile doğrulayın.

## Dağıtım denetimleri
`.github/workflows/deploy.yml` sırası: `check:games` → `pnpm test` → `pnpm build` → **`check:render`** (Chromium, `vite preview` :4173, 4 sayfa eşzamanlı; her yazıdaki oyunları gerçek tarayıcıda açar) → yayın. Herhangi biri başarısız olursa site güncellenmez. Yerelde `CHROMIUM_PATH=/opt/pw-browsers/chromium` kullanın.
Site-genel bağımlılık notu: `src/components/ui/` yalnızca gerçekten kullanılan shadcn bileşenlerini içerir (alert-dialog, button, dialog, menubar, sonner, toast, tooltip); yeni bileşen gerekirse ekleyin, kullanılmayanı bırakmayın. `vite.config.ts` yalnızca react/router/query için elle paket ayırır, gerisini Rollup'a bırakır (elle radix gruplaması ana sayfaya editör kodunu da yüklüyordu).

