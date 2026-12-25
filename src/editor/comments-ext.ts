import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state';
import type { CRange } from './comments-core';

type Item = CRange & { resolved: boolean };
type Val = { items: Item[]; active: string | null; deco: DecorationSet };
export const setCmts = StateEffect.define<{ items: Item[]; active: string | null }>();

function build(items: Item[], active: string | null): DecorationSet {
  const ds = items
    .filter((i) => i.from >= 0 && i.to > i.from && !i.resolved)
    .sort((a, b) => a.from - b.from)
    .map((i) => Decoration.mark({ class: `cm-cmt${i.id === active ? ' active' : ''}`, attributes: { 'data-cid': i.id } }).range(i.from, i.to));
  return Decoration.set(ds, true);
}

const field = StateField.define<Val>({
  create: () => ({ items: [], active: null, deco: Decoration.none }),
  update(v, tr) {
    let { items, active } = v;
    let changed = false;
    for (const e of tr.effects) if (e.is(setCmts)) { items = e.value.items; active = e.value.active; changed = true; }
    if (tr.docChanged && !changed) {
      items = items.map((i) => {
        if (i.from < 0) return i;
        const from = tr.changes.mapPos(i.from, 1), to = tr.changes.mapPos(i.to, -1);
        return to > from ? { ...i, from, to } : { ...i, from: -1, to: -1 }; // metin tümüyle silindi
      });
      changed = true;
    }
    return changed ? { items, active, deco: build(items, active) } : v;
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});

export const cmtRanges = (s: EditorState): CRange[] => s.field(field).items.map(({ id, from, to }) => ({ id, from, to }));

export function commentsExtension(onClick: (id: string) => void): Extension {
  return [field, EditorView.domEventHandlers({
    click(e) { const el = (e.target as HTMLElement | null)?.closest?.('.cm-cmt') as HTMLElement | null; if (el?.dataset.cid) onClick(el.dataset.cid); return false; },
  })];
}
