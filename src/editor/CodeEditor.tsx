import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment, RangeSetBuilder } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, keymap, lineNumbers, drawSelection, highlightActiveLine, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting, bracketMatching } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { linter, lintGutter, type Diagnostic } from '@codemirror/lint';
import { search, searchKeymap, openSearchPanel } from '@codemirror/search';
import { checkGame } from '@/lib/check-markdown.js';
import { chunksWithPos } from './doc-chunks';
import { cmtRanges, commentsExtension, setCmts } from './comments-ext';
import { reanchor, type CRange, type Cmt } from './comments-core';

/** `fix`: tek tıkla düzeltme; `was` = değiştirilecek aralığın lint anındaki metni (belge bu arada değiştiyse uygulanmaz). */
export type Fix = { label: string; from: number; to: number; insert: string; was: string };
export type Problem = { from: number; to: number; message: string; severity: 'error' | 'warning'; fix?: Fix };

export function applyFix(view: EditorView | null, fix: Fix): boolean {
  if (!view || fix.to > view.state.doc.length || view.state.sliceDoc(fix.from, fix.to) !== fix.was) return false;
  view.dispatch({ changes: { from: fix.from, to: fix.to, insert: fix.insert }, selection: { anchor: fix.from + fix.insert.length }, scrollIntoView: true });
  view.focus();
  return true;
}
export type CodeEditorHandle = { view: () => EditorView | null; openSearch: () => void };

const hl = HighlightStyle.define([
  { tag: t.heading, color: '#8a4b0f', fontWeight: '600' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.link, color: '#1a5fb4' },
  { tag: t.url, color: '#1a5fb4' },
  { tag: t.quote, color: '#5b5346', fontStyle: 'italic' },
  { tag: t.monospace, fontFamily: 'JetBrains Mono, monospace' },
]);

// PGN başlık satırları, { yorumlar }, ( varyantlar ), hamle numaraları ve [D]/[P] işaretleri için ek renklendirme.
const mark = (cls: string) => Decoration.mark({ class: cls });
const decos = (view: EditorView): DecorationSet => {
  const b = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc.toString();
  const items: { from: number; to: number; cls: string }[] = [];
  for (const c of chunksWithPos(doc)) {
    const txt = c.text;
    if (/^\[(Event|FEN|White|Black|Site|Date|Round|Result|View|SetUp)\s/.test(txt.trim()) && !/^\s*(\d+\.|\{)/.test(txt)) {
      items.push({ from: c.from, to: c.to, cls: 'cm-pgn-tag' });
    } else if (/^\s*(\d+\s*\.|\{)/.test(txt)) {
      const re = /\{[^}]*\}|\(|\)|\d+\.(?:\.\.)?/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(txt))) {
        const f = c.from + m.index;
        const cls = m[0][0] === '{' ? 'cm-pgn-comment' : m[0] === '(' || m[0] === ')' ? 'cm-pgn-var' : 'cm-pgn-num';
        items.push({ from: f, to: f + m[0].length, cls });
        if (m[0][0] === '{') {
          const mk = /\[(D|P\d*|#)\]|\[%[^\]]*\]/g;
          let k: RegExpExecArray | null;
          while ((k = mk.exec(m[0]))) items.push({ from: f + k.index, to: f + k.index + k[0].length, cls: 'cm-pgn-marker' });
        }
      }
    }
  }
  items.sort((a, b2) => a.from - b2.from || b2.to - a.to);
  // Üst üste binen aralıkları (yorum içindeki işaretler) RangeSetBuilder kabul etmez: yalnızca başlangıç sırasına göre ekle.
  for (const it of items) b.add(it.from, it.to, mark(it.cls));
  return b.finish();
};
const pgnPlugin = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(v: EditorView) { this.decorations = decos(v); }
  update(u: ViewUpdate) { if (u.docChanged) this.decorations = decos(u.view); }
}, { decorations: (v) => v.decorations });

/**
 * Belgeyi oyun oyun denetler (scripts/check-games.mjs ile aynı kural çekirdeği: `checkGame`).
 * Her uyarı, sorunun olduğu hamleye/yoruma bağlanır (tüm oyuna değil); mümkünse bir düzeltme önerisi taşır.
 */
export function lintDoc(doc: string, allow: unknown[] = []): Problem[] {
  const out: Problem[] = [];
  const cs = chunksWithPos(doc);
  const gameMoves: { white?: string; black?: string; date?: string }[] = [];
  const allowed = (run: string) => (allow as { file: string; run: string }[]).some((a) => a.file === 'yazı.md' && a.run === run);
  for (let i = 0; i < cs.length; i++) {
    const h = cs[i];
    if (!/^\s*\[Event\s/.test(h.text)) continue;
    const mv = cs[i + 1] && /^\s*(\d+\s*\.|\{)/.test(cs[i + 1].text) ? cs[i + 1] : null;
    if (mv) i++;
    const r = checkGame(h.text.trim(), mv ? mv.text : null, { file: 'yazı.md', gameMoves, allowed });
    const lead = h.text.length - h.text.trimStart().length;
    for (const d of r.diags as { where: 'header' | 'moves'; sev: 'error' | 'warning'; message: string; from: number; to: number; fix?: Omit<Fix, 'was'> }[]) {
      const base = d.where === 'header' ? h.from + lead : (mv as NonNullable<typeof mv>).from;
      const at = (n: number) => Math.min(base + n, doc.length);
      const fix = d.fix ? { ...d.fix, from: at(d.fix.from), to: at(d.fix.to), was: doc.slice(at(d.fix.from), at(d.fix.to)) } : undefined;
      out.push({ from: at(d.from), to: Math.max(at(d.to), at(d.from) + 1), message: d.message, severity: d.sev, fix });
    }
  }
  return out;
}

const CodeEditor = forwardRef<CodeEditorHandle, {
  value: string; onChange: (v: string) => void; onCursor: (pos: number) => void; onProblems: (p: Problem[]) => void; allow: unknown[]; docKey: string; spellcheck?: boolean;
  comments?: Cmt[]; activeComment?: string | null; onRanges?: (r: CRange[]) => void; onCommentClick?: (id: string) => void;
}>(function CodeEditor({ value, onChange, onCursor, onProblems, allow, docKey, spellcheck, comments = [], activeComment = null, onRanges, onCommentClick }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const cb = useRef({ onChange, onCursor, onProblems, allow, spell: !!spellcheck, comments, activeComment, onRanges, onCommentClick });
  cb.current = { onChange, onCursor, onProblems, allow, spell: !!spellcheck, comments, activeComment, onRanges, onCommentClick };
  const lang = useRef(new Compartment());
  const spell = useRef(new Compartment());
  const spellAttrs = (on: boolean) => EditorView.contentAttributes.of({ spellcheck: on ? 'true' : 'false', lang: 'tr', autocorrect: 'off', autocapitalize: 'off' });
  useImperativeHandle(ref, () => ({ view: () => view.current, openSearch: () => view.current && openSearchPanel(view.current) }));

  useEffect(() => {
    const lintSource = linter((v) => {
      const probs = lintDoc(v.state.doc.toString(), cb.current.allow);
      cb.current.onProblems(probs);
      return probs.map((p): Diagnostic => ({
        from: Math.min(p.from, v.state.doc.length), to: Math.min(p.to, v.state.doc.length), severity: p.severity, message: p.message,
        actions: p.fix ? [{ name: p.fix.label, apply: (view) => { applyFix(view, p.fix!); } }] : undefined,
      }));
    }, { delay: 600 });
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(), history(), drawSelection(), highlightActiveLine(), bracketMatching(), search({ top: true }), lintGutter(), lintSource, pgnPlugin,
        keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
        lang.current.of(markdown()),
        spell.current.of(spellAttrs(cb.current.spell)),
        commentsExtension((id) => cb.current.onCommentClick?.(id)),
        syntaxHighlighting(hl),
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) { cb.current.onChange(u.state.doc.toString()); if (cb.current.comments.length) cb.current.onRanges?.(cmtRanges(u.state)); }
          if (u.selectionSet || u.docChanged) cb.current.onCursor(u.state.selection.main.head);
        }),
      ],
    });
    view.current = new EditorView({ state, parent: host.current! });
    syncComments();
    return () => view.current?.destroy();
  }, [docKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Yorum aralıklarını eşitle: bilinenlerin konumu editörden (kaymış hali), yenilerinki kayıttan + alıntıdan bulunur.
  const syncComments = () => {
    const v = view.current;
    if (!v) return;
    const cur = new Map(cmtRanges(v.state).map((r) => [r.id, r]));
    const doc = v.state.doc.toString();
    const items = cb.current.comments.map((c) => {
      const k = cur.get(c.id);
      const r = k ?? reanchor(doc, c) ?? { from: -1, to: -1 };
      return { id: c.id, from: r.from, to: r.to, resolved: !!c.resolved };
    });
    v.dispatch({ effects: setCmts.of({ items, active: cb.current.activeComment }) });
    const moved = items.some((i) => { const c = cb.current.comments.find((x) => x.id === i.id)!; return c.from !== i.from || c.to !== i.to; });
    if (moved) cb.current.onRanges?.(items.map(({ id, from, to }) => ({ id, from, to })));
  };
  useEffect(syncComments, [comments, activeComment]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current?.dispatch({ effects: spell.current.reconfigure(spellAttrs(!!spellcheck)) }); }, [spellcheck]); // eslint-disable-line react-hooks/exhaustive-deps

  // Belge dışarıdan değiştiyse (ör. oyun düzenleyici yazdı) editörü eşitle.
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className="ed-cm" />;
});
export default CodeEditor;
