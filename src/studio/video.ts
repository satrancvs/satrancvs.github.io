// Reel'i tarayıcıda MP4'e (H.264, 1080×1920 ya da X için 1920×1080, 30 kare/sn, sessiz) çevirir: WebCodecs + mediabunny. Hiçbir şey sunucuya gitmez.
import { BufferTarget, canEncodeVideo, Mp4OutputFormat, Output, VideoSample, VideoSampleSource } from 'mediabunny';
import { boxOf, prepareReel } from './draw';
import type { Format, Slide } from './slides';

export const FPS = 30;
const BITRATE = 10_000_000;

/** RGBA → I420, BT.709 sınırlı aralık (16–235). Dönüşümü tarayıcıya bırakmak bazı kodlayıcılarda "tam aralık" video verir;
 *  Instagram yeniden kodlarken siyahlar ve kontrast kayabilir. */
export function toI420(d: Uint8ClampedArray, w: number, h: number, out: Uint8Array) {
  const n = w * h; let u = n; let v = n + n / 4;
  for (let i = 0, p = 0; i < n; i++, p += 4) out[i] = (47 * d[p] + 157 * d[p + 1] + 16 * d[p + 2] + 4224) >> 8;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const a = (y * w + x) * 4; const b = a + 4; const c = a + w * 4; const e = c + 4;
    const R = d[a] + d[b] + d[c] + d[e]; const G = d[a + 1] + d[b + 1] + d[c + 1] + d[e + 1]; const B = d[a + 2] + d[b + 2] + d[c + 2] + d[e + 2];
    out[u++] = (-26 * R - 86 * G + 112 * B + 131584) >> 10; out[v++] = (112 * R - 102 * G - 10 * B + 131584) >> 10;
  }
}

export async function reelBlob(slides: Slide[], progress: (p: number) => void, signal: AbortSignal, format: Format = 'reel'): Promise<Blob> {
  const { W, H } = boxOf(format);
  if (typeof VideoEncoder === 'undefined' || !(await canEncodeVideo('avc', { width: W, height: H, bitrate: BITRATE }))) throw new Error('bu tarayıcı H.264 video üretemiyor. Chrome, Edge ya da güncel Safari ile deneyin.');
  const reel = await prepareReel(slides, format); const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true })!; const yuv = new Uint8Array(W * H * 1.5);
  const target = new BufferTarget(); const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const src = new VideoSampleSource({ codec: 'avc', bitrate: BITRATE, keyFrameInterval: 2 }); out.addVideoTrack(src, { frameRate: FPS });
  try {
    await out.start(); const n = Math.round(reel.total * FPS);
    for (let i = 0; i < n; i++) {
      if (signal.aborted) throw new DOMException('İptal edildi', 'AbortError');
      reel.frame(c, i / FPS); toI420(c.getImageData(0, 0, W, H).data, W, H, yuv);
      const s = new VideoSample(yuv, { format: 'I420', codedWidth: W, codedHeight: H, timestamp: i / FPS, duration: 1 / FPS, colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } });
      await src.add(s); s.close();
      if (i % 10 === 0) { progress(i / n); await new Promise((r) => setTimeout(r)); }
    }
    await out.finalize();
  } catch (e) { if (out.state !== 'finalized') await out.cancel().catch(() => undefined); throw e; }
  return new Blob([target.buffer!], { type: 'video/mp4' });
}
