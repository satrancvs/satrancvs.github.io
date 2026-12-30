// Lichess ile köprü: bağlantıdan PGN çekme (oyun, Study, Study bölümü) ve konumu Lichess'te açma.
// Lichess'in oyun/study dışa aktarma uçları herkese açıktır ve CORS'a izin verir (oturum gerekmez).
import { studyToMarkdown, type Study } from './study-core.ts';

export type LichessRef = { kind: 'game' | 'study' | 'chapter'; id: string; chapter?: string };

const ID = '[A-Za-z0-9]{8}';

/** Yapıştırılan bağlantıyı (ya da çıplak 8 karakterlik oyun kimliğini) tanır; tanımazsa null. */
export function parseLichessUrl(input: string): LichessRef | null {
  const s = input.trim();
  const m = s.match(new RegExp(`^(?:https?://)?(?:www\\.)?lichess\\.org/study/(${ID})(?:/(${ID}))?(?:[/?#]|$)`, 'i'));
  if (m) return m[2] ? { kind: 'chapter', id: m[1], chapter: m[2] } : { kind: 'study', id: m[1] };
  const g = s.match(new RegExp(`^(?:https?://)?(?:www\\.)?lichess\\.org/(${ID})(?:[A-Za-z0-9]{4})?(?:[/?#]|$)`, 'i'));
  if (g && !/^(study|analysis|training|tv|paste|editor|broadcast|practice|learn|coach|team|tournament|swiss|inbox|account|api|games|streamer|video|variant|player|@)$/i.test(g[1])) return { kind: 'game', id: g[1] };
  return null;
}

export function pgnUrl(r: LichessRef): string {
  const q = 'clocks=false&evals=false&literate=false';
  if (r.kind === 'game') return `https://lichess.org/game/export/${r.id}?${q}&opening=false`;
  if (r.kind === 'chapter') return `https://lichess.org/api/study/${r.id}/${r.chapter}.pgn?${q}`;
  return `https://lichess.org/api/study/${r.id}.pgn?${q}`;
}

// Siteye gereksiz olan Lichess başlıkları.
const DROP_TAGS = /^\[(UTCDate|UTCTime|Variant|TimeControl|Termination|WhiteTitle|BlackTitle|WhiteRatingDiff|BlackRatingDiff|ChapterURL|StudyName|ChapterName|ChapterMode|Orientation|GameURL|Annotator)\s+"[^"]*"\][ \t]*\n/gm;

/** Lichess PGN'ini siteye uygun hale getirir: saat/değerlendirme işaretlerini ve boş yorumları atar, `[Round "?"]` ve gereksiz başlıkları siler. */
export function cleanLichessPgn(pgn: string): string {
  let t = pgn.replace(/\r/g, '').trim();
  t = t.replace(/\[%(?:clk|emt|eval)\s+[^\]]*\]/g, '');
  t = t.replace(/\{\s*\}/g, '').replace(/\{([^{}]*?)\}/g, (_, b: string) => { const x = b.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); return x ? `{ ${x} }` : ''; });
  t = t.replace(/ {2,}/g, ' ').replace(/ +\n/g, '\n');
  t = t.replace(/\[Round "\?"\][ \t]*\n/g, '').replace(/\[(White|Black)Elo "\?"\][ \t]*\n/g, '');
  t = t.replace(DROP_TAGS, '');
  // Lichess "Event" adlarını olduğu gibi bırakır; Study'de yoksa ekle (denetçi oyunu [Event ile tanır).
  t = t.split(/\n\n(?=\[Event )/).map((g) => g.replace(/\n{3,}/g, '\n\n')).join('\n\n');
  return t.trim();
}

export class LichessError extends Error {}

async function download(r: LichessRef, f: typeof fetch): Promise<string> {
  let res: Response;
  try { res = await f(pgnUrl(r), { headers: { Accept: 'application/x-chess-pgn' } }); }
  catch { throw new LichessError('Lichess’e ulaşılamadı (bağlantı ya da ağ kısıtı). PGN’i Lichess’ten kopyalayıp “PGN yapıştır”a ekleyebilirsiniz.'); }
  if (res.status === 403) throw new LichessError('Bu Study dışarı verilmiyor. Lichess’te Study ayarlarından Görünürlük “Herkese açık” ya da “Liste dışı”, “Paylaş ve dışa aktar” ise “Herkes” olmalı.');
  if (res.status === 404) throw new LichessError('Bulunamadı. Study özel ise PGN dışa aktarılamaz: Study’yi herkese açık ya da bağlantıyla paylaşılabilir yapın.');
  if (res.status === 429) throw new LichessError('Lichess istek sınırına takıldınız; bir dakika sonra tekrar deneyin.');
  if (!res.ok) throw new LichessError(`Lichess hata döndürdü (${res.status}).`);
  return res.text();
}

export async function fetchLichess(input: string, f: typeof fetch = fetch): Promise<string> {
  const r = parseLichessUrl(input);
  if (!r) throw new LichessError('Bu bir Lichess oyun, Study ya da Study bölümü bağlantısına benzemiyor.');
  const pgn = cleanLichessPgn(await download(r, f));
  if (!/\[Event /.test(pgn)) throw new LichessError('Lichess’ten oyun alınamadı.');
  return pgn;
}

/** Study'yi yazıya çevirir (Dosya → Lichess Study’den al). */
export async function fetchStudy(input: string, { board = false } = {}, f: typeof fetch = fetch): Promise<Study> {
  const r = parseLichessUrl(input);
  if (!r || r.kind === 'game') throw new LichessError('Bu bir Lichess Study bağlantısına benzemiyor. Örnek: https://lichess.org/study/…');
  const s = studyToMarkdown(await download(r, f), { chapter: r.kind === 'chapter', board });
  if (!s.chapters) throw new LichessError('Study’de alınacak bölüm yok.');
  return s;
}

/** Bir konumu Lichess analiz tahtasında açan adres. */
export const analysisUrl = (fen: string) => `https://lichess.org/analysis/${fen.trim().replace(/\s+/g, '_')}`;
/** Lichess'e PGN'i yapıştırma sayfası (adres üzerinden PGN taşınamaz; metin panoya kopyalanır). */
export const PASTE_URL = 'https://lichess.org/paste';
