import { useChampionship } from '../lib/championship';

// Dünya Şampiyonası yazısının dekindeki canlı skor: biten turların sonuçlarından hesaplanır (Lichess yayını), her oyundan sonra kendiliğinden güncellenir.
// Bir oyuncu 7½ puana ulaşınca (maç bitti) cümle "Maç sonucu"na döner ve kazananı yazar.
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n) || ''}½`);

export default function LiveScore() {
  const { score, scoreReady, phase } = useChampionship();
  if (!scoreReady) return null;
  if (phase.kind === 'ended' && Math.max(score.g, score.s) >= 7.5) {
    const sindarov = score.s > score.g;
    return <> <strong>Maç sonucu: {sindarov ? `Sindarov ${fmt(score.s)} – Gukesh ${fmt(score.g)}` : `Gukesh ${fmt(score.g)} – Sindarov ${fmt(score.s)}`}</strong></>;
  }
  return <> <strong>Güncel skor: Gukesh {fmt(score.g)} – Sindarov {fmt(score.s)}</strong></>;
}
