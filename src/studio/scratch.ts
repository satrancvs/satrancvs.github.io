// Yazıya bağlı olmayan çalışmalar: boş kartlarla sıfırdan görsel hazırlama. Saf modül: tests/studio-scratch.test.js.
import { extract, type Entry, type Material } from './extract.ts';
import { blank, FORMAT, plainTitle, type Format, type Kind, type Slide } from './slides.ts';

/** Çalışmanın kimliği (`?yazi=bos-…`); her “Boş kartlarla başla” yeni bir tane açar. */
const ID = /^bos-[a-z0-9]+$/;
export const isScratch = (id: string) => ID.test(id);
export const newScratch = () => `bos-${Date.now().toString(36)}`;
export const scratchEntry = (id: string): Entry => ({ id, slug: '', title: 'Boş kartlar', author: '' });

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const emptyCard = (kind: Kind): Slide => blank(kind, kind === 'konum' || kind === 'oyun' ? { fen: START } : {});
export const scratchSlides = (f: Format): Slide[] => (FORMAT[f].shape === 'post' || FORMAT[f].video ? (['kapak', 'metin', 'kapanis'] as Kind[]) : (['kapak'] as Kind[])).map(emptyCard);

/** Yapıştırılan PGN'deki oyunlar (başlıksız, yalnızca hamle metni de olur). */
export function scratchMaterial(id: string, pgn: string): Material {
  const t = pgn.replace(/\r/g, '').trim(); const m = extract(scratchEntry(id), t && !/^\[/.test(t) ? `[Event ""]\n\n${t}` : t.replace(/^\[(?!Event |FEN )/, '[Event ""]\n['));
  return { ...m, boards: m.boards.map((b) => ({ ...b, name: b.name.replace(/\?+/g, '').replace(/^[ ·–]+|[ ·–]+$/g, '') || 'Oyun' })) };
}

/** Karta henüz hiçbir şey yazılmamış ve konmamışsa önizlemede soluk örnek yazılar gösterilir (tahtalı kartlarda gerek yok). */
export const untouched = (s: Slide) => s.kind !== 'konum' && s.kind !== 'oyun' && ![s.label, s.title, s.body, s.source, s.photo, s.button].some((x) => x.trim());
const TITLE: Partial<Record<Kind, string>> = { kapak: 'Başlığınızı\n*buraya yazın*', metin: 'Metninizi *buraya yazın.*', alinti: 'Alıntıyı buraya yazın.', fotograf: 'Fotoğraf seçin,\n*metnini yazın*', kapanis: 'Kapanış cümleniz\n*buraya*', liste: 'İçindekiler' };
export const ghostOf = (s: Slide): Slide => ({
  ...s, label: 'ÜST ETİKET', title: TITLE[s.kind] ?? '', source: s.kind === 'kapak' || s.kind === 'kapanis' ? 'YAZAR SATIRI' : s.kind === 'alinti' ? 'Kaynak' : '',
  body: s.kind === 'liste' ? 'Birinci satır | Yazar\nİkinci satır | Yazar\nÜçüncü satır | Yazar' : s.kind === 'kapanis' ? 'Alt metin' : '', button: s.kind === 'kapanis' ? 'DÜĞME' : '',
});

type Saved = { sets?: Partial<Record<Format, Slide[]>>; texts?: Record<string, string>; pgn?: string; at?: number };
/** Kayıtlı çalışmanın listedeki adı; hiç dokunulmamışsa boş. */
export function scratchName(v: Saved): string {
  const all = Object.values(v.sets ?? {}).flat() as Slide[]; const used = all.some((s) => !untouched(s)) || !!v.pgn?.trim() || Object.values(v.texts ?? {}).some((t) => t.trim());
  return used ? plainTitle(all.find((s) => s.title.trim())?.title ?? '') || 'Adsız çalışma' : '';
}
