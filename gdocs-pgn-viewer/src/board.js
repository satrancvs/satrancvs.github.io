/*
 * SVG chessboard (no external library).  Pure rendering + click reporting;
 * all chess rules live in chess.js, never here.
 *
 *   var b = new Board(containerEl, { onSquare: function (sq) {} });
 *   b.render({ fen, flipped, lastMove: {from,to}, selected: 'e2', targets: [{sq, capture}], checkSq: 'e1' });
 */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var GLYPH = { k: '\u265a', q: '\u265b', r: '\u265c', b: '\u265d', n: '\u265e', p: '\u265f' };
  var FILES = 'abcdefgh';

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function Board(container, opts) {
    this.opts = opts || {};
    this.svg = el('svg', { viewBox: '0 0 80 80', class: 'board-svg', role: 'img', 'aria-label': 'Chessboard' });
    container.appendChild(this.svg);
    var self = this;
    this.svg.addEventListener('click', function (ev) {
      var sq = self._squareAt(ev);
      if (sq && self.opts.onSquare) self.opts.onSquare(sq);
    });
    this.flipped = false;
  }

  Board.prototype._squareAt = function (ev) {
    var r = this.svg.getBoundingClientRect();
    var x = Math.floor((ev.clientX - r.left) / r.width * 8);
    var y = Math.floor((ev.clientY - r.top) / r.height * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    var f = this.flipped ? 7 - x : x, rk = this.flipped ? y : 7 - y;
    return FILES[f] + (rk + 1);
  };

  Board.prototype._xy = function (sq) {
    var f = FILES.indexOf(sq[0]), rk = parseInt(sq[1], 10) - 1;
    return { x: (this.flipped ? 7 - f : f) * 10, y: (this.flipped ? rk : 7 - rk) * 10 };
  };

  Board.prototype.render = function (s) {
    var svg = this.svg, self = this;
    this.flipped = !!s.flipped;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var placement = s.fen.split(' ')[0].split('/');
    var map = {};
    placement.forEach(function (row, i) {
      var f = 0;
      for (var c = 0; c < row.length; c++) {
        var ch = row[c];
        if (/\d/.test(ch)) f += parseInt(ch, 10);
        else { map[FILES[f] + (8 - i)] = ch; f++; }
      }
    });
    var tgt = {};
    (s.targets || []).forEach(function (t) { tgt[t.sq] = t; });

    // squares
    for (var rk = 0; rk < 8; rk++) for (var fl = 0; fl < 8; fl++) {
      var sq = FILES[fl] + (rk + 1), p = this._xy(sq);
      var light = (fl + rk) % 2 === 1;
      var cls = 'sq ' + (light ? 'light' : 'dark');
      if (s.lastMove && (sq === s.lastMove.from || sq === s.lastMove.to)) cls += ' last';
      if (s.selected === sq) cls += ' selected';
      el('rect', { x: p.x, y: p.y, width: 10, height: 10, class: cls, 'data-sq': sq }, svg);
    }
    if (s.checkSq) {
      var cp = this._xy(s.checkSq);
      el('circle', { cx: cp.x + 5, cy: cp.y + 5, r: 5.2, class: 'check' }, svg);
    }
    // coordinates
    for (var i = 0; i < 8; i++) {
      var fch = this.flipped ? FILES[7 - i] : FILES[i];
      var rch = this.flipped ? i + 1 : 8 - i;
      var t1 = el('text', { x: i * 10 + 9.2, y: 79, class: 'coord ' + (i % 2 === 1 ? 'on-light' : 'on-dark'), 'text-anchor': 'end' }, svg);
      t1.textContent = fch;
      var t2 = el('text', { x: 0.8, y: i * 10 + 3.4, class: 'coord ' + (i % 2 === 0 ? 'on-light' : 'on-dark') }, svg);
      t2.textContent = rch;
    }
    // pieces
    Object.keys(map).forEach(function (sq) {
      var ch = map[sq], white = ch === ch.toUpperCase(), p = self._xy(sq);
      var t = el('text', {
        x: p.x + 5, y: p.y + 7.6, class: 'piece ' + (white ? 'w' : 'b'), 'text-anchor': 'middle', 'data-sq': sq
      }, svg);
      t.textContent = GLYPH[ch.toLowerCase()] + '\uFE0E';
    });
    // legal-move hints (drawn above pieces, clicks fall through to the board)
    (s.targets || []).forEach(function (t) {
      var p = self._xy(t.sq);
      if (t.capture) el('circle', { cx: p.x + 5, cy: p.y + 5, r: 4.4, class: 'hint-cap' }, svg);
      else el('circle', { cx: p.x + 5, cy: p.y + 5, r: 1.6, class: 'hint' }, svg);
    });
  };

  root.Board = Board;
})(window);
