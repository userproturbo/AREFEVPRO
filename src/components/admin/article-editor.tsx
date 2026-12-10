"use client";

import { useCallback, useMemo, useState } from "react";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { getMarkRange } from "@tiptap/core";
import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import {
  Bold, Italic, Underline, Strikethrough, List, ListOrdered, Quote, Minus, Code, CodeXml,
  Link2, Table2, Undo2, Redo2, Rows3, Columns3, ArrowUp, ArrowDown, ArrowUpFromLine, ArrowDownFromLine,
  Trash2, type LucideIcon,
} from "lucide-react";
import { articleExtensions, specialNode, ArticleCodeBlock } from "@/content/editor/extensions";
import { blockRegistry, isBlockType, type BlockType } from "@/content/editor/blocks";
import { insertAtBoundary, selectedBlock, selectedTable, deleteTableAt, canDeleteNodeAt, deleteNodeAt, moveBlock, deleteBlock, blockTitles } from "@/content/editor/block-operations";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { blockBoundaries } from "./block-boundaries";
import { BlockMenu } from "./block-menu";
import { IconButton } from "./icon-button";
import { DeleteBlockDialog } from "./delete-block-dialog";
import { insertBlock, insertBlocks } from "@/content/editor/commands";
import type { ArticleJSON } from "@/content/editor/document";
import { importMarkdown, unsupportedPaste, normalizePastedHTML } from "@/content/editor/import";
import { BlockView } from "./block-view";
import { MediaPicker } from "./media-library";
import { LinkDialog, type LinkSelection } from "./link-dialog";

const shortcuts: Record<string, string> = {
  "Жирный": "Ctrl/⌘ + B", "Курсив": "Ctrl/⌘ + I", "Подчеркнуть": "Ctrl/⌘ + U", "Зачеркнуть": "Ctrl/⌘ + Shift + S",
  "Список": "Ctrl/⌘ + Shift + 8", "Нумерация": "Ctrl/⌘ + Shift + 7", "Цитата": "Ctrl/⌘ + Shift + B",
  "Код в строке": "Ctrl/⌘ + E", "Блок кода": "Ctrl/⌘ + Alt + C", "Ссылка": "Ctrl/⌘ + K",
  "Отменить": "Ctrl/⌘ + Z", "Повторить": "Ctrl/⌘ + Shift + Z",
};

export function ArticleEditor({ document, onChange }: { document: ArticleJSON; onChange: (value: ArticleJSON) => void }) {
  const [message, setMessage] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [link, setLink] = useState<LinkSelection | null>(null);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);
  const [insertion, setInsertion] = useState<{ doc: ProseMirrorNode; position: number; label: string } | null>(null);
  const [imageInsertion, setImageInsertion] = useState<{
    doc: ProseMirrorNode; position?: number; selection: ReturnType<Selection["toJSON"]>;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ doc: ProseMirrorNode; position: number; label: string; table?: boolean; exactNode?: boolean; selection: ReturnType<Selection["toJSON"]> } | null>(null);
  const [deletedDoc, setDeletedDoc] = useState<ProseMirrorNode | null>(null);
  const openInsertion = useCallback((doc: ProseMirrorNode, position: number, label: string) => {
    setInsertion({ doc, position, label }); setBlockMenuOpen(true);
    requestAnimationFrame(() => window.document.querySelector<HTMLElement>(".editor-add-menu summary")?.focus({ preventScroll: true }));
  }, []);
  const extensions = useMemo(() => articleExtensions()
    .filter((extension) => extension.name !== "codeBlock" && !isBlockType(extension.name))
    .concat([
      blockBoundaries(openInsertion),
      ArticleCodeBlock.extend({ addNodeView() { return ReactNodeViewRenderer(BlockView, { contentDOMElementTag: "code" }); } }),
      ...Object.keys(blockRegistry).map((type) => specialNode(type as BlockType)
        .extend({ addNodeView() { return ReactNodeViewRenderer(BlockView); } })),
    ]), [openInsertion]);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions,
    content: document,
    enableContentCheck: true,
    onContentError: () => setMessage("Документ несовместим с редактором. Сохраните исходные данные перед дальнейшей работой."),
    onUpdate: ({ editor }) => { setDeletedDoc(null); onChange(editor.getJSON() as ArticleJSON); },
    editorProps: {
      transformPastedHTML: normalizePastedHTML,
      attributes: { class: "tiptap-document", "aria-label": "Основной контент", role: "textbox", "aria-multiline": "true" },
      handleKeyDown(view, event) {
        if (["Backspace", "Delete"].includes(event.key) && view.state.selection instanceof NodeSelection) {
          event.preventDefault();
          const { selection, doc } = view.state;
          if (!canDeleteNodeAt(doc, selection.from)) {
            setMessage("Этот вложенный узел нельзя удалить отдельно без изменения родительской структуры. Удаление отменено.");
          } else setPendingDelete({ doc, position: selection.from, label: blockTitles[selection.node.type.name] ?? "Выбранный узел", exactNode: true, selection: selection.toJSON() });
          return true;
        }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          openLink();
          return true;
        }
        return false;
      },
      handlePaste(view, event) {
        const html = event.clipboardData?.getData("text/html");
        if (html && unsupportedPaste(html)) {
          setMessage("Вставка содержит неподдерживаемые элементы. Можно вставить весь материал обычным текстом.");
          if (window.confirm("Вставить весь материал обычным текстом? Форматирование будет снято, текст сохранится.")) {
            const text = event.clipboardData?.getData("text/plain") ?? "";
            view.dispatch(view.state.tr.insertText(text));
          }
          return true;
        }
        return false;
      },
    },
  });

  function openLink() {
    if (!editor) return;
    const { state } = editor;
    const { selection } = state;
    if (selection instanceof TextSelection && (!selection.empty && !selection.$from.sameParent(selection.$to) || selection.$from.parent.type.name === "codeBlock")) {
      setMessage("Для ссылки выберите текст одного абзаца или установите в нём курсор.");
      return;
    }
    let from = selection.from;
    let to = selection instanceof TextSelection ? selection.to : selection.from;
    const mark = state.schema.marks.link;
    const existing = getMarkRange(selection.$from, mark);
    if (selection.empty && existing) ({ from, to } = existing);
    setLink({
      selection: selection.toJSON(), from, to,
      text: state.doc.textBetween(from, to), href: editor.getAttributes("link").href ?? "",
      newTab: editor.getAttributes("link").target === "_blank",
      editing: Boolean(existing || editor.isActive("link")),
    });
  }

  function addTable() {
    if (!editor) return;
    const { nodes } = editor.schema;
    const row = (header: boolean) => nodes.tableRow.create(null, [0, 1, 2].map(() =>
      (header ? nodes.tableHeader : nodes.tableCell).create(null, nodes.paragraph.create())));
    editor.chain().focus().command(({ tr, dispatch }) =>
      dispatch ? insertBlock(tr, nodes.table.create(null, [row(true), row(false), row(false)])) : true).run();
  }

  function addBlock(type: string, attrs?: Record<string, unknown>) {
    if (!editor) return;
    if (insertion && insertion.doc !== editor.state.doc) {
      setMessage("Документ изменился. Выберите позицию вставки ещё раз."); setBlockMenuOpen(false); setInsertion(null); return;
    }
    if (type === "imageBlock") {
      setImageInsertion({ doc: editor.state.doc, position: insertion?.position, selection: editor.state.selection.toJSON() });
      setBlockMenuOpen(false);
      setInsertion(null);
      return;
    }
    editor.chain().focus().command(({ tr, dispatch }) => {
      if (!dispatch) return true;
      const node = tr.doc.type.schema.nodes[type].createAndFill(attrs)!;
      return insertion ? insertAtBoundary(tr, insertion.position, node) : insertBlock(tr, node);
    }).run();
    setBlockMenuOpen(false); setInsertion(null);
  }

  if (!editor) return <p>Загрузка редактора…</p>;

  const currentBlock = selectedBlock(editor.state);
  const currentTable = selectedTable(editor.state);
  const blockCount = editor.state.doc.childCount;
  const currentTitle = currentBlock ? blockTitles[currentBlock.node.type.name] ?? "Блок" : "Выберите один блок";
  function restoreDeleteSelection() {
    if (pendingDelete?.doc === editor!.state.doc) editor!.view.dispatch(editor!.state.tr.setSelection(Selection.fromJSON(editor!.state.doc, pendingDelete.selection)));
    setPendingDelete(null); editor!.view.focus();
  }
  let hasSpecialSelection = false;
  editor.state.doc.nodesBetween(editor.state.selection.from, editor.state.selection.to, (node) => {
    if (isBlockType(node.type.name)) hasSpecialSelection = true;
  });
  const canFormat = editor.state.selection instanceof TextSelection && !hasSpecialSelection && !editor.isActive("codeBlock");

  function tool(label: string, Icon: LucideIcon, command: () => void, options: { active?: boolean; disabled?: boolean } = {}) {
    return <IconButton key={label} label={label} shortcut={shortcuts[label]} icon={Icon}
      aria-pressed={options.active} disabled={options.disabled} onClick={command} />;
  }

  return <section className="advanced-editor" aria-label="Визуальный редактор">
    <div className="editor-tools">
      <div className="editor-toolbar" role="toolbar" aria-label="Форматирование">
        <select aria-label="Стиль текста" disabled={!canFormat}
          value={editor.isActive("heading") ? editor.getAttributes("heading").level : "p"} onChange={(event) => {
            event.stopPropagation();
            if (event.target.value === "p") editor.chain().focus().setParagraph().run();
            else editor.chain().focus().toggleHeading({ level: Number(event.target.value) as 1|2|3|4|5|6 }).run();
          }}>
          <option value="p">Абзац</option>
          {[1,2,3,4,5,6].map((n) => <option key={n} value={n}>Заголовок {n}</option>)}
        </select>
        {tool("Жирный", Bold, () => { editor.chain().focus().toggleBold().run(); }, { active: editor.isActive("bold"), disabled: !canFormat })}
        {tool("Курсив", Italic, () => { editor.chain().focus().toggleItalic().run(); }, { active: editor.isActive("italic"), disabled: !canFormat })}
        {tool("Подчеркнуть", Underline, () => { editor.chain().focus().toggleUnderline().run(); }, { active: editor.isActive("underline"), disabled: !canFormat })}
        {tool("Зачеркнуть", Strikethrough, () => { editor.chain().focus().toggleStrike().run(); }, { active: editor.isActive("strike"), disabled: !canFormat })}
        {tool("Список", List, () => { editor.chain().focus().toggleBulletList().run(); }, { active: editor.isActive("bulletList"), disabled: !canFormat })}
        {tool("Нумерация", ListOrdered, () => { editor.chain().focus().toggleOrderedList().run(); }, { active: editor.isActive("orderedList"), disabled: !canFormat })}
        {tool("Цитата", Quote, () => { editor.chain().focus().toggleBlockquote().run(); }, { active: editor.isActive("blockquote"), disabled: !canFormat })}
        {tool("Разделитель", Minus, () => addBlock("horizontalRule"))}
        {tool("Код в строке", Code, () => { editor.chain().focus().toggleCode().run(); }, { active: editor.isActive("code"), disabled: !canFormat })}
        {tool("Блок кода", CodeXml, () => { editor.chain().focus().toggleCodeBlock().run(); })}
        {tool("Ссылка", Link2, openLink, { active: editor.isActive("link") })}
        {tool("Таблица", Table2, addTable)}
        {tool("Отменить", Undo2, () => { editor.chain().focus().undo().run(); }, { disabled: !editor.can().undo() })}
        {tool("Повторить", Redo2, () => { editor.chain().focus().redo().run(); }, { disabled: !editor.can().redo() })}
      </div>
      {editor.isActive("table") && <div className="editor-toolbar" role="toolbar" aria-label="Редактирование таблицы">
        {tool("Добавить строку", Rows3, () => { editor.chain().focus().addRowAfter().run(); })}
        {tool("Добавить столбец", Columns3, () => { editor.chain().focus().addColumnAfter().run(); })}
        {tool("Удалить строку", Rows3, () => { editor.chain().focus().deleteRow().run(); })}
        {tool("Удалить столбец", Columns3, () => { editor.chain().focus().deleteColumn().run(); })}
        {tool("Удалить таблицу", Trash2, () => { if (currentTable) setPendingDelete({ doc: editor.state.doc, position: currentTable.position, label: "Таблица", table: true, selection: editor.state.selection.toJSON() }); }, { disabled: !currentTable })}
      </div>}
      <div className="editor-block-actions" role="toolbar" aria-label="Управление блоком">
        <span className="editor-current-block">{currentBlock ? `${currentBlock.index + 1}/${blockCount} · ${currentTitle}` : currentTitle}</span>
        {tool("Переместить выше", ArrowUp, () => { if (currentBlock) editor.chain().focus().command(({ tr }) => moveBlock(tr, currentBlock.position, -1)).run(); }, { disabled: !currentBlock || currentBlock.index === 0 })}
        {tool("Переместить ниже", ArrowDown, () => { if (currentBlock) editor.chain().focus().command(({ tr }) => moveBlock(tr, currentBlock.position, 1)).run(); }, { disabled: !currentBlock || currentBlock.index === blockCount - 1 })}
        {tool("Добавить блок до текущего", ArrowUpFromLine, () => { if (currentBlock) openInsertion(editor.state.doc, currentBlock.position, `Вставка перед блоком ${currentBlock.index + 1} · ${currentTitle}`); }, { disabled: !currentBlock })}
        {tool("Добавить блок после текущего", ArrowDownFromLine, () => { if (currentBlock) openInsertion(editor.state.doc, currentBlock.position + currentBlock.node.nodeSize, `Вставка после блока ${currentBlock.index + 1} · ${currentTitle}`); }, { disabled: !currentBlock })}
        {tool("Удалить выбранный блок", Trash2, () => { if (currentBlock) setPendingDelete({ doc: editor.state.doc, position: currentBlock.position, label: currentTitle, selection: editor.state.selection.toJSON() }); }, { disabled: !currentBlock })}
      </div>
      {editor.isActive("link") && <div className="editor-link-actions" aria-label="Действия со ссылкой">
        <span>Ссылка · {editor.getAttributes("link").href}</span>
        {tool("Редактировать ссылку", Link2, openLink)}
        {tool("Удалить ссылку", Trash2, () => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); })}
      </div>}
      <BlockMenu open={blockMenuOpen} onOpen={value => { setBlockMenuOpen(value); if (!value) setInsertion(null); }}
        position={insertion?.label ?? (currentBlock && !(editor.state.selection instanceof TextSelection) ? `Вставка после блока ${currentBlock.index + 1}` : "Вставка в позицию курсора")}
        onPosition={edge => openInsertion(editor.state.doc, edge === "start" ? 0 : editor.state.doc.content.size, edge === "start" ? "Вставка в начало документа" : "Вставка в конец документа")}
        onChoose={addBlock} />
    </div>
    <EditorContent editor={editor} />
    {pendingDelete && <DeleteBlockDialog title={pendingDelete.label} onCancel={restoreDeleteSelection} onConfirm={() => {
      if (pendingDelete.doc !== editor.state.doc) {
        setMessage("Документ изменился. Выберите блок заново."); setPendingDelete(null); return;
      }
      const removed = editor.chain().focus().command(({ tr }) => pendingDelete.table
        ? deleteTableAt(tr, pendingDelete.position) : pendingDelete.exactNode
          ? deleteNodeAt(tr, pendingDelete.position) : deleteBlock(tr, pendingDelete.position)).run();
      if (removed) setDeletedDoc(editor.state.doc);
      else setMessage("Не удалось удалить выбранный узел. Выберите его заново.");
      setPendingDelete(null);
    }} />}
    {deletedDoc && <div className="editor-delete-notice" role="status">Блок удалён.
      <button type="button" className="button button-outline" onClick={() => {
        if (editor.state.doc === deletedDoc) editor.chain().focus().undo().run();
        setDeletedDoc(null);
      }}><Undo2 size={16} aria-hidden="true" />Отменить удаление</button>
    </div>}
    {imageInsertion && <MediaPicker onClose={() => setImageInsertion(null)} onChoose={asset => {
      setImageInsertion(null);
      if (editor.state.doc !== imageInsertion.doc) {
        setMessage("Документ изменился. Выберите позицию вставки ещё раз.");
        return;
      }
      const inserted = editor.chain().focus().command(({ tr, dispatch }) => {
        if (!dispatch) return true;
        const node = tr.doc.type.schema.nodes.imageBlock.create({ ...blockRegistry.imageBlock.defaults, mediaId: asset.id, alt: asset.alt });
        if (imageInsertion.position !== undefined) return insertAtBoundary(tr, imageInsertion.position, node);
        return insertBlock(tr.setSelection(Selection.fromJSON(tr.doc, imageInsertion.selection)), node);
      }).run();
      if (!inserted) setMessage("Не удалось вставить изображение в выбранную позицию.");
    }} />}
    {link && <LinkDialog editor={editor} initial={link} onClose={() => setLink(null)} />}
    {message && <p className="cms-message cms-warning" role="alert">{message}</p>}
    <details className="editor-markdown"><summary>Импорт Markdown</summary>
      <label>Исходный Markdown<textarea rows={8} value={markdown} onChange={(event) => { event.stopPropagation(); setMarkdown(event.target.value); }} /></label>
      <button type="button" className="button button-outline" onClick={() => {
        try {
          const imported = importMarkdown(markdown);
          const inserted = editor.chain().focus().command(({ tr, dispatch }) => {
            if (!dispatch) return true;
            return insertBlocks(tr, imported.content.map((node) => tr.doc.type.schema.nodeFromJSON(node)));
          }).run();
          if (!inserted) throw Error("Не удалось вставить документ. Исходный Markdown сохранён.");
          setMessage("Markdown добавлен в текущую позицию.");
        } catch (error) { setMessage(error instanceof Error ? error.message : "Импорт не выполнен."); }
      }}>Импортировать в позицию курсора</button>
    </details>
  </section>;
}
