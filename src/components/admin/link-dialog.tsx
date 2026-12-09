"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import { safeLink } from "@/content/editor/blocks";
import { insertBlock } from "@/content/editor/commands";

export type LinkSelection = {
  selection: ReturnType<Selection["toJSON"]>;
  from: number;
  to: number;
  text: string;
  href: string;
  newTab: boolean;
  editing: boolean;
};

export function LinkDialog({ editor, initial, onClose }: {
  editor: Editor;
  initial: LinkSelection;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(initial.text);
  const [href, setHref] = useState(initial.href);
  const [newTab, setNewTab] = useState(initial.newTab);
  const [error, setError] = useState("");

  useEffect(() => { dialog.current?.showModal(); }, []);

  function close() {
    const { state, view } = editor;
    view.dispatch(state.tr.setSelection(Selection.fromJSON(state.doc, initial.selection)));
    dialog.current?.close();
    onClose();
    view.focus();
  }

  function apply(event: FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    const url = href.trim();
    if (!safeLink(url)) {
      setError("Укажите безопасный URL — https://, http://, mailto:, путь от / или якорь #.");
      return;
    }
    if (!text.trim()) {
      setError("Введите отображаемый текст ссылки.");
      return;
    }
    const { state, view } = editor;
    const { schema } = state;
    const tr = state.tr.setSelection(Selection.fromJSON(state.doc, initial.selection));
    const mark = schema.marks.link.create({ href: url, target: newTab ? "_blank" : null, rel: "noopener noreferrer nofollow" });

    if (initial.from !== initial.to) {
      if (text === initial.text) {
        tr.removeMark(initial.from, initial.to, schema.marks.link).addMark(initial.from, initial.to, mark);
      } else {
        tr.replaceWith(initial.from, initial.to, schema.text(text, [mark]));
      }
    } else if (tr.selection.$from.parent.inlineContent) {
      tr.replaceSelectionWith(schema.text(text, [mark]), false);
    } else {
      insertBlock(tr, schema.nodes.paragraph.create(null, schema.text(text, [mark])));
    }
    view.dispatch(tr.scrollIntoView());
    dialog.current?.close();
    onClose();
    view.focus();
  }

  function remove() {
    const { state, view } = editor;
    const tr = state.tr.setSelection(Selection.fromJSON(state.doc, initial.selection));
    tr.removeMark(initial.from, initial.to, state.schema.marks.link);
    view.dispatch(tr);
    close();
  }

  return createPortal(<dialog ref={dialog} className="editor-link-dialog" aria-labelledby="editor-link-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <form method="dialog" onSubmit={apply} onChange={(event) => event.stopPropagation()}>
      <h2 id="editor-link-title">{initial.editing ? "Редактирование ссылки" : "Добавить ссылку"}</h2>
      <label>Отображаемый текст
        <input autoFocus value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <label>URL
        <input value={href} onChange={(event) => setHref(event.target.value)} type="text" inputMode="url" />
      </label>
      <label className="editor-checkbox"><input type="checkbox" checked={newTab} onChange={(event) => setNewTab(event.target.checked)} />Открывать в новой вкладке</label>
      {error && <p className="cms-warning" role="alert">{error}</p>}
      <div className="cms-actions">
        <button type="submit" className="button button-primary">{initial.editing ? "Сохранить ссылку" : "Вставить ссылку"}</button>
        <button type="button" className="button button-outline" onClick={close}>Отмена</button>
        {initial.editing && <button type="button" className="button button-outline" onClick={remove}>Удалить ссылку</button>}
      </div>
    </form>
  </dialog>, window.document.body);
}
