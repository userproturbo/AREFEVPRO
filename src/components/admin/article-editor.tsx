"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useId, useRef } from "react";

type TextNode = { type: "text"; text: string };
type Paragraph = { type: "paragraph"; content?: TextNode[] };
type Heading = { type: "heading"; attrs: { level: 2 }; content?: TextNode[] };
type ListItem = { type: "listItem"; content: [Paragraph] };
type List = { type: "bulletList"; content?: ListItem[] };
type ArticleNode = Paragraph | Heading | List;

export type EditableDocument = { type: "doc"; content: ArticleNode[] };
export type EditorBlock = { key: number; node: ArticleNode };

const blockLabels = { paragraph: "Абзац", heading: "Заголовок", bulletList: "Маркированный список" };
const emptyParagraph: Paragraph = { type: "paragraph" };

function textOf(node: Paragraph | Heading) {
  return node.content?.map(({ text }) => text).join("") ?? "";
}

function textContent(text: string): TextNode[] {
  return text ? [{ type: "text", text }] : [];
}

function newListItem(): ListItem {
  return { type: "listItem", content: [emptyParagraph] };
}

const createNode = {
  paragraph: (): Paragraph => emptyParagraph,
  heading: (): Heading => ({ type: "heading", attrs: { level: 2 } }),
  bulletList: (): List => ({ type: "bulletList", content: [newListItem()] }),
};

export function ArticleEditor({ blocks, onChange }: { blocks: EditorBlock[]; onChange: (blocks: EditorBlock[]) => void }) {
  const blockKind = useRef<HTMLSelectElement>(null);
  const nextKey = useRef(blocks.length);
  const titleId = useId();

  function replace(index: number, node: ArticleNode) {
    onChange(blocks.map((block, position) => position === index ? { ...block, node } : block));
  }

  function move(index: number, direction: -1 | 1) {
    const next = [...blocks];
    const destination = index + direction;
    [next[index], next[destination]] = [next[destination], next[index]];
    onChange(next);
  }

  return (
    <section className="cms-editor" aria-labelledby={titleId}>
      <h2 id={titleId}>Основной контент</h2>
      <ol className="cms-blocks">
        {blocks.map(({ key, node }, index) => (
          <li key={key} className="cms-block">
            <div className="cms-block-heading">
              <strong>{blockLabels[node.type]}</strong>
              <div className="cms-actions">
                <button className="cms-icon" type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Поднять блок ${index + 1}`}><ArrowUp size={18} /></button>
                <button className="cms-icon" type="button" disabled={index === blocks.length - 1} onClick={() => move(index, 1)} aria-label={`Опустить блок ${index + 1}`}><ArrowDown size={18} /></button>
                <button className="cms-icon" type="button" onClick={() => onChange(blocks.filter((entry) => entry.key !== key))} aria-label={`Удалить блок ${index + 1}`}><Trash2 size={18} /></button>
              </div>
            </div>
            {node.type === "bulletList" ? (
              <div className="cms-list-editor">
                {(node.content ?? []).map((item, position, items) => (
                  <div className="cms-list-item" key={position}>
                    <textarea aria-label={`Пункт ${position + 1} списка ${index + 1}`} rows={2}
                      value={textOf(item.content[0])}
                      onChange={(event) => {
                        const content = textContent(event.target.value);
                        replace(index, {
                          ...node,
                          content: items.map<ListItem>((entry, itemIndex) => position === itemIndex
                            ? { ...entry, content: [{ ...entry.content[0], content }] } : entry),
                        });
                      }} />
                    <button className="cms-icon" type="button" disabled={items.length <= 1} aria-label={`Удалить пункт ${position + 1} списка ${index + 1}`}
                      onClick={() => replace(index, { ...node, content: items.filter((_, itemIndex) => position !== itemIndex) })}><Trash2 size={18} /></button>
                  </div>
                ))}
                <button className="button button-outline" type="button"
                  onClick={() => replace(index, { ...node, content: [...(node.content ?? []), newListItem()] })}>Добавить пункт</button>
              </div>
            ) : (
              <textarea aria-label={`${blockLabels[node.type]} ${index + 1}`}
                value={textOf(node)} rows={node.type === "heading" ? 2 : 4}
                onChange={(event) => replace(index, { ...node, content: textContent(event.target.value) })} />
            )}
          </li>
        ))}
      </ol>
      <div className="cms-add-block">
        <label>Тип блока
          <select ref={blockKind} defaultValue="paragraph">
            {Object.entries(blockLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
          </select>
        </label>
        <button className="button button-outline" type="button" onClick={() => {
          const type = blockKind.current?.value as keyof typeof createNode;
          onChange([...blocks, { key: nextKey.current++, node: createNode[type]() }]);
        }}><Plus size={18} aria-hidden="true" /> Добавить блок</button>
      </div>
    </section>
  );
}
