// Editörden yayınlama: saf mantık (karşılaştırma, articles.json güncellemesi, denetim). Ağ işleri publish-api.ts'te.
import type { Meta } from './store';

/** Kopyanın açıldığı (ya da son yayınlandığı) andaki site hali: sitede sonradan yapılan değişikliği fark etmek için. */
export type SiteBase = { content: string; meta: Meta };
type Entry = Record<string, unknown> & { id: string; title: string; dek?: string; excerpt?: string; cat?: string; cats?: string[] };
export type FieldKey = 'title' | 'dek' | 'author' | 'translator' | 'cat' | 'date';
export type FieldChange = { key: FieldKey; label: string; from: string; to: string };
export type Plan = {
  body: string | null;          // yeni gövde (değişmediyse null)
  siteBody: string;             // sitedeki gövde (karşılaştırma için)
  fields: FieldChange[];
  json: string | null;          // yeni articles.json (değişmediyse null)
  errors: string[]; notes: string[];
  conflict: string[];           // sitede de değişmiş ve üzerine yazılacak olanlar
};

const FIELDS: [FieldKey, string, boolean][] = [['title', 'Başlık', true], ['dek', 'Dek', false], ['author', 'Yazar', true], ['translator', 'Çevirmen', false], ['cat', 'Köşe', true], ['date', 'Dönem', true]];
const nl = (s: string) => s.replace(/\r\n?/g, '\n');
const siteField = (e: Entry, k: FieldKey) => String((k === 'dek' ? e.dek ?? e.excerpt : e[k]) ?? '');

export function buildPlan(o: { id: string; content: string; meta?: Meta; base?: SiteBase; siteBody: string; siteJson: string; draft?: boolean }): Plan {
  const p: Plan = { body: null, siteBody: nl(o.siteBody), fields: [], json: null, errors: [], notes: [], conflict: [] };
  const list = JSON.parse(o.siteJson) as Entry[];
  const e = list.find((x) => x.id === o.id);
  if (o.draft) {
    if (!e) { p.errors.push('Bu taslak sitede bulunamadı; silinmiş olabilir.'); return p; }
    if (!e.unlisted && !e.draft) { p.errors.push('Bu yazı artık yayında; taslak olarak kaydedilemez. Sayfayı yenileyip “Yayınla”yı kullanın.'); return p; }
  } else if (!e || e.unlisted || e.draft) { p.errors.push('Bu yazı şu anda sitede yayında değil; editörden yalnızca yayındaki yazılar güncellenebilir.'); return p; }

  const mine = nl(o.content), base = o.base && nl(o.base.content);
  // Açıldığından beri burada dokunulmamış metin sitedeki yeni halin üstüne yazılmaz.
  if (mine !== p.siteBody && mine !== base) {
    p.body = mine;
    if (base !== undefined && base !== p.siteBody) p.conflict.push('Metin');
  }
  if (!mine.trim()) p.errors.push('Yazının metni boş.');

  for (const [key, label, required] of FIELDS) {
    const to = o.meta?.[key]?.trim();
    if (to === undefined) continue;
    const from = siteField(e, key), was = o.base && (o.base.meta[key] ?? '').trim();
    if (to === from.trim() || to === was) continue;
    if (!to && required) { p.errors.push(`${label} boş bırakılamaz.`); continue; }
    if (was !== undefined && was !== from.trim()) p.conflict.push(label);
    p.fields.push({ key, label, from, to });
    if (key === 'dek') { const f = e.dek === undefined && e.excerpt !== undefined ? 'excerpt' : 'dek'; if (to) e[f] = to; else delete e[f]; }
    else if (key === 'cat') { e.cat = to; if (Array.isArray(e.cats)) e.cats = [to, ...e.cats.slice(1).filter((c) => c !== to)]; }
    else if (to) e[key] = to; else delete e[key];
    if (key === 'title' && e.titleLines) { delete e.titleLines; p.notes.push('Ana sayfadaki iki satırlı başlık düzeni kalkar; yeni başlık düz yazılır.'); }
  }
  if (o.meta?.slug && o.meta.slug !== e.slug) p.notes.push('Adres değişikliği editörden yayınlanmaz; yazı aynı adreste kalır.');
  if (p.fields.length) p.json = JSON.stringify(list, null, 2) + '\n';
  if (!o.base && (p.body !== null || p.fields.length)) p.notes.push('Bu kopya, editör sitedeki hali kaydetmeye başlamadan önce açılmış. Sitede sonradan yapılmış bir değişiklik varsa aşağıda silinmiş gibi görünür; listeyi dikkatle okuyun.');
  return p;
}

/** Dönem sitede sayıyı belirler: “Ocak–Şubat–Mart 2027” (kısa çizgi uzun çizgiye çevrilir). */
const PERIOD = /^(Ocak–Şubat–Mart|Nisan–Mayıs–Haziran|Temmuz–Ağustos–Eylül|Ekim–Kasım–Aralık) \d{4}$/;
export const periodOf = (s: string) => s.trim().replace(/\s*[-–—]\s*/g, '–').replace(/\s+/g, ' ');

/** Sitede henüz olmayan yazı: `taslak/<id>` adresinde, listelere girmeyen (`unlisted`) yeni bir girdi. */
export function buildDraft(o: { id: string; content: string; meta?: Meta; siteBody: string; siteJson: string }): Plan {
  const p: Plan = { body: nl(o.content), siteBody: '', fields: [], json: null, errors: [], notes: [], conflict: [] };
  const list = JSON.parse(o.siteJson) as Entry[]; const v = (k: FieldKey) => o.meta?.[k]?.trim() ?? '';
  const taken = list.some((x) => x.id === o.id || [x.slug, ...((x.oldSlugs as string[] | undefined) ?? [])].some((s) => String(s).replace(/^taslak\//, '') === o.id));
  const empty = FIELDS.filter(([k, , need]) => need && !v(k)).map(([, label]) => label); const date = periodOf(v('date'));
  if (empty.length) p.errors.push(`Boş bırakılan alanları doldurun: ${empty.join(', ')}. (Köşe, sayfanın üstündeki “Diğer bilgiler…”dedir.)`);
  if (v('date') && !PERIOD.test(date)) p.errors.push('Dönem “Ocak–Şubat–Mart 2027” biçiminde olmalı.');
  if (!p.body!.trim()) p.errors.push('Yazının metni boş.');
  if (taken || o.siteBody) p.errors.push(`Sitede “${o.id}” adresli bir yazı zaten var. “Diğer bilgiler…”den adresi ya da başlığı değiştirin.`);
  if (p.errors.length) return p;
  for (const [key, label] of FIELDS) if (v(key)) p.fields.push({ key, label, from: '', to: key === 'date' ? date : v(key) });
  list.push({ id: o.id, slug: `taslak/${o.id}`, unlisted: true, ...Object.fromEntries(p.fields.map((f) => [f.key, f.to])) } as unknown as Entry);
  p.json = JSON.stringify(list, null, 2) + '\n'; return p;
}

/** Yazıda geçen ama sitede olmayan fotoğraflar. */
export function missingImages(md: string, known: Iterable<string>): string[] {
  const has = new Set([...known].map((k) => k.replace(/^\/?images\//, '')));
  const used = [...md.matchAll(/!\[[^\]]*\]\(\/?images\/([^\s)"]+)/g)].map((m) => m[1]);
  return [...new Set(used)].filter((f) => !has.has(f));
}

// ---- karşılaştırma ----
export type Seg = { t: 'same' | 'del' | 'add'; text: string };
function lcs(a: string[], b: string[]): Seg[] {
  let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e), n = x.length, m = y.length;
  const out: Seg[] = a.slice(0, s).map((text) => ({ t: 'same', text }));
  if (n * m > 4e6) { x.forEach((text) => out.push({ t: 'del', text })); y.forEach((text) => out.push({ t: 'add', text })); }
  else {
    const w = m + 1, d = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i * w + j] = x[i] === y[j] ? d[(i + 1) * w + j + 1] + 1 : Math.max(d[(i + 1) * w + j], d[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && x[i] === y[j]) { out.push({ t: 'same', text: x[i] }); i++; j++; }
      else if (i < n && (j >= m || d[(i + 1) * w + j] >= d[i * w + j + 1])) out.push({ t: 'del', text: x[i++] });
      else out.push({ t: 'add', text: y[j++] });
    }
  }
  a.slice(a.length - e).forEach((text) => out.push({ t: 'same', text }));
  return out;
}
const join = (segs: Seg[]) => segs.reduce<Seg[]>((o, s) => { const l = o[o.length - 1]; if (l && l.t === s.t) l.text += s.text; else o.push({ ...s }); return o; }, []);
export const diffWords = (a: string, b: string): Seg[] => {
  const segs = join(lcs(a.match(/\s+|[^\s]+/g) ?? [], b.match(/\s+|[^\s]+/g) ?? []));
  // Baştan yazılmış cümle: tek tük ortak sözcükle örülmüş fark okunmaz, eskisi ve yenisi bütün olarak gösterilir.
  const same = segs.reduce((n, s) => n + (s.t === 'same' ? s.text.trim().length : 0), 0);
  return same < 0.3 * Math.min(a.length, b.length) ? [{ t: 'del' as const, text: a }, { t: 'add' as const, text: b }].filter((s) => s.text) : segs;
};
/** Yalnızca değişen satırlar; karşılıklı değişen satırlarda sözcük düzeyinde fark. */
export function diffText(a: string, b: string): Seg[][] {
  const rows: Seg[][] = []; let del: string[] = [], add: string[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(del.length, add.length); i++) {
      const r: Seg[] = del[i] === undefined ? [{ t: 'add', text: add[i] }] : add[i] === undefined ? [{ t: 'del', text: del[i] }] : diffWords(del[i], add[i]);
      rows.push(r); // boş satır da gösterilir: paragrafı ya da oyunu böler
    }
    del = []; add = [];
  };
  for (const s of lcs(a.split('\n'), b.split('\n'))) { if (s.t === 'same') flush(); else (s.t === 'del' ? del : add).push(s.text); }
  flush();
  return rows;
}
/** Uzun değişmemiş parçaların ortasını kısaltır. */
export const elide = (r: Seg[]): Seg[] => r.map((s, i) => {
  if (s.t !== 'same' || s.text.length <= 140) return s;
  const head = i === 0 ? '' : s.text.slice(0, 60), tail = i === r.length - 1 ? '' : s.text.slice(-60);
  return { t: 'same', text: `${head} … ${tail}` };
});
