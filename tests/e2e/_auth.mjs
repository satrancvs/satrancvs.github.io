// Editör parola kapısını testlerde geçmek için: bağlamlara kayıtlı "giriş yapıldı" işaretini ekler (parolanın kendisi depoda yok).
import { createRequire } from 'node:module';
import { GATE, AUTH_KEY } from '../../src/editor/gate-config.ts';
const { chromium: real } = createRequire(import.meta.url)('playwright');
export const chromium = {
  async launch(opts) {
    const browser = await real.launch(opts);
    const nc = browser.newContext.bind(browser);
    browser.newContext = async (o) => { const c = await nc(o); await c.addInitScript(([k, v]) => { try { if (!location.search.includes('nogate')) localStorage.setItem(k, v); } catch { /* */ } }, [AUTH_KEY, GATE.hash]); return c; };
    return browser;
  },
};
