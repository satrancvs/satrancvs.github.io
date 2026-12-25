/*
 * PGN segmentation + parsing.  Pure JavaScript, no DOM, no Apps Script APIs.
 * Needs a global `Chess` (chess.js 1.x) at call time.  Runs in the sidebar
 * and in Node (see test/).
 *
 *   PgnLib.findGames(text)      -> [{start, end, text, label, headers}]
 *   PgnLib.gameAt(games, off)   -> index of the game containing offset, or -1
 *   PgnLib.parseGame(text)      -> {headers, headerList, startFen, main, result, errors, ...}
 *   PgnLib.makeNode(fen, move)  -> node for a move played from `fen` (throws if illegal)
 */
(function (root) {
  'use strict';

  var TAG_RE = /^\s*\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/;
  var RESULT_RE = /^(1-0|0-1|1\/2-1\/2|\*)$/;
  var SAN_RE = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?[x:]?[a-h][1-8](?:=?[QRBN])?)[+#]?$/;
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var FIG = { '\u2654': 'K', '\u2655': 'Q', '\u2656': 'R', '\u2657': 'B', '\u2658': 'N' };
  var GLYPH_NAG = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 };
  var SYMBOL_NAG = { '+-': 18, '-+': 19, '+/-': 16, '-/+': 17, '+=': 14, '=+': 15, '=': 10,
    '\u221e': 13, '\u00b1': 16, '\u2213': 17, '\u2a72': 14, '\u2a71': 15, '\u25a1': 7 };
  var nextId = 1;

  function normQuotes(s) { return s.replace(/[\u201c\u201d\u201e\u201f]/g, '"'); }

  /* Doc text -> plain PGN text.  Used for movetext only (never for header values). */
  function normalize(s) {
    return String(s)
      .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
      .replace(/[\u00a0\u2007\u202f\u2002-\u2006\u2008\u2009\u200a]/g, ' ')
      .replace(/\u000b/g, '\n')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u2013\u2014\u2212\u2010\u2011]/g, '-')
      .replace(/\u00bd/g, '1/2')
      .replace(/\u2026/g, '...')
      .replace(/[\u2654-\u2658]/g, function (c) { return FIG[c]; })
      .replace(/[\u2659\u265f]/g, '');
  }
  // Black figurines (♚♛♜♝♞) map to the same letters.
  function figBlack(s) {
    return s.replace(/[\u265a-\u265e]/g, function (c) { return 'KQRBN'[c.charCodeAt(0) - 0x265a]; });
  }
  function norm(s) { return figBlack(normalize(s)); }

  /* ---------------------------------------------------------------- tokens */

  function classify(w, pos, out) {
    if (!w) return;
    if (RESULT_RE.test(w)) { out.push({ t: 'result', v: w, pos: pos }); return; }
    var m = /^(\d+)(\.+)(.*)$/.exec(w);
    if (m) {
      out.push({ t: 'num', n: parseInt(m[1], 10), black: m[2].length >= 2, pos: pos });
      classify(m[3], pos + m[1].length + m[2].length, out);
      return;
    }
    if (/^\d+$/.test(w) || /^\.+$/.test(w) || /^e\.?p\.?$/.test(w)) return;
    if (SYMBOL_NAG[w]) { out.push({ t: 'nag', v: SYMBOL_NAG[w], pos: pos }); return; }
    var g = /^(.*?)([!?]{1,2})$/.exec(w), glyph = null, san = w;
    if (g && g[1]) { san = g[1]; glyph = g[2]; }
    san = san.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O').replace(/e\.?p\.?$/, '');
    if (SAN_RE.test(san)) {
      out.push({ t: 'move', v: san, pos: pos });
      if (glyph && GLYPH_NAG[glyph]) out.push({ t: 'nag', v: GLYPH_NAG[glyph], pos: pos });
    } else {
      out.push({ t: 'junk', v: w, pos: pos });
    }
  }

  function tokenize(src) {
    var out = [], i = 0, n = src.length, c, j;
    while (i < n) {
      c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '{') {
        j = src.indexOf('}', i + 1);
        var unterminated = j < 0;
        if (unterminated) j = n;
        out.push({ t: 'comment', v: src.slice(i + 1, j), pos: i, unterminated: unterminated });
        i = j + 1; continue;
      }
      if (c === ';') {
        j = src.indexOf('\n', i); if (j < 0) j = n;
        out.push({ t: 'comment', v: src.slice(i + 1, j), pos: i });
        i = j; continue;
      }
      if (c === '%' && (i === 0 || src[i - 1] === '\n')) {
        j = src.indexOf('\n', i); i = j < 0 ? n : j; continue;
      }
      if (c === '(') { out.push({ t: 'open', pos: i }); i++; continue; }
      if (c === ')') { out.push({ t: 'close', pos: i }); i++; continue; }
      if (c === '}') { out.push({ t: 'junk', v: '}', pos: i }); i++; continue; }
      if (c === '$') {
        var m = /^\$(\d+)/.exec(src.slice(i, i + 8));
        if (m) { out.push({ t: 'nag', v: parseInt(m[1], 10), pos: i }); i += m[0].length; continue; }
      }
      j = i;
      while (j < n && !/[\s{}();]/.test(src[j])) j++;
      if (j === i) j = i + 1;
      classify(src.slice(i, j), i, out);
      i = j;
    }
    return out;
  }

  /* --------------------------------------------------------------- headers */

  function splitHeaders(text) {
    var lines = text.split('\n'), list = [], i = 0;
    for (; i < lines.length; i++) {
      var l = normQuotes(lines[i]);
      if (!l.trim()) continue;
      var m = TAG_RE.exec(l);
      if (!m) break;
      list.push({ name: m[1], value: m[2].replace(/\\(["\\])/g, '$1') });
    }
    var headers = {};
    list.forEach(function (h) { if (!(h.name in headers)) headers[h.name] = h.value; });
    return { list: list, headers: headers, rest: lines.slice(i).join('\n') };
  }

  /* ------------------------------------------------------------ segmenting */

  /*
   * A game WITHOUT a header block is only recognised when its first line is real
   * movetext: starts with "1." / "1 " (White's first move, never "1..."), has at
   * least two moves and nothing that is not PGN.  Prose such as
   * "after 1... c5 the Sicilian arises" or "1.e4 is a good move" is not a game.
   */
  function lineLooksLikeMovetextStart(l) {
    if (!/^\s*1\s*\.?(?![.\d])\s*[^\s.]/.test(l)) return false;
    var toks = tokenize(l);
    if (!toks.length || (toks[0].t === 'num' && (toks[0].n !== 1 || toks[0].black))) return false;
    if (toks.some(function (x) { return x.t === 'junk'; })) return false;
    return toks.filter(function (x) { return x.t === 'move'; }).length >= 2;
  }

  /*
   * Scans one (normalised) line of movetext.  `st` carries {brace, depth}
   * between lines.  Returns {plausible, closedAt} where closedAt is the
   * index just after a game-ending result at depth 0, or -1.
   */
  function scanLine(l, st) {
    var plausible = true, closedAt = -1, i = 0, n = l.length, j, c;
    while (i < n) {
      c = l[i];
      if (st.brace) { j = l.indexOf('}', i); if (j < 0) return { plausible: plausible, closedAt: closedAt }; st.brace = false; i = j + 1; continue; }
      if (c === '{') { st.brace = true; i++; continue; }
      if (c === ';') break;
      if (c === '(') { st.depth++; i++; continue; }
      if (c === ')') { if (st.depth > 0) st.depth--; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      j = i; while (j < n && !/[\s{}();]/.test(l[j])) j++;
      if (j === i) j = i + 1;
      var toks = []; classify(l.slice(i, j), i, toks);
      for (var k = 0; k < toks.length; k++) {
        if (toks[k].t === 'junk') plausible = false;
        if (toks[k].t === 'result' && st.depth === 0) { closedAt = j; }
      }
      i = j;
      if (closedAt >= 0) break;
    }
    return { plausible: plausible, closedAt: closedAt };
  }

  /* Finds every PGN game in a block of text. Never edits or reorders text. */
  function findGames(text) {
    var raw = String(text).replace(/\r\n?/g, '\n').split('\n');
    var games = [], cur = null, state = 'out', pos = 0, st = { brace: false, depth: 0 };

    function close() {
      if (cur) {
        cur.text = text.slice(cur.start, cur.end);
        var h = splitHeaders(cur.text).headers;
        cur.headers = h; cur.label = labelOf(h, games.length + 1);
        games.push(cur);
      }
      cur = null; state = 'out'; st = { brace: false, depth: 0 };
    }
    // (text may contain \r which was the same length as \n, so offsets stay valid except for \r\n.)
    var orig = String(text);
    var useRaw = orig.indexOf('\r\n') < 0 ? raw : orig.split('\n');
    raw = useRaw;

    for (var li = 0; li < raw.length; li++) {
      var line = raw[li], start = pos, end = pos + line.length; pos = end + 1;
      var nl = norm(line), tag = TAG_RE.exec(normQuotes(line));
      var blank = !nl.trim();

      if (state === 'moves' && tag && (!(st.brace || st.depth) || /^(Event|White)$/i.test(tag[1]))) {
        close();
      }
      if (state === 'head' && tag && cur.tags[tag[1]]) close();

      if (state === 'out') {
        if (blank) continue;
        if (tag) { cur = { start: start, end: end, tags: {} }; cur.tags[tag[1]] = 1; state = 'head'; continue; }
        if (lineLooksLikeMovetextStart(nl)) {
          cur = { start: start, end: end, tags: {} }; state = 'moves';
          var r0 = scanLine(nl, st); if (r0.closedAt >= 0) close();
        }
        continue;
      }
      if (state === 'head') {
        if (tag) { cur.tags[tag[1]] = 1; cur.end = end; continue; }
        if (blank) continue;
        state = 'moves';
      }
      // state === 'moves'
      if (blank) { cur.sawBlank = true; continue; }
      var at0 = !st.brace && st.depth === 0;
      var snapshot = { brace: st.brace, depth: st.depth };
      var r = scanLine(nl, st);
      if (at0 && !r.plausible && cur.sawBlank) {
        // prose after a blank line: the game ended without a result token
        st = snapshot; close();
        li--; pos = start; continue;
      }
      cur.sawBlank = false;
      cur.end = end;
      if (r.closedAt >= 0) close();
    }
    close();
    return games;
  }

  function labelOf(h, n) {
    var w = h.White, b = h.Black;
    var who = (w || b) ? (w || '?') + ' \u2013 ' + (b || '?') : 'Game ' + n;
    return n + '. ' + who + (h.Result && h.Result !== '*' ? '  (' + h.Result + ')' : '');
  }

  function gameAt(games, offset) {
    for (var i = 0; i < games.length; i++) if (offset >= games[i].start && offset <= games[i].end) return i;
    return -1;
  }

  /* --------------------------------------------------------------- parsing */

  function newChess(fen) {
    var C = root.Chess;
    return fen ? new C(fen) : new C();
  }

  function nodeFrom(fenBefore, m, afterFen) {
    var p = fenBefore.split(' ');
    return {
      id: nextId++, san: m.san, from: m.from, to: m.to, promotion: m.promotion || null,
      color: m.color, piece: m.piece, captured: m.captured || null,
      moveNo: parseInt(p[5], 10) || 1, fenBefore: fenBefore, fen: afterFen,
      nags: [], comment: '', vars: [], line: null, idx: -1
    };
  }

  /* Node for a move played from fenBefore. `input` is SAN or {from,to,promotion}. */
  function makeNode(fenBefore, input) {
    var c = newChess(fenBefore), m;
    try { m = c.move(input); } catch (e) { m = null; }
    if (!m) throw new Error('Illegal move');
    return nodeFrom(fenBefore, m, c.fen());
  }

  function newLine(fen) {
    return { id: nextId++, nodes: [], startFen: fen, lead: '', parentLine: null, parentIdx: -1, parentNode: null, explore: false };
  }

  function fmtMove(n) { return n.moveNo + (n.color === 'w' ? '. ' : '... ') + n.san; }

  function parseGame(text) {
    var hd = splitHeaders(text);
    var errors = [];
    var game = { headers: hd.headers, headerList: hd.list, errors: errors, startFen: START_FEN, main: null, result: null, moveCount: 0 };
    var fen = START_FEN, h = hd.headers;
    var useFen = !!h.FEN;
    if (h.SetUp === '0' && h.FEN) {
      errors.push({ msg: 'The header says SetUp "0" but also gives a FEN; the FEN was used.' , level: 'warn' });
    }
    if (useFen) {
      try { var t = newChess(h.FEN.trim()); fen = t.fen(); }
      catch (e) {
        errors.push({ msg: 'The FEN header is not a valid position ("' + h.FEN + '"): ' + String(e.message || e).replace(/^Error:\s*/, ''), level: 'error', fatal: true });
        game.main = newLine(START_FEN);
        return game;
      }
    }
    game.startFen = fen;
    var toks = tokenize(norm(hd.rest));
    if (!h.FEN) {
      var firstNum = toks.filter(function (x) { return x.t === 'num'; })[0];
      var firstMove = toks.filter(function (x) { return x.t === 'move'; })[0];
      if (firstNum && firstMove && firstNum.pos < firstMove.pos && (firstNum.n > 1 || firstNum.black)) {
        errors.push({ msg: 'The move list starts at move ' + firstNum.n + (firstNum.black ? '...' : '.') + ' ("' + norm(hd.rest).trim().slice(0, 40).replace(/\s+/g, ' ') + '...") but there is no [FEN "..."] header giving the position it starts from, so the board position cannot be known. ' +
          'Select the whole game (including its header lines) or put the cursor inside it.', level: 'error', fatal: true });
        game.main = newLine(START_FEN);
        return game;
      }
    }
    var ctx = { toks: toks, p: 0, errors: errors };
    game.main = parseLine(ctx, fen, false, null);
    game.result = ctx.result || null;
    if (!game.result && h.Result && RESULT_RE.test(h.Result)) game.result = h.Result;
    if (!ctx.result && !errors.length && game.main.nodes.length) {
      errors.push({ msg: 'The game has no result marker (1-0, 0-1, 1/2-1/2 or *) at the end.', level: 'warn' });
    }
    if (h.Result && ctx.result && h.Result !== ctx.result && RESULT_RE.test(h.Result)) {
      errors.push({ msg: 'The Result header (' + h.Result + ') differs from the result after the moves (' + ctx.result + ').', level: 'warn' });
    }
    (function count(l) { l.nodes.forEach(function (n) { game.moveCount++; n.vars.forEach(count); }); })(game.main);
    return game;
  }

  function skipToClose(ctx) {
    var d = 1, t;
    while (ctx.p < ctx.toks.length) {
      t = ctx.toks[ctx.p++];
      if (t.t === 'open') d++;
      else if (t.t === 'close') { d--; if (d === 0) return; }
    }
  }

  function where(line, last) {
    if (last) return 'after ' + fmtMove(last);
    return 'at the start of ' + (line.parentNode ? 'the variation to ' + fmtMove(line.parentNode) : 'the game');
  }

  function parseLine(ctx, fen, isVar, parent) {
    var line = newLine(fen), chess;
    try { chess = newChess(fen); } catch (e) { return line; }
    if (parent) { line.parentNode = parent; line.parentLine = parent.line; line.parentIdx = parent.idx; }
    var toks = ctx.toks, last = null, t;
    while (ctx.p < toks.length) {
      t = toks[ctx.p++];
      switch (t.t) {
        case 'comment':
          if (t.unterminated) ctx.errors.push({ msg: 'A comment starting with "{" is never closed with "}" (' + where(line, last) + '). The rest of the text was read as part of the comment.', level: 'error' });
          if (last) last.comment += (last.comment ? '\n' : '') + t.v.trim();
          else line.lead += (line.lead ? '\n' : '') + t.v.trim();
          break;
        case 'nag': if (last) last.nags.push(t.v); break;
        case 'num': break;
        case 'move': {
          var before = chess.fen(), m = null;
          try { m = chess.move(t.v); } catch (e) { m = null; }
          if (!m) {
            var sideNo = parseInt(before.split(' ')[5], 10) || 1, white = chess.turn() === 'w';
            ctx.errors.push({
              msg: 'Illegal or unreadable move "' + t.v + '" (move ' + sideNo + (white ? ', White' : ', Black') + ', ' + where(line, last) +
                '). Everything after it in this ' + (isVar ? 'variation' : 'line') + ' was not loaded.',
              level: 'error', fenBefore: before
            });
            if (isVar) skipToClose(ctx); else ctx.p = toks.length;
            return line;
          }
          var node = nodeFrom(before, m, chess.fen());
          node.line = line; node.idx = line.nodes.length;
          line.nodes.push(node); last = node;
          break;
        }
        case 'open': {
          if (!last) {
            ctx.errors.push({ msg: 'A variation "(" appears before any move (' + where(line, last) + ') and was skipped.', level: 'error' });
            skipToClose(ctx); break;
          }
          var v = parseLine(ctx, last.fenBefore, true, last);
          last.vars.push(v);
          break;
        }
        case 'close':
          if (isVar) return line;
          ctx.errors.push({ msg: 'An unmatched ")" was found ' + where(line, last) + ' and ignored.', level: 'warn' });
          break;
        case 'result':
          if (!isVar) { ctx.result = t.v; ctx.p = toks.length; return line; }
          ctx.errors.push({ msg: 'A game result (' + t.v + ') appears inside a variation (' + where(line, last) + '): the closing ")" is probably missing.', level: 'warn' });
          return line;
        case 'junk':
          ctx.errors.push({ msg: 'Unrecognised text "' + t.v + '" ' + where(line, last) + '. Parsing of this ' + (isVar ? 'variation' : 'line') + ' stopped there.', level: 'error' });
          if (isVar) skipToClose(ctx); else ctx.p = toks.length;
          return line;
      }
    }
    if (isVar) ctx.errors.push({ msg: 'A variation (' + where(line, last) + ') is missing its closing ")".', level: 'error' });
    return line;
  }

  var api = {
    START_FEN: START_FEN, normalize: norm, findGames: findGames, gameAt: gameAt, parseGame: parseGame,
    makeNode: makeNode, newLine: newLine, fmtMove: fmtMove, tokenize: tokenize, splitHeaders: splitHeaders
  };
  root.PgnLib = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
