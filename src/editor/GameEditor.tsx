import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FlipVertical, Trash2 } from 'lucide-react';
import MiniBoard from './MiniBoard';
import EnginePanel from './EnginePanel';
import { Chess } from 'chess.js';
import { find, gameAt, lastId, nodeById, parseMovetext, playMove, removeFrom, step, writeMovetext, type Line, type PNode, type Tree } from './pgn-tree';
import { setTag, tagValue, type GameRef } from './doc-chunks';
import { PASTE_URL, analysisUrl } from './lichess';

const SUF = ['!', '?', '!!', '??', '!?', '?!'];
const EVAL = ['=', '∞', '⩲', '⩱', '±', '∓', '+-', '-+', '□'];
const TAGS: [string, string][] = [['White', 'Beyaz'], ['Black', 'Siyah'], ['WhiteElo', 'Beyaz Elo'], ['BlackElo', 'Siyah Elo'], ['Event', 'Etkinlik'], ['Site', 'Yer'], ['Date', 'Tarih'], ['Round', 'Tur'], ['Result', 'Sonuç']];

/** İmlecin bulunduğu oyun için Lichess Study benzeri düzenleyici: tahtada hamle, varyant, yorum, işaret. Değişiklik PGN metnine geri yazılır. */
export default function GameEditor({ gref, onReplace }: { gref: GameRef; onReplace: (from: number, to: number, text: string) => void }) {
  const header = gref.header.text;
  const fen = tagValue(header, 'FEN');
  const movesText = gref.moves?.text ?? '';
  const [sel, setSel] = useState(0);
  const [flip, setFlip] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [best, setBest] = useState<[string, string] | null>(null);
  // Ağaç yalnızca metin dışarıdan değişince yeniden okunur; kendi yazdığımız metin için aynı ağaç kullanılır.
  const cache = useRef<{ text: string; fen?: string; tree: Tree } | null>(null);
  const tree: Tree = useMemo(() => {
    if (cache.current && cache.current.text === movesText && cache.current.fen === fen) return cache.current.tree;
    return parseMovetext(movesText, fen || undefined);
  }, [movesText, fen]);
  useEffect(() => { setSel(0); }, [gref.header.from, fen]);

  const found = find(tree, sel) ?? find(tree, 0)!;
  const node = nodeById(tree, sel);
  const game = gameAt(tree, found.seq);
  const lastMove = useMemo(() => {
    if (!node || !found.seq.length) return null;
    try { const g = gameAt(tree, found.seq.slice(0, -1)); const mv = g?.move(found.seq[found.seq.length - 1]); return mv ? ([mv.from, mv.to] as [string, string]) : null; } catch { return null; }
  }, [tree, sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (t: Tree, nextSel = sel, newHeader = header) => {
    const mt = writeMovetext(t);
    const full = `${newHeader}\n\n${mt}`;
    cache.current = { text: mt, fen, tree: t };
    onReplace(gref.from, gref.to, full);
    setSel(nextSel);
  };
  const edit = (fn: (n: PNode) => void) => { if (node) { fn(node); commit(tree); } };

  const play = (from: string, to: string, promo?: string) => {
    const id = playMove(tree, sel, from, to, promo);
    if (id == null) return;
    commit(tree, id);
  };
  const toggleSuf = (s: string) => edit((n) => { n.suf = n.suf === s ? '' : s; });
  const toggleMark = (s: string) => edit((n) => { n.marks = n.marks.includes(s) ? n.marks.filter((x) => x !== s) : [...n.marks.filter((x) => !EVAL.includes(x)), s]; });
  const setComment = (input: string) => {
    const v = input.replace(/[{}]/g, '');
    const raw = v.trim() ? ` ${v.trim()} ` : '';
    if (node) { node.comments = raw ? [raw] : []; if (node.seq) node.seq = node.seq.filter((x) => x !== 'c' || raw); commit(tree); }
    else { tree.root.lead = raw ? [raw] : []; commit(tree); }
  };
  const del = () => { if (node) { const id = removeFrom(tree, sel); commit(tree, id); } };
  const comment = node ? node.comments.map((c) => c.trim()).join('\n\n') : tree.root.lead.map((c) => c.trim()).filter((x) => !/^\[/.test(x)).join('\n\n');
  const addMarker = (m: string) => {
    const cur = comment;
    setComment(cur ? `${cur} ${m}` : m);
  };
  const setHeaderTag = (name: string, value: string) => commit(tree, sel, setTag(header, name, value));
  const setView = (v: string) => commit(tree, sel, setTag(header, 'View', v));

  const turn = game?.turn();
  const status = game ? (game.isCheckmate() ? 'Mat' : game.isStalemate() ? 'Pat' : game.inCheck() ? 'Şah' : turn === 'w' ? 'Beyaz oynar' : 'Siyah oynar') : 'Geçersiz konum';
  const title = tagValue(header, 'White') || tagValue(header, 'Black') ? `${tagValue(header, 'White') ?? '?'} – ${tagValue(header, 'Black') ?? '?'}` : tagValue(header, 'Event') || 'Oyun';

  return (
    <div className="ed-game">
      <div className="ed-panel-title"><b>{title}</b><span>{status}</span></div>
      <div className="ed-board-row">
        <MiniBoard fen={game?.fen() ?? 'start'} flip={flip} last={lastMove} arrow={best} onMove={play} size={320} />
      </div>
      <div className="ed-toolbar">
        <button title="Başa" onClick={() => setSel(0)}><ChevronsLeft size={16} /></button>
        <button title="Geri" onClick={() => setSel(step(tree, sel, -1))}><ChevronLeft size={16} /></button>
        <button title="İleri" onClick={() => setSel(step(tree, sel, 1))}><ChevronRight size={16} /></button>
        <button title="Sona" onClick={() => setSel(lastId(tree))}><ChevronsRight size={16} /></button>
        <button title="Tahtayı çevir" onClick={() => setFlip(!flip)}><FlipVertical size={16} /></button>
        {game && <a className="ed-li" href={analysisUrl(game.fen())} target="_blank" rel="noopener noreferrer" title="Bu konumu Lichess analiz tahtasında aç">Lichess’te aç ↗</a>}
        <a className="ed-li" href={PASTE_URL} target="_blank" rel="noopener noreferrer" title="Oyunun PGN’ini panoya kopyalar ve Lichess’in yapıştırma sayfasını açar" onClick={() => { void navigator.clipboard?.writeText(`${header}\n\n${movesText}`); }}>PGN’i Lichess’e ↗</a>
        <button title="Bu hamleyi ve sonrasını sil" onClick={del} disabled={!node}><Trash2 size={16} /></button>
      </div>
      <EnginePanel fen={game?.fen() ?? ''} onBest={setBest} />
      <div className="ed-moves">
        {!gref.moves && <p className="ed-hint">Bu oyunun hamle metni yok. Tahtada bir hamle oynayın.</p>}
        <MoveLine line={tree.root} ply={startPly(tree.fen)} sel={sel} onSel={setSel} main />
        {tree.result && <span className="ed-res">{tree.result}</span>}
      </div>
      <div className="ed-annot">
        <div className="ed-lbl">Hamle işareti</div>
        <div className="ed-chips">
          {SUF.map((s) => <button key={s} className={node?.suf === s ? 'on' : ''} disabled={!node} onClick={() => toggleSuf(s)}>{s}</button>)}
          {EVAL.map((s) => <button key={s} className={node?.marks.includes(s) ? 'on' : ''} disabled={!node} onClick={() => toggleMark(s)}>{s}</button>)}
        </div>
        <div className="ed-lbl">Yorum {node ? `(${found.seq[found.seq.length - 1]})` : '(oyun başı)'}</div>
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Bu hamleye yorum ekleyin… (boş satır = yeni paragraf, ### Başlık)" rows={5} />
        <div className="ed-chips">
          <button disabled={!node} onClick={() => addMarker('[D]')} title="Bu konuma diyagram">[D] diyagram</button>
          <button disabled={!node} onClick={() => addMarker('[P]')} title="Bu konumdan bulmaca">[P] bulmaca</button>
        </div>
      </div>
      <div className="ed-annot">
        <div className="ed-lbl">Görünüm</div>
        <div className="ed-chips">
          {[['', 'Metin (<pgn>)'], ['player', 'Oynatıcı'], ['study', 'Çalışma']].map(([v, l]) => (
            <button key={v} className={(tagValue(header, 'View') ?? '') === v ? 'on' : ''} onClick={() => setView(v)}>{l}</button>
          ))}
        </div>
        <button className="ed-link" onClick={() => setShowTags(!showTags)}>{showTags ? 'Künyeyi gizle' : 'Künyeyi düzenle'}</button>
        {showTags && (
          <div className="ed-tags">
            {TAGS.map(([k, l]) => (
              <label key={k}><span>{l}</span><input defaultValue={tagValue(header, k) ?? ''} onBlur={(e) => e.target.value !== (tagValue(header, k) ?? '') && setHeaderTag(k, e.target.value)} /></label>
            ))}
            <label><span>FEN</span><input defaultValue={fen ?? ''} placeholder="başlangıç konumu" onBlur={(e) => { const v = e.target.value.trim(); if (v === (fen ?? '')) return; if (v) { try { new Chess(v); } catch { return; } } const h = setTag(setTag(header, 'SetUp', v ? '1' : ''), 'FEN', v); onReplace(gref.from, gref.to, movesText ? `${h}\n\n${movesText}` : h); }} /></label>
          </div>
        )}
      </div>
    </div>
  );
}

const startPly = (fen: string) => { const p = fen.split(/\s+/); return ((parseInt(p[5] ?? '1', 10) || 1) - 1) * 2 + (p[1] === 'b' ? 1 : 0); };

function MoveLine({ line, ply, sel, onSel, main }: { line: Line; ply: number; sel: number; onSel: (id: number) => void; main?: boolean }) {
  let needNum = true;
  return (
    <span className={main ? 'ml-main' : 'ml-var'}>
      {line.lead.map((c) => c.trim()).filter((c) => !/^\[/.test(c)).map((c, i) => <em key={i} className="ml-c">{c.slice(0, 60)}</em>)}
      {line.nodes.map((n, i) => {
        const p = ply + i;
        const num = p % 2 === 0 ? `${p / 2 + 1}.` : needNum || i === 0 ? `${(p - 1) / 2 + 1}...` : '';
        needNum = n.comments.length > 0 || n.vars.length > 0;
        return (
          <span key={n.id}>
            {num && <span className="ml-n">{num}</span>}
            <button className={`ml-m ${n.id === sel ? 'on' : ''}`} onClick={() => onSel(n.id)}>{n.san}{n.suf}{n.marks.length ? ` ${n.marks.join(' ')}` : ''}</button>
            {n.comments.length > 0 && <em className="ml-c" title={n.comments.map((c) => c.trim()).join('\n\n')}> 💬 </em>}
            {n.vars.map((v, k) => <span key={k} className="ml-v">(<MoveLine line={v} ply={p} sel={sel} onSel={onSel} />)</span>)}
          </span>
        );
      })}
    </span>
  );
}
