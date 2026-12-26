// GitHub REST: paylaşılan dosyalar `editor-files` dalındaki `editor-files/` klasöründe durur (ana dal değil: yayına/derlemeye karışmaz).
import type { RemoteFile } from './shared-core';

export const REPO = 'satrancvs/satrancvs.github.io';
export const BRANCH = 'editor-files';
export const DIR = 'editor-files';
export const TOKEN_KEY = 'sv-ed-gh';
const API = `https://api.github.com/repos/${REPO}`;

export const getToken = (): string => { try { return localStorage.getItem(TOKEN_KEY) ?? ''; } catch { return ''; } };
export const setToken = (t: string) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* depolama kapalı */ } };

export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export async function call(method: string, url: string, body?: unknown, accept = 'application/vnd.github+json'): Promise<Response> {
  const tok = getToken();
  const res = await fetch(url.startsWith('http') ? url : `${API}${url}`, {
    method, cache: 'no-cache',
    headers: { Accept: accept, ...(tok ? { Authorization: `Bearer ${tok}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res;
}
export const fail = async (res: Response): Promise<never> => { let m = ''; try { m = (await res.json()).message ?? ''; } catch { /* */ } throw new ApiError(res.status, m || `GitHub ${res.status}`); };

const enc = (path: string) => `${DIR}/${path}`.split('/').map(encodeURIComponent).join('/');
export const META_SUFFIX = '.meta.json';

/** Uzak ağaç: `.md` dosyaları (+ yanındaki `.md.meta.json`). Dal henüz yoksa boş liste. */
export async function listRemote(): Promise<{ files: RemoteFile[]; exists: boolean }> {
  const res = await call('GET', `/git/trees/${BRANCH}?recursive=1`);
  if (res.status === 404) return { files: [], exists: false };
  if (!res.ok) await fail(res);
  const j = await res.json() as { tree: { path: string; type: string; sha: string }[] };
  const metas = new Map<string, string>(); const files: RemoteFile[] = [];
  for (const e of j.tree) {
    if (e.type !== 'blob' || !e.path.startsWith(`${DIR}/`)) continue;
    const p = e.path.slice(DIR.length + 1);
    if (p.endsWith(META_SUFFIX)) metas.set(p.slice(0, -META_SUFFIX.length), e.sha);
    else if (/\.(md|markdown|txt)$/i.test(p)) files.push({ path: p, sha: e.sha });
  }
  for (const f of files) f.msha = metas.get(f.path);
  return { files, exists: true };
}
export async function readBlob(sha: string): Promise<string> {
  const res = await call('GET', `/git/blobs/${sha}`, undefined, 'application/vnd.github.raw+json');
  if (!res.ok) await fail(res);
  return res.text();
}
const b64 = (s: string) => { const bytes = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };

/** Yoksa yetim (ana siteden bağımsız) dalı oluşturur. */
export async function ensureBranch(): Promise<void> {
  const r = await call('GET', `/git/ref/heads/${BRANCH}`);
  if (r.ok) return;
  if (r.status !== 404) await fail(r);
  const t = await call('POST', '/git/trees', { tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: 'Satranç vs. yazı editörünün paylaşılan dosyaları (`editor-files/`). Editör tarafından yönetilir; ana siteye ve derlemeye karışmaz.\n' }] });
  if (!t.ok) await fail(t);
  const c = await call('POST', '/git/commits', { message: 'editor-files: başlangıç', tree: (await t.json()).sha, parents: [] });
  if (!c.ok) await fail(c);
  const ref = await call('POST', '/git/refs', { ref: `refs/heads/${BRANCH}`, sha: (await c.json()).sha });
  if (!ref.ok && ref.status !== 422) await fail(ref);
}
/** Yazar (varsa sha ile güncelle). Başka biri araya girdiyse `ApiError(409|422)`. Yeni sha döner. */
export async function putFile(path: string, content: string, sha?: string): Promise<string> {
  const body = { message: `editör: ${path}`, content: b64(content), branch: BRANCH, ...(sha ? { sha } : {}) };
  const res = await call('PUT', `/contents/${enc(path)}`, body);
  if (!res.ok) await fail(res);
  return (await res.json()).content.sha as string;
}
export async function deleteFile(path: string, sha: string): Promise<void> {
  const res = await call('DELETE', `/contents/${enc(path)}`, { message: `editör: sil ${path}`, sha, branch: BRANCH });
  if (!res.ok && res.status !== 404) await fail(res);
}
/** Anahtar geçerli mi ve yazma izni var mı? */
export async function checkToken(): Promise<{ ok: boolean; login?: string; push?: boolean; error?: string }> {
  if (!getToken()) return { ok: false, error: 'Anahtar girilmedi.' };
  const r = await call('GET', '');
  if (r.status === 401 || r.status === 403 || r.status === 404) return { ok: false, error: r.status === 401 ? 'Anahtar geçersiz.' : 'Bu depoya erişim izni yok.' };
  if (!r.ok) return { ok: false, error: `GitHub ${r.status}` };
  const j = await r.json();
  return { ok: true, push: !!j.permissions?.push };
}
