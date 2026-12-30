// Lichess Study → yazı: her bölüm bir ara başlık, ilk hamleden önceki açıklama paragraf, hamleler oyun, hamlesiz konum diyagram olur. Saf modül: tests/editor-study.test.js.
export type Study = { title: string; md: string; chapters: number; games: number; diagrams: number; black: number; variants: number; lost: number };

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MARK = /\[%(?:cal|csl)\s[^\]]*\]/g;
const tagsOf = (h: string) => Object.fromEntries([...h.matchAll(/^\[(\w+)\s+"(.*)"\]\s*$/gm)].map((m) => [m[1], m[2].replace(/\\(["\\])/g, '$1')])) as Record<string, string>;
const known = (s?: string) => (s && !/^\?+$/.test(s.trim()) ? s.trim() : '');
/** Yorum metni: saat, değerlendirme ve yazar işaretleri atılır, oklar ve paragraf araları kalır. */
const clean = (c: string) => c.replace(/\[%(?!cal\s|csl\s)[^\]]*\]/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** Study'deki düz metin Markdown'da olduğu gibi görünsün (bağlantılara dokunulmaz). */
const escape = (s: string) => s.split(/(https?:\/\/\S+)/).map((x, i) => (i % 2 ? x : x.replace(/([*`]|==|<(?=[a-z/!]))/gi, '\\$1').replace(/(^|\s)_(?=\S)/g, '$1\\_'))).join('');
/** İlk hamleden önceki yorum → paragraflar; `- ` satırları liste kalır. */
export function prose(text: string): string {
  return text.split(/\n{2,}/).map((par) => {
    let list = false; return par.split('\n').map((l, i) => {
      const li = l.match(/^[-•*]\s+(.*)$/); const s = li ? `- ${escape(li[1])}` : escape(l).replace(/^([#>])/, '\\$1').replace(/^(\d+)\.(?=\s|\d|\.|[A-Za-z])/, '$1\\.'); const sep = !i ? '' : li && list ? '\n' : li || list ? '\n\n' : '<br>'; list = !!li; return sep + s;
    }).join('');
  }).filter(Boolean).join('\n\n');
}

/** `chapter`: bağlantı tek bir bölümü gösteriyorsa yazının başlığı bölümün adıdır. `board`: oyunlar tahtalı (`[View "study"]`) olsun. */
export function studyToMarkdown(pgn: string, { chapter = false, board = false } = {}): Study {
  const parts = pgn.replace(/\r/g, '').trim().split(/\n{2,}(?=\[Event "[^\n]*"\]\n\[)/).filter((p) => p.startsWith('[Event '));
  const out: string[] = []; const r: Study = { title: '', md: '', chapters: parts.length, games: 0, diagrams: 0, black: 0, variants: 0, lost: 0 };
  for (const part of parts) {
    const cut = part.search(/\n\s*\n/); const t = tagsOf(cut < 0 ? part : part.slice(0, cut)); let body = cut < 0 ? '' : part.slice(cut).trim();
    const name = (t.ChapterName || t.Event || '').trim(); const study = t.StudyName || t.Event || ''; r.title ||= chapter ? name : study;
    if (parts.length > 1) out.push(`### ${name.replace(/[*_`]/g, ' ').replace(/\s+/g, ' ').trim() || 'Bölüm'}`);
    const lead: string[] = []; for (let m; (m = body.match(/^\{([^}]*)\}\s*/)); body = body.slice(m[0].length)) lead.push(clean(m[1]));
    const marks = lead.flatMap((c) => c.match(MARK) ?? []).join(' '); const intro = lead.map((c) => clean(c.replace(MARK, ''))).filter(Boolean).join('\n\n'); if (intro) out.push(prose(intro));
    body = body.replace(/\{([^}]*)\}/g, (_, c: string) => { const x = clean(c); return x ? `{ ${x} }` : ''; }).split(/(\{[^}]*\})/).map((x, i) => (i % 2 ? x : x.replace(/\s+/g, ' '))).join('').trim();
    const white = known(t.White); const black = known(t.Black); const fen = t.FEN && t.FEN !== START ? t.FEN : ''; const moves = /\d+\.+\s*\S/.test(body.replace(/\{[^}]*\}/g, ''));
    if (t.Variant && !/^(Standard|From Position)$/i.test(t.Variant)) r.variants++;
    if (t.Orientation === 'black' && (fen || moves)) r.black++;
    if (!moves) {
      if (fen || marks) { r.diagrams++; out.push(`[FEN "${fen || START}"]${marks ? `\n{ ${marks} }` : ''}`); if (white || black) out.push(`*${[white, black].filter(Boolean).join(' – ')}*`); }
      continue;
    }
    r.games++; const q = (k: string, v: string) => (v ? [`[${k} "${v.replace(/"/g, '’')}"]`] : []); const named = !!(white || black);
    // Lichess tarih olarak çoğu kez bölümün oluşturulduğu günü yazar: o, oyunun tarihi değildir.
    const head = [`[Event "${(named ? study : name).replace(/"/g, '’')}"]`, ...(named ? [...(/lichess\.org/.test(t.Site ?? '') ? [] : q('Site', known(t.Site))), ...(t.Date && t.Date !== t.UTCDate && /^\d/.test(t.Date) ? q('Date', t.Date) : []), ...q('White', white || '?'), ...q('Black', black || '?'), ...q('WhiteElo', known(t.WhiteElo)), ...q('BlackElo', known(t.BlackElo))] : []), `[Result "${known(t.Result) || '*'}"]`, ...(fen ? ['[SetUp "1"]', `[FEN "${fen}"]`] : []), ...(board ? ['[View "study"]'] : [])];
    if (marks && !fen && !board) r.lost++; // başlangıç dizilişinde diyagram çizilmez, okların yeri yok
    out.push(head.join('\n'), `${marks && (fen || board) ? `{ ${marks} } ` : ''}${body}`);
  }
  r.md = out.length ? `${out.join('\n\n')}\n` : ''; return r;
}
