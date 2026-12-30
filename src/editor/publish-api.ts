// Yayınlama: `main` dalına tek commit (yazı gövdesi + articles.json birlikte), sonra Deploy iş akışının durumu.
import { ApiError, REPO, call, fail } from './shared-api';

const MAIN = 'main';
const JSON_PATH = 'src/data/articles.json';
export type SiteState = { head: string; tree: string; body: string; json: string };
const get = async <T,>(url: string): Promise<T> => { const r = await call('GET', url); if (!r.ok) await fail(r); return r.json() as Promise<T>; };
const post = async (method: string, url: string, body: unknown): Promise<{ sha: string }> => { const r = await call(method, url, body); if (!r.ok) await fail(r); return r.json(); };
const raw = async (path: string, ref: string, maybe = false) => {
  const r = await call('GET', `/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${ref}`, undefined, 'application/vnd.github.raw+json');
  if (maybe && r.status === 404) return '';
  if (!r.ok) await fail(r);
  return r.text();
};

/** Sitenin (main) şu anki hali. `fresh`: yazı sitede henüz yok (dosya bulunmaması hata değildir). */
export async function loadSite(path: string, fresh = false): Promise<SiteState> {
  const head = (await get<{ object: { sha: string } }>(`/git/ref/heads/${MAIN}`)).object.sha;
  const [c, body, json] = await Promise.all([get<{ tree: { sha: string } }>(`/git/commits/${head}`), raw(path, head, fresh), raw(JSON_PATH, head)]);
  return { head, tree: c.tree.sha, body, json };
}

export class SiteMoved extends Error {}
/** Karşılaştırılan hal (`seen`) hâlâ güncelse yazar; değilse `SiteMoved` (hiçbir şey yazılmaz). Commit sha'sı döner. */
export async function publish(path: string, seen: SiteState, next: { body: string | null; json: string | null }, message: string, fresh = false): Promise<string> {
  const now = await loadSite(path, fresh);
  if (now.body !== seen.body || now.json !== seen.json) throw new SiteMoved();
  const tree = [...(next.body !== null ? [{ path, content: next.body }] : []), ...(next.json !== null ? [{ path: JSON_PATH, content: next.json }] : [])].map((f) => ({ ...f, mode: '100644', type: 'blob' }));
  const t = await post('POST', '/git/trees', { base_tree: now.tree, tree });
  const c = await post('POST', '/git/commits', { message, tree: t.sha, parents: [now.head] });
  // force yok: bu arada main ilerlediyse GitHub 422 ile reddeder, başkasının commit'i ezilmez.
  try { await post('PATCH', `/git/refs/heads/${MAIN}`, { sha: c.sha, force: false }); }
  catch (e) { if (e instanceof ApiError && (e.status === 422 || e.status === 409)) throw new SiteMoved(); throw e; }
  return c.sha;
}

export type DeployState = 'wait' | 'ok' | 'fail' | 'replaced';
/** Deploy iş akışının durumu. Anahtarsız sorulur (herkese açık depo): anahtarda "Actions" izni gerekmesin. */
export async function deployState(sha: string): Promise<DeployState> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/runs?head_sha=${sha}`, { cache: 'no-cache', headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new ApiError(r.status, `GitHub ${r.status}`);
  const run = ((await r.json()).workflow_runs as { name: string; status: string; conclusion: string | null }[]).find((x) => x.name === 'Deploy');
  if (!run || run.status !== 'completed') return 'wait';
  return run.conclusion === 'success' ? 'ok' : run.conclusion === 'cancelled' ? 'replaced' : 'fail';
}
export const ACTIONS_URL = `https://github.com/${REPO}/actions`;
