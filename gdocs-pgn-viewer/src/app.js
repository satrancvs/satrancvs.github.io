/*
 * Sidebar application: talks to Code.gs, owns the state, wires PgnLib + Board + chess.js together.
 * The document is only ever READ (see Code.gs); nothing here writes to it.
 */
(function () {
  'use strict';
  var P = window.PgnLib;
  var $ = function (id) { return document.getElementById(id); };
  var NAG_TEXT = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!', 10: '=', 13: '\u221e', 14: '\u2a72', 15: '\u2a71', 16: '\u00b1', 17: '\u2213', 18: '+\u2212', 19: '\u2212+' };
  var PIECE_GLYPH = { q: '\u265b', r: '\u265c', b: '\u265d', n: '\u265e' };
  var POLL_MS = 3000;

  var S = {
    ctx: null,          // last document context from Code.gs
    list: [],           // games offered in the picker
    gi: -1,             // index in list of the loaded game
    game: null,         // parsed game
    cur: null,          // {line, i}  (i = -1: before the first move of line)
    explore: null,      // sandbox line (user moves that are not in the PGN)
    flipped: false,
    sel: null, targets: [],
    byId: {},
    follow: false, timer: null, busy: false, loadedHash: null, loadedStart: -1
  };
  var board;

  /* ------------------------------------------------------------ helpers */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h + ':' + s.length; }
  function cleanComment(c) {
    return String(c).replace(/\[%[^\]]*\]/g, '').replace(/\[#\]|\[D\]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function lineOneLine(c) { return cleanComment(c).replace(/\s*\n\s*/g, ' '); }
  function curFen() { return S.cur.i < 0 ? S.cur.line.startFen : S.cur.line.nodes[S.cur.i].fen; }
  function curNode() { return S.cur.i < 0 ? null : S.cur.line.nodes[S.cur.i]; }
  function chessOf(fen) { return new window.Chess(fen); }
  function call(c, a, b) { return (c[a] || c[b]).call(c); }
  function server(fn) {
    return new Promise(function (res, rej) {
      if (!window.google || !google.script || !google.script.run) { rej(new Error('This sidebar is not running inside Google Docs.')); return; }
      google.script.run.withSuccessHandler(res).withFailureHandler(function (e) { rej(e instanceof Error ? e : new Error(String(e && e.message || e))); })[fn]();
    });
  }
  function register(line) {
    line.nodes.forEach(function (n) { S.byId[n.id] = n; n.vars.forEach(register); });
  }
  function show(id, on) { $(id).classList.toggle('hidden', !on); }

  /* ------------------------------------------------------------ messages */
  function setMsg(kind, html) {
    var m = $('msg');
    if (!html) { m.className = 'msg hidden'; m.innerHTML = ''; return; }
    m.className = 'msg ' + kind; m.innerHTML = html;
  }
  function errorList(title, errors, kind) {
    return '<div class="title">' + esc(title) + '</div><ul>' + errors.map(function (e) { return '<li>' + esc(e.msg) + '</li>'; }).join('') + '</ul>';
  }

  /* ------------------------------------------------------------- loading */
  function load(opts) {
    opts = opts || {};
    if (S.busy) return Promise.resolve();
    S.busy = true;
    if (!opts.silent) setMsg('info', '<span class="spinner"></span>Reading the document\u2026');
    $('load').disabled = true;
    var keep = (S.game && S.cur && S.cur.line === S.game.main && opts.keepPos !== false) ? S.cur.i : null;
    return server('getDocumentContext').then(function (ctx) {
      S.ctx = ctx;
      pick(ctx, opts, keep);
    }).catch(function (e) {
      if (opts.silent && S.game) return;
      setMsg('error', '<div class="title">Could not read the document</div>' + esc(e.message || e) +
        '<br>Try again; if it keeps failing, see the troubleshooting section of the README (authorisation, or reopening the sidebar).');
    }).then(function () { S.busy = false; $('load').disabled = false; });
  }

  function usable(text) {
    var g;
    try { g = P.parseGame(text); } catch (e) { return false; }
    return g.main.nodes.length > 0 && !g.errors.some(function (e) { return e.fatal; }) ? g : false;
  }

  function pick(ctx, opts, keep) {
    var docGames = P.findGames(ctx.text || ''), idx = -1, list = docGames, source = '';
    if (!(ctx.text || '').trim()) {
      resetGame(); setMsg('info', 'The document is empty. Paste a PGN game into it, put the cursor inside the game and click <b>Load PGN</b>.'); return;
    }
    if (ctx.selection && ctx.selection.text && ctx.selection.text.trim()) {
      var sg = P.findGames(ctx.selection.text), ok = sg.length && usable(sg[0].text);
      if (ok) { list = sg; idx = 0; source = 'the selection'; }
      else {
        var di = P.gameAt(docGames, ctx.selection.offset);
        if (di >= 0) { idx = di; source = 'the game containing your selection'; }
      }
    }
    if (idx < 0 && !source && ctx.cursor) {
      var ci = P.gameAt(docGames, ctx.cursor.offset);
      if (ci >= 0) { idx = ci; source = 'the game at the cursor'; }
    }
    S.list = list;
    fillPicker(list, idx);
    if (idx < 0) {
      resetGame(true);
      if (!docGames.length) {
        setMsg('error', '<div class="title">No PGN game found in this document</div>Paste a game (PGN with a move list such as <code>1. e4 e5 2. Nf3 \u2026</code>, optionally with <code>[Event \u2026]</code> header lines), ' +
          'then put the cursor inside it or select it and click <b>Load PGN</b> again.');
      } else {
        setMsg('warn', '<div class="title">The cursor is not inside a PGN game</div>This document has ' + docGames.length + ' game' + (docGames.length > 1 ? 's' : '') +
          '. Click inside one of them (or select its text) and press <b>Load PGN</b>, or choose a game from the list below.');
        show('games', true);
      }
      return;
    }
    openGame(idx, source, keep);
  }

  function fillPicker(list, idx) {
    var sel = $('games');
    sel.innerHTML = '';
    if (idx < 0) { var o = document.createElement('option'); o.value = ''; o.textContent = 'Choose a game\u2026'; sel.appendChild(o); }
    list.forEach(function (g, i) {
      var o = document.createElement('option'); o.value = i; o.textContent = g.label; sel.appendChild(o);
    });
    sel.value = idx < 0 ? '' : String(idx);
    show('games', list.length > 1 || idx < 0 && list.length > 0);
  }

  function resetGame(keepPicker) {
    S.game = null; S.cur = null; S.explore = null; S.sel = null; S.targets = [];
    show('gameview', false);
    if (!keepPicker) show('games', false);
  }

  function openGame(i, source, keepIdx) {
    var g = S.list[i];
    var game = P.parseGame(g.text);
    S.gi = i; S.game = game; S.explore = null; S.byId = {}; S.sel = null; S.targets = [];
    S.loadedHash = hash(g.text); S.loadedStart = g.start;
    $('games').value = String(i);
    var fatal = game.errors.some(function (e) { return e.fatal; });
    if (fatal) {
      show('gameview', false);
      setMsg('error', errorList('This game cannot be shown', game.errors));
      return;
    }
    register(game.main);
    var startIdx = -1;
    if (keepIdx !== null && keepIdx !== undefined) startIdx = Math.min(keepIdx, game.main.nodes.length - 1);
    S.cur = { line: game.main, i: startIdx };
    show('gameview', true);
    $('load').textContent = 'Reload PGN';

    var real = game.errors.filter(function (e) { return e.level !== 'warn'; });
    var warns = game.errors.filter(function (e) { return e.level === 'warn'; });
    if (!game.main.nodes.length) {
      setMsg('error', '<div class="title">No moves could be read</div>' + (real.length ? errorList('', real).replace('<div class="title"></div>', '') : 'This text has a header but no move list.'));
    } else if (real.length) {
      setMsg('error', errorList('Problem' + (real.length > 1 ? 's' : '') + ' in this PGN \u2014 the part before the problem is shown', real));
    } else if (warns.length) {
      setMsg('warn', errorList('Note', warns));
    } else {
      setMsg('ok', 'Loaded ' + (source || 'game') + ' \u2014 ' + game.moveCount + ' moves' + (countVars(game.main) ? ', ' + countVars(game.main) + ' variation' + (countVars(game.main) > 1 ? 's' : '') : '') + '.');
    }
    renderInfo();
    renderAll();
  }
  function countVars(line) { var n = 0; line.nodes.forEach(function (x) { n += x.vars.length; x.vars.forEach(function (v) { n += countVars(v); }); }); return n; }

  /* ------------------------------------------------------------ rendering */
  function renderInfo() {
    var h = S.game.headers, g = S.game;
    var res = g.result || h.Result || '';
    var who = function (c, name, elo) {
      return '<span><span class="dot ' + c + '"></span>' + esc(name || 'Unknown') + (elo ? ' <span style="font-weight:400;color:#5f6368">' + esc(elo) + '</span>' : '') + '</span>';
    };
    var date = (h.Date || '').replace(/\.\?\?/g, '').replace(/^\?+$/, '');
    var meta = [h.Event, h.Site, date, h.Round && h.Round !== '-' && h.Round !== '?' ? 'Round ' + h.Round : ''].filter(function (x) { return x && x !== '?'; });
    var op = [h.ECO, h.Opening, h.Variation].filter(Boolean);
    $('ginfo').innerHTML = '<div class="players">' + who('w', h.White, h.WhiteElo) + '<span style="color:#9aa0a6">vs</span>' + who('b', h.Black, h.BlackElo) +
      (res ? '<span class="res">' + esc(res) + '</span>' : '') + '</div>' +
      (meta.length ? '<div class="meta">' + esc(meta.join(' \u00b7 ')) + '</div>' : '') +
      (op.length ? '<div class="meta">' + esc(op.join(' \u00b7 ')) + '</div>' : '') +
      (h.FEN ? '<div class="meta">Starts from a custom position (FEN)</div>' : '');
  }

  function renderAll() {
    renderBoard(); renderStatus(); renderNav(); renderComment(); renderAlts(); renderList(); renderExploreBar();
    $('fenText').textContent = curFen(); $('fenText').title = curFen();
  }

  function renderBoard() {
    var fen = curFen(), c = chessOf(fen), n = curNode(), check = null;
    if (call(c, 'isCheck', 'inCheck')) {
      var t = c.turn();
      c.board().forEach(function (row) { row.forEach(function (p) { if (p && p.type === 'k' && p.color === t) check = p.square; }); });
    }
    board.render({
      fen: fen, flipped: S.flipped, lastMove: n ? { from: n.from, to: n.to } : null,
      selected: S.sel, targets: S.targets, checkSq: check
    });
  }

  function renderStatus() {
    var c = chessOf(curFen()), el = $('status'), txt = '', cls = '';
    var turn = c.turn() === 'w' ? 'White' : 'Black';
    if (c.isCheckmate()) { txt = 'Checkmate \u2014 ' + (c.turn() === 'w' ? 'Black' : 'White') + ' wins'; cls = 'end'; }
    else if (c.isStalemate()) { txt = 'Stalemate \u2014 draw'; cls = 'end'; }
    else if (c.isInsufficientMaterial()) { txt = 'Draw \u2014 insufficient material'; cls = 'end'; }
    else if (c.isDraw()) { txt = 'Draw \u2014 fifty-move rule'; cls = 'end'; }
    else if (call(c, 'isCheck', 'inCheck')) { txt = turn + ' is in check'; cls = 'check'; }
    else txt = turn + ' to move';
    var l = S.cur.line;
    if (!l.explore && l === S.game.main && S.cur.i === l.nodes.length - 1 && S.game.result && l.nodes.length) txt += '  \u00b7  Game result: ' + S.game.result;
    el.textContent = txt; el.className = 'status ' + cls;
  }

  function renderNav() {
    var l = S.cur.line, i = S.cur.i;
    var atStart = (l === S.game.main && i < 0);
    $('bFirst').disabled = atStart;
    $('bPrev').disabled = i < 0 && !l.explore && !l.parentLine;
    $('bNext').disabled = i >= l.nodes.length - 1;
    $('bLast').disabled = i >= l.nodes.length - 1;
    $('bExit').disabled = !(l.explore || l.parentLine);
  }

  function renderComment() {
    var n = curNode(), txt = n ? n.comment : S.cur.line.lead;
    txt = txt ? cleanComment(txt) : '';
    var el = $('comment'); el.textContent = txt; show('comment', !!txt);
  }

  function altsAtCursor() {
    var l = S.cur.line, nxt = l.nodes[S.cur.i + 1];
    if (!nxt || !nxt.vars.length || l.explore) return null;
    return [nxt].concat(nxt.vars.map(function (v) { return v.nodes[0]; }).filter(Boolean));
  }
  function renderAlts() {
    var a = altsAtCursor(), el = $('alts');
    if (!a) { show('alts', false); return; }
    el.innerHTML = '<div class="lbl">Next move \u2014 main line and variations (\u2193 enters first variation)</div>' +
      a.map(function (n, k) { return '<button type="button" class="' + (k === 0 ? 'main' : '') + '" data-id="' + n.id + '">' + esc(P.fmtMove(n)) + (k === 0 ? ' (main)' : '') + '</button>'; }).join('');
    show('alts', true);
  }

  function lineHtml(line, depth) {
    var h = '', force = true;
    if (line.lead) { var lc = lineOneLine(line.lead); if (lc) h += '<span class="lead cmt">' + esc(lc) + '</span>'; }
    line.nodes.forEach(function (n) {
      var no = (n.color === 'w' || force) ? '<span class="no">' + n.moveNo + (n.color === 'w' ? '.' : '\u2026') + '</span>' : '';
      var nags = n.nags.map(function (g) { return NAG_TEXT[g] ? '<span class="nag">' + esc(NAG_TEXT[g]) + '</span>' : ''; }).join('');
      var isCur = (S.cur.line === line && S.cur.line.nodes[S.cur.i] === n);
      h += '<span class="mv' + (isCur ? ' cur' : '') + '" role="button" tabindex="0" data-id="' + n.id + '">' + no + '<span class="san">' + esc(n.san) + '</span>' + nags + '</span> ';
      force = false;
      var cm = n.comment ? lineOneLine(n.comment) : '';
      if (cm) { h += '<span class="cmt">' + esc(cm) + '</span> '; force = true; }
      n.vars.forEach(function (v) {
        h += '<div class="var d' + (depth + 1) + '">' + lineHtml(v, depth + 1) + '</div>'; force = true;
      });
    });
    return h;
  }
  function renderList() {
    var box = $('moves'), keepTop = box.scrollTop;
    var h = '<div class="line-main">' + lineHtml(S.game.main, 0) + (S.game.result ? ' <span class="cmt">' + esc(S.game.result) + '</span>' : '') + '</div>';
    if (S.explore) {
      h += '<div class="explore-list"><div class="lbl">Your exploration (not part of the PGN)</div><div class="line-main">' + lineHtml(S.explore, 0) + '</div></div>';
    }
    box.innerHTML = h;
    box.classList.toggle('nocmt', !$('showCmt').checked);
    var cur = box.querySelector('.mv.cur');
    box.scrollTop = keepTop;
    if (cur) {
      var top = cur.offsetTop - box.offsetTop, bot = top + cur.offsetHeight;
      if (top < box.scrollTop + 4) box.scrollTop = Math.max(0, top - 24);
      else if (bot > box.scrollTop + box.clientHeight - 4) box.scrollTop = bot - box.clientHeight + 24;
    }
  }
  function renderExploreBar() {
    var on = !!S.explore;
    show('explore', on);
  }

  /* ----------------------------------------------------------- navigation */
  function setCur(c) {
    if (S.explore && c.line !== S.explore) { S.explore = null; }
    S.cur = c; S.sel = null; S.targets = [];
    renderAll();
  }
  function goFirst() { setCur({ line: S.game.main, i: -1 }); }
  function goLast() { var l = S.cur.line; setCur({ line: l, i: l.nodes.length - 1 }); }
  function goNext() { var l = S.cur.line; if (S.cur.i < l.nodes.length - 1) setCur({ line: l, i: S.cur.i + 1 }); }
  function goPrev() {
    var l = S.cur.line;
    if (S.cur.i >= 0) setCur({ line: l, i: S.cur.i - 1 });
    else if (l.explore) setCur(l.returnTo);
    else if (l.parentLine) setCur({ line: l.parentLine, i: l.parentIdx - 1 });
  }
  function exitVariation() {
    var l = S.cur.line;
    if (l.explore) setCur(l.returnTo);
    else if (l.parentLine) setCur({ line: l.parentLine, i: l.parentIdx });
  }
  function enterVariation() {
    var a = altsAtCursor();
    if (a && a.length > 1) setCur({ line: a[1].line, i: 0 });
  }
  function goNode(id) { var n = S.byId[id] || findExplore(id); if (n) setCur({ line: n.line, i: n.idx }); }
  function findExplore(id) { return S.explore && S.explore.nodes.filter(function (n) { return String(n.id) === String(id); })[0]; }

  /* ------------------------------------------------------- playing moves */
  function onSquare(sq) {
    var c = chessOf(curFen());
    if (S.sel && S.targets.some(function (t) { return t.sq === sq; })) { tryMove(S.sel, sq, c); return; }
    var pc = c.get(sq);
    if (pc && pc.color === c.turn() && sq !== S.sel) {
      S.sel = sq;
      var seen = {};
      S.targets = c.moves({ square: sq, verbose: true }).filter(function (m) { if (seen[m.to]) return false; seen[m.to] = 1; return true; })
        .map(function (m) { return { sq: m.to, capture: !!m.captured || m.flags.indexOf('e') >= 0 }; });
    } else { S.sel = null; S.targets = []; }
    renderBoard();
  }
  function tryMove(from, to, c) {
    var ms = c.moves({ square: from, verbose: true }).filter(function (m) { return m.to === to; });
    if (!ms.length) return;
    if (ms.some(function (m) { return m.promotion; })) {
      askPromotion(c.turn(), function (p) { playMove(from, to, p); });
    } else playMove(from, to, null);
  }
  function askPromotion(color, cb) {
    var d = $('promo'); var row = d.querySelector('.row'); row.innerHTML = '';
    ['q', 'r', 'b', 'n'].forEach(function (p) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = PIECE_GLYPH[p] + '\uFE0E'; b.title = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[p];
      b.style.color = color === 'w' ? '#fff' : '#111'; b.style.webkitTextStroke = color === 'w' ? '1px #222' : '0';
      b.onclick = function () { show('promo', false); cb(p); };
      row.appendChild(b);
    });
    $('promoCancel').onclick = function () { show('promo', false); S.sel = null; S.targets = []; renderBoard(); };
    show('promo', true);
  }
  function playMove(from, to, promo) {
    var l = S.cur.line, nxt = l.nodes[S.cur.i + 1];
    var cands = nxt ? [nxt].concat(nxt.vars.map(function (v) { return v.nodes[0]; })).filter(Boolean) : [];
    for (var k = 0; k < cands.length; k++) {
      if (cands[k].from === from && cands[k].to === to && (cands[k].promotion || null) === (promo || null)) {
        setCur({ line: cands[k].line, i: cands[k].idx }); return;
      }
    }
    var node;
    try { node = P.makeNode(curFen(), { from: from, to: to, promotion: promo || undefined }); }
    catch (e) { S.sel = null; S.targets = []; renderBoard(); return; }
    var line;
    if (l.explore) { line = l; line.nodes.length = S.cur.i + 1; }
    else { line = P.newLine(curFen()); line.explore = true; line.returnTo = { line: S.cur.line, i: S.cur.i }; S.explore = line; }
    node.line = line; node.idx = line.nodes.length; line.nodes.push(node);
    S.cur = { line: line, i: node.idx }; S.sel = null; S.targets = [];
    renderAll();
  }

  /* ---------------------------------------------------------- follow mode */
  function setFollow(on) {
    S.follow = on;
    clearInterval(S.timer);
    if (on) S.timer = setInterval(poll, POLL_MS);
  }
  function poll() {
    if (S.busy || document.hidden || !S.follow) return;
    S.busy = true;
    server('getDocumentContext').then(function (ctx) {
      S.ctx = ctx;
      var games = P.findGames(ctx.text || ''), ci = ctx.cursor ? P.gameAt(games, ctx.cursor.offset) : -1;
      if (ci < 0) return;
      var g = games[ci], h = hash(g.text);
      var same = S.game && S.loadedStart === g.start && S.loadedHash === h && S.list === S.list && S.list.length === games.length && S.list[S.gi] && S.list[S.gi].text === g.text;
      if (same) return;
      var keep = (S.game && S.cur && S.cur.line === S.game.main && S.loadedStart === g.start) ? S.cur.i : null;
      S.list = games; fillPicker(games, ci); openGame(ci, 'the game at the cursor', keep);
    }).catch(function () { /* silent: next tick retries */ }).then(function () { S.busy = false; });
  }

  /* --------------------------------------------------------------- wiring */
  function copyFen() {
    var t = curFen(), done = function () { var b = $('copyFen'); b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy FEN'; }, 1200); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, fallback); } else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { window.prompt('Copy the FEN:', t); }
      document.body.removeChild(ta);
    }
  }

  function init() {
    board = new window.Board($('board'), { onSquare: onSquare });
    $('load').onclick = function () { load({}); };
    $('games').onchange = function () {
      var v = this.value; if (v === '') return;
      openGame(parseInt(v, 10), 'game ' + (parseInt(v, 10) + 1));
    };
    $('follow').onchange = function () { setFollow(this.checked); };
    $('showCmt').onchange = function () { $('moves').classList.toggle('nocmt', !this.checked); };
    $('bFirst').onclick = goFirst; $('bPrev').onclick = goPrev; $('bNext').onclick = goNext; $('bLast').onclick = goLast;
    $('bExit').onclick = exitVariation;
    $('bFlip').onclick = function () { S.flipped = !S.flipped; if (S.game) renderBoard(); };
    $('discard').onclick = function () { var r = S.explore && S.explore.returnTo; if (r) setCur(r); };
    $('copyFen').onclick = copyFen;
    $('moves').addEventListener('click', function (ev) { var t = ev.target.closest('.mv'); if (t) goNode(t.getAttribute('data-id')); });
    $('moves').addEventListener('keydown', function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('mv')) { ev.preventDefault(); goNode(ev.target.getAttribute('data-id')); } });
    $('alts').addEventListener('click', function (ev) { var t = ev.target.closest('button'); if (t) goNode(t.getAttribute('data-id')); });
    document.addEventListener('keydown', function (ev) {
      if (!S.game || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var tag = ev.target && ev.target.tagName;
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!$('promo').classList.contains('hidden')) { if (ev.key === 'Escape') $('promoCancel').click(); return; }
      var k = ev.key, used = true;
      if (k === 'ArrowLeft') goPrev(); else if (k === 'ArrowRight') goNext();
      else if (k === 'Home') goFirst(); else if (k === 'End') goLast();
      else if (k === 'ArrowUp') exitVariation(); else if (k === 'ArrowDown') enterVariation();
      else if (k === 'f' || k === 'F') $('bFlip').click();
      else if (k === 'Escape') { S.sel = null; S.targets = []; renderBoard(); }
      else used = false;
      if (used) ev.preventDefault();
    });
    window.__pgn = { S: S, load: load };   // handy for debugging / tests
    load({ silent: false });
  }
  document.addEventListener('DOMContentLoaded', init);
})();
