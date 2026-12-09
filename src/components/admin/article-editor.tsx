"use client";

import { useMemo, useState } from "react";
import { EditorContent, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { getMarkRange } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import {
  Bold, Italic, Underline, Strikethrough, List, ListOrdered, Quote, Minus, Code, CodeXml,
  Link2, Table2, Undo2, Redo2, Plus, Info, Workflow, Sigma, Bot, Rows3, Columns3,
  Trash2, type LucideIcon,
} from "lucide-react";
import { articleExtensions, specialNode, ArticleCodeBlock } from "@/content/editor/extensions";
import { blockRegistry, isBlockType, type BlockType } from "@/content/editor/blocks";
import { insertBlock, insertBlocks } from "@/content/editor/commands";
import type { ArticleJSON } from "@/content/editor/document";
import { importMarkdown, unsupportedPaste, normalizePastedHTML } from "@/content/editor/import";
import { BlockView } from "./block-view";
import { LinkDialog, type LinkSelection } from "./link-dialog";

const blockIcons = { informationBlock: Info, diagramBlock: Workflow, mathBlock: Sigma, interactiveBlock: Bot };

export function ArticleEditor({ document, onChange }: { document: ArticleJSON; onChange: (value: ArticleJSON) => void }) {
  const [message, setMessage] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [link, setLink] = useState<LinkSelection | null>(null);
  const [blockMenuOpen, setBlockMenuOpen] = useState(false);
  const extensions = useMemo(() => articleExtensions()
    .filter((extension) => extension.name !== "codeBlock" && !isBlockType(extension.name))
    .concat([
      ArticleCodeBlock.extend({ addNodeView() { return ReactNodeViewRenderer(BlockView, { contentDOMElementTag: "code" }); } }),
      ...Object.keys(blockRegistry).map((type) => specialNode(type as BlockType)
        .extend({ addNodeView() { return ReactNodeViewRenderer(BlockView); } })),
    ]), []);

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions,
    content: document,
    enableContentCheck: true,
    onContentError: () => setMessage("Документ несовместим с редактором. Сохраните исходные данные перед дальнейшей работой."),
    onUpdate: ({ editor }) => onChange(editor.getJSON() as ArticleJSON),
    editorProps: {
      transformPastedHTML: normalizePastedHTML,
      attributes: { class: "tiptap-document", "aria-label": "Основной контент", role: "textbox", "aria-multiline": "true" },
      handleKeyDown(_view, event) {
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
    editor.chain().focus().command(({ tr, dispatch }) =>
      dispatch ? insertBlock(tr, tr.doc.type.schema.nodes[type].createAndFill(attrs)!) : true).run();
    setBlockMenuOpen(false);
  }

  if (!editor) return <p>Загрузка редактора…</p>;

  let hasSpecialSelection = false;
  editor.state.doc.nodesBetween(editor.state.selection.from, editor.state.selection.to, (node) => {
    if (isBlockType(node.type.name)) hasSpecialSelection = true;
  });
  const canFormat = editor.state.selection instanceof TextSelection && !hasSpecialSelection && !editor.isActive("codeBlock");

  function tool(label: string, Icon: LucideIcon, command: () => void, options: { active?: boolean; disabled?: boolean } = {}) {
    return <button key={label} type="button" aria-label={label} title={label}
      aria-pressed={options.active} disabled={options.disabled}
      onMouseDown={(event) => event.preventDefault()} onClick={command}>
      <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
    </button>;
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
        {tool("Inline code", Code, () => { editor.chain().focus().toggleCode().run(); }, { active: editor.isActive("code"), disabled: !canFormat })}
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
        {tool("Удалить таблицу", Trash2, () => { editor.chain().focus().deleteTable().run(); })}
      </div>}
      <details open={blockMenuOpen} onToggle={(event) => setBlockMenuOpen(event.currentTarget.open)} className="editor-add-menu">
        <summary><Plus size={18} aria-hidden="true" />Добавить блок</summary>
        <div>
          {Object.entries(blockRegistry).map(([type, definition]) => {
            const Icon = blockIcons[type as BlockType];
            return <button key={type} type="button" onMouseDown={(event) => event.preventDefault()}
              onClick={() => addBlock(type, definition.defaults)}>
              <Icon size={18} aria-hidden="true" />{definition.title}
            </button>;
          })}
        </div>
      </details>
    </div>
    <EditorContent editor={editor} />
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
