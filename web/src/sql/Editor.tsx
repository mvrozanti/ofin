import { useEffect, useRef } from "react";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { autocompletion, closeBrackets } from "@codemirror/autocomplete";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { SQLite, sql } from "@codemirror/lang-sql";
import { tags } from "@lezer/highlight";
import { SCHEMA } from "./db.ts";

const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--mv-accent)" },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--mv-tone-2)" },
  { tag: tags.number, color: "var(--mv-tone-3)" },
  { tag: tags.comment, color: "var(--mv-text-ghost)", fontStyle: "italic" },
  { tag: [tags.function(tags.variableName), tags.standard(tags.name)], color: "var(--mv-tone-3)" },
]);

const theme = EditorView.theme({
  "&": { background: "var(--surface-inset)", color: "var(--text-body)", border: "1px solid var(--border-strong)", borderRadius: "var(--radius-md)", fontSize: "13px" },
  "&.cm-focused": { outline: "none", borderColor: "var(--accent)" },
  ".cm-content": { fontFamily: "var(--font-mono)", padding: "10px 0", caretColor: "var(--accent)" },
  ".cm-gutters": { display: "none" },
  ".cm-activeLine": { background: "var(--accent-faint)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { background: "var(--accent-subtle) !important" },
  ".cm-tooltip": { background: "var(--surface-card)", border: "1px solid var(--border-strong)", color: "var(--text-body)" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { background: "var(--accent-subtle)", color: "var(--text-headline)" },
}, { dark: true });

const schema = Object.fromEntries(SCHEMA.map((t) => [t.name, t.columns.map((c) => ({ label: c.name, type: "property", detail: c.type, info: c.note || undefined }))]));

export function SqlEditor({ value, onChange, onRun }: { value: string; onChange: (v: string) => void; onRun: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const runRef = useRef(onRun);
  const changeRef = useRef(onChange);
  runRef.current = onRun;
  changeRef.current = onChange;

  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(), closeBrackets(), autocompletion(),
          keymap.of([{ key: "Mod-Enter", run: () => { runRef.current(); return true; } }, ...defaultKeymap, ...historyKeymap]),
          sql({ dialect: SQLite, schema, upperCaseKeywords: false }),
          syntaxHighlighting(highlight), theme, placeholder("SELECT mes, sobrou FROM meses ORDER BY mes DESC"),
          EditorView.lineWrapping,
          EditorView.updateListener.of((u) => { if (u.docChanged) changeRef.current(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    return () => { v.destroy(); view.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className="sql-editor" />;
}
