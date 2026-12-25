// Aynı tarayıcıda editör iki sekmede açılırsa her biri tüm ağacı yazıp ötekinin işini silerdi.
// Web Locks ile yalnızca bir sekme "yazar" olur; öteki, kullanıcı isteyene kadar salt-okunurdur (kayıt yapmaz).
import { useEffect, useState } from 'react';

export type LockState = 'pending' | 'writer' | 'blocked';
const NAME = 'sv-editor-writer';
const supported = typeof navigator !== 'undefined' && 'locks' in navigator;
let current: LockState = supported ? 'pending' : 'writer';
let started = false;
const subs = new Set<(s: LockState) => void>();
const set = (s: LockState) => { current = s; subs.forEach((f) => f(s)); };

function acquire(steal: boolean) {
  if (!supported) return;
  navigator.locks.request(NAME, steal ? { steal: true } : { ifAvailable: true }, (lock) => {
    if (!lock) { set('blocked'); return undefined; }
    set('writer');
    return new Promise<void>(() => { /* sekme kapanana kadar tut */ });
  }).catch(() => set('blocked')); // başka sekme kilidi çaldı (AbortError)
}

export function useWriterLock() {
  const [state, setState] = useState<LockState>(current);
  useEffect(() => {
    subs.add(setState);
    setState(current);
    if (!started) { started = true; acquire(false); }
    return () => { subs.delete(setState); };
  }, []);
  return { state, takeOver: () => acquire(true) };
}
