import { useEffect, useState, type ReactNode } from 'react';
import { AUTH_KEY, GATE } from './gate-config';

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));

/** Parolayı PBKDF2 ile özetleyip kayıtlı özetle karşılaştırır. */
export async function checkPassword(pw: string): Promise<boolean> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(GATE.salt), iterations: GATE.iterations }, key, 256);
  return hex(bits) === GATE.hash;
}

const stored = () => { try { return localStorage.getItem(AUTH_KEY) === GATE.hash; } catch { return false; } };
export const lock = () => { try { localStorage.removeItem(AUTH_KEY); } catch { /* yok */ } location.reload(); };

/** Editörü parolayla korur. Doğru parola bu tarayıcıda hatırlanır (Dosya → Kilitle ile silinir). */
export default function Gate({ children, name = 'Yazı editörü' }: { children: ReactNode; name?: string }) {
  const [ok, setOk] = useState(stored);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { document.title = ok ? `Satranç vs. — ${name}` : 'Satranç vs. — Giriş'; }, [ok, name]);
  if (ok) return <>{children}</>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw || busy) return;
    setBusy(true); setErr('');
    try {
      if (await checkPassword(pw)) { try { localStorage.setItem(AUTH_KEY, GATE.hash); } catch { /* depolama kapalı: bu oturumda açık kalır */ } setOk(true); }
      else { setErr('Parola yanlış.'); setPw(''); }
    } catch { setErr('Bu tarayıcı parola denetimini desteklemiyor (güvenli bağlantı gerekir).'); }
    finally { setBusy(false); }
  };
  return (
    <div className="ed-gate">
      <form onSubmit={submit}>
        <h1>{name}</h1>
        <p>Devam etmek için parolayı girin.</p>
        <input type="password" autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Parola" aria-label="Parola" />
        <button type="submit" disabled={!pw || busy}>{busy ? 'Denetleniyor…' : 'Giriş'}</button>
        {err && <p className="ed-gate-err" role="alert">{err}</p>}
      </form>
    </div>
  );
}
