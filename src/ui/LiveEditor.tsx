import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { Annotation, Compartment, EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { liveMarkdown } from "./live";

export interface LiveHandle {
  wrap: (before: string, after?: string) => void;
  lineStart: (prefix: string) => void;
  /** Inserts text at the caret and leaves the caret after it — used when an attachment is added. */
  insert: (text: string) => void;
  /** Replaces the line the caret is on — how a block picked from the `/` list gets written. */
  replaceLine: (text: string, caret?: number) => void;
  /** Puts the caret on a bare `/` line, so the block list opens: at the caret's line if it is empty, else below it. */
  slashStart: () => void;
  /** The text of the line the caret is on, and where the caret is on screen (for placing the block list). */
  lineText: () => string;
  caretRect: () => { top: number; left: number; bottom: number };
  focus: () => void;
}
interface Props {
  value: string;
  onChange: (v: string) => void;
  onToggle: (line: number) => void;
  onLink: (name: string) => void;
  onExternal: (url: string) => void;
  /** The caret's line, on every change: `/query` while a block is being picked, otherwise null. */
  onSlash?: (line: string) => void;
  /** A key pressed while the block list is open; true means the list used it and the editor must not. */
  onMenuKey?: (key: string) => boolean;
  live: boolean;
  spellcheck: boolean;
}


const External = Annotation.define<boolean>();

/** Replace only the part of the document that differs, so the cursor and scroll position survive sync updates. */
function applyText(view: EditorView, next: string) {
  const cur = view.state.doc.toString();
  if (cur === next) return;
  let a = 0;
  while (a < cur.length && a < next.length && cur[a] === next[a]) a++;
  let b = 0;
  while (b < cur.length - a && b < next.length - a && cur[cur.length - 1 - b] === next[next.length - 1 - b]) b++;
  view.dispatch({ changes: { from: a, to: cur.length - b, insert: next.slice(a, next.length - b) }, annotations: External.of(true) });
}

export const LiveEditor = forwardRef<LiveHandle, Props>(function LiveEditor(props, handle) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>();
  const cb = useRef(props);
  cb.current = props;
  const live = useRef(new Compartment());
  const attrs = useRef(new Compartment());

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: cb.current.value,
        extensions: [
          history(),
          // Highest precedence so an open block list can claim Enter and the arrows before the editor does: returning
          // false from the handler lets the key fall through to the normal editing keys.
          Prec.highest(
            keymap.of(
              ["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].map((key) => ({
                key,
                run: () => cb.current.onMenuKey?.(key) === true,
              })),
            ),
          ),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          markdown(),
          EditorView.lineWrapping,
          live.current.of(liveMarkdown(cb.current.live, (l) => cb.current.onToggle(l), (n) => cb.current.onLink(n), (u) => cb.current.onExternal(u))),
          attrs.current.of(EditorView.contentAttributes.of({ spellcheck: String(cb.current.spellcheck), "aria-label": "Note text", "aria-multiline": "true" })),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !u.transactions.some((t) => t.annotation(External))) cb.current.onChange(u.state.doc.toString());
            // The caret's line decides whether the block list is open, so it is checked on every move, not only on typing.
            if ((u.docChanged || u.selectionSet) && cb.current.onSlash) cb.current.onSlash(u.state.doc.lineAt(u.state.selection.main.head).text);
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
  }, []);

  useEffect(() => {
    if (view.current) applyText(view.current, props.value);
  }, [props.value]);
  useEffect(() => {
    view.current?.dispatch({ effects: live.current.reconfigure(liveMarkdown(props.live, (l) => cb.current.onToggle(l), (n) => cb.current.onLink(n), (u) => cb.current.onExternal(u))) });
  }, [props.live]);
  useEffect(() => {
    view.current?.dispatch({ effects: attrs.current.reconfigure(EditorView.contentAttributes.of({ spellcheck: String(props.spellcheck), "aria-label": "Note text", "aria-multiline": "true" })) });
  }, [props.spellcheck]);

  useImperativeHandle(handle, () => ({
    focus: () => view.current?.focus(),
    wrap(before, after = "") {
      const v = view.current!;
      const { from, to } = v.state.selection.main;
      v.dispatch({ changes: { from, to, insert: before + v.state.sliceDoc(from, to) + after }, selection: { anchor: from + before.length, head: to + before.length } });
      v.focus();
    },
    insert(text) {
      const v = view.current!;
      const { from, to } = v.state.selection.main;
      v.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
      v.focus();
    },
    lineStart(prefix) {
      const v = view.current!;
      const line = v.state.doc.lineAt(v.state.selection.main.head);
      v.dispatch({ changes: { from: line.from, insert: prefix }, selection: { anchor: v.state.selection.main.head + prefix.length } });
      v.focus();
    },
    replaceLine(text, caret) {
      const v = view.current!;
      const line = v.state.doc.lineAt(v.state.selection.main.head);
      const at = line.from + (caret ?? text.length);
      v.dispatch({ changes: { from: line.from, to: line.to, insert: text }, selection: { anchor: at } });
      v.focus();
    },
    slashStart() {
      const v = view.current!;
      const line = v.state.doc.lineAt(v.state.selection.main.head);
      // An empty line just gets the slash; a line with text keeps it and the list opens on the new line below.
      if (line.text.trim() === "") {
        const indent = line.text; // a line inside a list is indented, and the block belongs at that depth
        v.dispatch({ changes: { from: line.from, to: line.to, insert: `${indent}/` }, selection: { anchor: line.from + indent.length + 1 } });
      } else {
        v.dispatch({ changes: { from: line.to, insert: "\n/" }, selection: { anchor: line.to + 2 } });
      }
      v.focus();
    },
    lineText() {
      const v = view.current;
      return v ? v.state.doc.lineAt(v.state.selection.main.head).text : "";
    },
    caretRect() {
      const v = view.current;
      const c = v?.coordsAtPos(v.state.selection.main.head);
      return c ? { top: c.top, left: c.left, bottom: c.bottom } : { top: 0, left: 0, bottom: 0 };
    },
  }));

  return <div className="live" ref={host} />;
});
