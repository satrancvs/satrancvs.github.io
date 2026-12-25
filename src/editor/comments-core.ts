// Yazı yorumları (Google Docs'taki gibi): metnin bir aralığına bağlı, yazıya (.md) girmeyen notlar.
// Dosyanın meta'sında saklanır (siteye aktarılmaz). Konumlar düzenleme sırasında CodeMirror'da kayar; yeniden açılışta alıntı metninden bulunur.
export type Reply = { id: string; text: string; time: number };
export type Cmt = { id: string; from: number; to: number; quote: string; text: string; time: number; resolved?: boolean; replies?: Reply[] };
export type CRange = { id: string; from: number; to: number };

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);

/** Belgede alıntı metnini bulur: kayıtlı konumda duruyorsa orada, değilse konuma en yakın geçişte; yoksa null (metin silinmiş). */
export function reanchor(doc: string, c: { from: number; to: number; quote: string }): { from: number; to: number } | null {
  if (!c.quote) return null;
  if (c.from >= 0 && doc.slice(c.from, c.to) === c.quote) return { from: c.from, to: c.to };
  let best = -1;
  for (let i = doc.indexOf(c.quote); i >= 0; i = doc.indexOf(c.quote, i + 1)) {
    if (best < 0 || Math.abs(i - c.from) < Math.abs(best - c.from)) best = i;
  }
  return best < 0 ? null : { from: best, to: best + c.quote.length };
}

/** Meta'daki yorum konumlarını editörün bildirdiği konumlarla eşitler; değişen yoksa aynı diziyi döndürür. */
export function applyRanges(list: Cmt[], ranges: CRange[]): Cmt[] {
  const byId = new Map(ranges.map((r) => [r.id, r]));
  let changed = false;
  const out = list.map((c) => { const r = byId.get(c.id); if (r && (r.from !== c.from || r.to !== c.to)) { changed = true; return { ...c, from: r.from, to: r.to }; } return c; });
  return changed ? out : list;
}

export const isOrphan = (c: Cmt) => c.from < 0;
