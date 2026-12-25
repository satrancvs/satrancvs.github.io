// Sürüm geçmişinin saf mantığı (tarayıcıdan bağımsız; tests/editor-history.test.js sınar).
import type { Meta } from './store';

export type Snap = { t: number; content: string; meta?: Meta; why: 'auto' | 'manual' | 'restore' | 'delete' | 'conflict' };

export const AUTO_MS = 5 * 60 * 1000; // otomatik anlık görüntüler arası en az süre
export const MAX_SNAPS = 60;          // dosya başına en çok sürüm

const sameMeta = (a?: Meta, b?: Meta) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** `list` değişmediyse aynı diziyi döndürür (=== ile karşılaştırılabilir). Aynı içerik ve meta tekrar kaydedilmez. */
export function addSnapshot(list: Snap[], s: Snap): Snap[] {
  const last = list[list.length - 1];
  if (last && last.content === s.content && sameMeta(last.meta, s.meta)) return list;
  if (s.why === 'auto' && last && s.t - last.t < AUTO_MS) return list;
  const next = [...list, s];
  while (next.length > MAX_SNAPS) {
    // Önce en eski otomatik sürümü at; elle/geri yükleme/silme/çakışma sürümleri daha uzun yaşar.
    const i = next.findIndex((x) => x.why === 'auto');
    next.splice(i >= 0 ? i : 0, 1);
  }
  return next;
}

/** İki sürüm arasındaki karakter farkı (özet için). */
export const sizeDelta = (from: string, to: string) => to.length - from.length;
