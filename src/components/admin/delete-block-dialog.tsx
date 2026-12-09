"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
export function DeleteBlockDialog({ title, onConfirm, onCancel }: { title: string; onConfirm: () => void; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return createPortal(<dialog ref={dialog} className="editor-link-dialog" aria-labelledby="delete-block-heading"
    onCancel={event => { event.preventDefault(); dialog.current?.close(); onCancel(); }}>
    <h2 id="delete-block-heading">Удалить блок?</h2>
    <p>«{title}» будет удалён целиком. Действие можно отменить кнопкой «Отменить удаление» или Ctrl/⌘ + Z.</p>
    <div className="cms-actions"><button type="button" className="button button-outline" autoFocus onClick={() => { dialog.current?.close(); onCancel(); }}>Оставить блок</button>
      <button type="button" className="button button-primary" onClick={() => { dialog.current?.close(); onConfirm(); }}>Удалить блок</button></div>
  </dialog>, document.body);
}
