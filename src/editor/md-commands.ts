// Ribbon / menü komutları: seçime Markdown uygulama.
import type { EditorView } from '@codemirror/view';

export function wrap(view: EditorView, before: string, after = before, placeholder = 'metin') {
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to) || placeholder;
  // Zaten sarılıysa kaldır.
  const around = view.state.sliceDoc(Math.max(0, from - before.length), Math.min(view.state.doc.length, to + after.length));
  if (from !== to && around === before + sel + after) {
    view.dispatch({ changes: { from: from - before.length, to: to + after.length, insert: sel }, selection: { anchor: from - before.length, head: from - before.length + sel.length } });
  } else {
    view.dispatch({ changes: { from, to, insert: before + sel + after }, selection: { anchor: from + before.length, head: from + before.length + sel.length } });
  }
  view.focus();
}

export function linePrefix(view: EditorView, prefix: string) {
  const { from, to } = view.state.selection.main;
  const a = view.state.doc.lineAt(from).number;
  const b = view.state.doc.lineAt(to).number;
  const changes = [];
  for (let n = a; n <= b; n++) {
    const l = view.state.doc.line(n);
    const m = l.text.match(/^(#{1,6}\s+|>\s?|-\s+|\d+\.\s+)/);
    const hasSame = l.text.startsWith(prefix);
    changes.push({ from: l.from, to: l.from + (m && !hasSame ? m[0].length : hasSame ? prefix.length : 0), insert: hasSame ? '' : prefix });
  }
  view.dispatch({ changes });
  view.focus();
}

/** Ayrı bir paragraf (boş satırlarla çevrili) olarak ekler; imleç bir paragrafın ortasındaysa o paragrafın sonuna gider. */
export function insertBlock(view: EditorView, text: string) {
  const doc = view.state.doc.toString();
  const pos = view.state.selection.main.to;
  const after = doc.slice(pos);
  const m = after.match(/\n[ \t]*\n/);
  const end = m ? pos + (m.index ?? 0) : doc.length;
  const lead = end === 0 ? '' : '\n\n';
  const insert = `${lead}${text}${m ? '' : '\n'}`;
  view.dispatch({ changes: { from: end, insert }, selection: { anchor: end + lead.length + text.length }, scrollIntoView: true });
  view.focus();
}

export function insertAtCursor(view: EditorView, text: string) {
  const { from, to } = view.state.selection.main;
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
  view.focus();
}

export const BLOCKS = {
  fen: '[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]',
  game: '[Event "Etkinlik"]\n[Site "Yer"]\n[Date "2026.01.01"]\n[White "Beyaz"]\n[Black "Siyah"]\n[Result "*"]\n\n1. e4 e5 *',
  player: '[Event "Etkinlik"]\n[Site "Yer"]\n[Date "2026.01.01"]\n[White "Beyaz"]\n[Black "Siyah"]\n[Result "*"]\n[View "player"]\n\n1. e4 e5 *',
  study: '[Event "Etkinlik"]\n[Site "Yer"]\n[Date "2026.01.01"]\n[White "Beyaz"]\n[Black "Siyah"]\n[Result "*"]\n[View "study"]\n\n1. e4 e5 *',
  quote: '> Alıntı metni.\n>\n> — Kaynak',
  poem: '> [şiir]\n> Birinci dize,<br>\n> ikinci dize.\n>\n> — Şair',
  images: '![Açıklama](images/birinci.jpg "Altyazı")\n![Açıklama](images/ikinci.jpg "Altyazı")',
  table: '| Sütun 1 | Sütun 2 |\n| --- | --- |\n| Hücre | Hücre |\n| Hücre | Hücre |',
  hr: '***',
  fens: '[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]\n[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"]',
  exercise: '> **ÇALIŞMA 1.1** Soru metni.',
  image: '![Açıklama](images/dosya.jpg "Altyazı")',
  more: 'Devamı gelecek. Kaçırmamak için [bültene abone olun](/#bulten).',
};

/** YouTube adresinden (watch, youtu.be, shorts, embed) sitenin video bloğu; adres tanınmazsa null. Adresteki başlangıç saniyesi (t / start) korunur. */
export function videoBlock(url: string): string | null {
  const id = url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/)?.[1];
  if (!id) return null;
  const t = url.match(/[?&](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?(?=&|#|$)/);
  const sec = t ? Number(t[1] ?? 0) * 3600 + Number(t[2] ?? 0) * 60 + Number(t[3] ?? 0) : 0;
  return `<figure class="video-embed">\n<iframe src="https://www.youtube.com/embed/${id}${sec ? `?start=${sec}` : ''}" title="Video başlığı" allowfullscreen loading="lazy"></iframe>\n<figcaption>Video açıklaması</figcaption>\n</figure>`;
}
