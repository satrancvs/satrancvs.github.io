// Validates every chess game in src/content/**/*.md so that nothing in an article is lost silently
// (ChessPublica drops or mangles text it cannot parse). Run: `pnpm check:games` (also part of `pnpm test`).
//
// Errors (fail the build):
//  - unbalanced / nested `{ }` or `( )` in movetext;
//  - an illegal move anywhere (main line, variations, nested variations);
//  - a `(12. Ne2 ...)` move line inside a comment that is illegal from the comment's position
//    (ChessPublica would delete it; the patched bundle shows a red ⚠ instead);
//  - a move line in a comment prose (2+ numbered plies) that is not a variation / main-line excerpt
//    of the same game: every playable line must be a real variation. Genuine exceptions (move-order
//    notes from the start position, known typos waiting for the author) go to `check-games.allow.json`;
//  - a game header with no movetext (and no `[View "player"]`), `[#]` in a `<pgn>` game, `[Round "?"]`.
// Warnings (printed with --warnings): single numbered moves in comments that are not in any line.
// Always printed (never fail the build): a variation whose last move has no evaluation mark (`!`, `?`,  `#`, a NAG such as `$18`, `+-`, `=`) and no comment after it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkMarkdown } from '../src/lib/check-markdown.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const allowPath = path.join(ROOT, 'scripts/check-games.allow.json');
const ALLOW = fs.existsSync(allowPath) ? JSON.parse(fs.readFileSync(allowPath, 'utf8')) : [];

export function checkContent(dir = path.join(ROOT, 'src/content')) {
  const errors = [];
  const warnings = [];
  const unmarked = [];
  for (const file of fs.readdirSync(dir, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.md')).sort()) {
    const r = checkMarkdown(fs.readFileSync(path.join(dir, file), 'utf8'), file, ALLOW);
    errors.push(...r.errors); warnings.push(...r.warnings); unmarked.push(...r.unmarked);
  }
  return { errors, warnings, unmarked };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, warnings, unmarked } = checkContent();
  unmarked.forEach((w) => console.warn('warn  ' + w));
  if (process.argv.includes('--warnings')) warnings.forEach((w) => console.warn('warn  ' + w));
  errors.forEach((e) => console.error('ERROR ' + e));
  console.log(`${errors.length} error(s), ${warnings.length} warning(s), ${unmarked.length} variation(s) end without a mark or comment`);
  process.exit(errors.length ? 1 : 0);
}
