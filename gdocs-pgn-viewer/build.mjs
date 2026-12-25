// Generates the Apps Script include files (and test/preview.html) from src/ and vendor/.
//   node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const r = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const w = (p, s) => writeFileSync(new URL(p, import.meta.url), s);
const guard = (name, s) => { if (/<\/script/i.test(s)) throw new Error(name + ' contains </script'); return s; };

const chess = guard('chess', r('vendor/chess.cjs'));
const out = {
  'ChessJs.html': `<script>\n// chess.js (BSD-2-Clause, see vendor/chess.js.LICENSE), wrapped so it works without a module loader.\n(function () {\nvar module = { exports: {} }, exports = module.exports;\n${chess}\nwindow.Chess = module.exports.Chess;\n})();\n</script>\n`,
  'Pgn.html': `<script>\n${guard('pgn', r('src/pgn.cjs'))}\n</script>\n`,
  'Board.html': `<script>\n${guard('board', r('src/board.js'))}\n</script>\n`,
  'App.html': `<script>\n${guard('app', r('src/app.js'))}\n</script>\n`,
  'Styles.html': `<style>\n${r('src/styles.css')}\n</style>\n`,
};
for (const [f, s] of Object.entries(out)) w(f, s);

// Standalone preview with a fake `google.script.run` (for local visual/regression testing only).
const sidebar = r('Sidebar.html').replace(/<\?!= include\('(\w+)'\) \?>/g, (_, n) => out[n + '.html']);
const mock = `<script>
window.__MOCK__ = window.__MOCK__ || { text: '', cursor: null, selection: null };
window.google = { script: { run: (function () {
  function make(ok, bad) { return { withSuccessHandler: function (f) { return make(f, bad); }, withFailureHandler: function (f) { return make(ok, f); },
    getDocumentContext: function () { setTimeout(function () { var m = window.__MOCK__; if (m.fail) bad(new Error(m.fail)); else ok(JSON.parse(JSON.stringify(m))); }, 5); } }; }
  return make(function () {}, function () {});
})() } };
</script>`;
w('test/preview.html', sidebar.replace('<body>', '<body style="max-width:300px">' + mock));
console.log('built', Object.keys(out).join(', '), '+ test/preview.html');
