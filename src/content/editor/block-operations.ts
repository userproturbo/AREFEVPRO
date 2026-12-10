import { Fragment, type Node } from "@tiptap/pm/model";
import { AllSelection, NodeSelection, Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";

export function topLevelBlocks(doc: Node) {
  const blocks: { node: Node; position: number; index: number }[] = [];
  doc.forEach((node, position, index) => blocks.push({ node, position, index }));
  return blocks;
}
export function selectedBlock(state: EditorState) {
  if (state.selection instanceof AllSelection) return undefined;
  const position = state.selection.$from.depth ? state.selection.$from.before(1) : state.selection.from;
  const block = topLevelBlocks(state.doc).find(block => block.position === position);
  return block && state.selection.to <= position + block.node.nodeSize ? block : undefined;
}
/** Table-specific commands target the nearest selected table, independently of root block controls. */
export function selectedTable(state: EditorState) {
  const selection = state.selection;
  if (selection instanceof AllSelection) return undefined;
  if (selection instanceof NodeSelection && selection.node.type.name === "table") return { node: selection.node, position: selection.from };
  for (let depth = selection.$from.depth; depth > 0; depth--) {
    const node = selection.$from.node(depth);
    const position = selection.$from.before(depth);
    if (node.type.name === "table" && selection.to <= position + node.nodeSize) return { node, position };
  }
  return undefined;
}
/** Exact-node deletion must never expand to an ancestor to satisfy the schema. */
export function canDeleteNodeAt(doc: Node, position: number) {
  const node = doc.nodeAt(position);
  if (!node?.isBlock || ["tableRow", "tableCell", "tableHeader", "listItem"].includes(node.type.name)) return false;
  const $position = doc.resolve(position);
  const index = $position.index();
  return $position.parent.canReplace(index, index + 1)
    || $position.parent.canReplaceWith(index, index + 1, doc.type.schema.nodes.paragraph);
}
export function deleteNodeAt(tr: Transaction, position: number) {
  if (!canDeleteNodeAt(tr.doc, position)) return false;
  const node = tr.doc.nodeAt(position)!;
  const $position = tr.doc.resolve(position);
  const index = $position.index();
  closeHistory(tr);
  if ($position.parent.canReplace(index, index + 1)) tr.delete(position, position + node.nodeSize);
  else tr.replaceWith(position, position + node.nodeSize, tr.doc.type.schema.nodes.paragraph.create());
  tr.setSelection(Selection.near(tr.doc.resolve(Math.min(position, tr.doc.content.size))));
  tr.scrollIntoView();
  return true;
}
export function deleteTableAt(tr: Transaction, position: number) {
  return tr.doc.nodeAt(position)?.type.name === "table" && deleteNodeAt(tr, position);
}
export function insertAtBoundary(tr: Transaction, position: number, node: Node) {
  if (position !== tr.doc.content.size && !topLevelBlocks(tr.doc).some(block => block.position === position)) return false;
  closeHistory(tr);
  tr.insert(position, node);
  tr.setSelection(node.isTextblock ? TextSelection.create(tr.doc, position + 1) : NodeSelection.create(tr.doc, position));
  tr.scrollIntoView();
  return true;
}
export function moveBlock(tr: Transaction, position: number, direction: -1 | 1) {
  const blocks = topLevelBlocks(tr.doc);
  const index = blocks.findIndex(block => block.position === position);
  const source = blocks[index];
  const neighbour = blocks[index + direction];
  if (!source || !neighbour) return false;
  const before = direction === -1 ? neighbour : source;
  const after = direction === -1 ? source : neighbour;
  const movedTo = direction === -1 ? neighbour.position : source.position + neighbour.node.nodeSize;
  const original = tr.selection;
  closeHistory(tr);
  tr.replaceWith(before.position, after.position + after.node.nodeSize, Fragment.fromArray([after.node, before.node]));
  if (!(original instanceof AllSelection) && original.from >= position && original.to <= position + source.node.nodeSize) {
    const json = original.toJSON();
    const delta = movedTo - position;
    for (const key of ["anchor", "head"]) if (typeof json[key] === "number") json[key] += delta;
    tr.setSelection(Selection.fromJSON(tr.doc, json));
  } else tr.setSelection(NodeSelection.create(tr.doc, movedTo));
  tr.scrollIntoView();
  return true;
}
export function deleteBlock(tr: Transaction, position: number) {
  const source = topLevelBlocks(tr.doc).find(block => block.position === position);
  if (!source) return false;
  closeHistory(tr);
  if (tr.doc.childCount === 1) {
    tr.replaceWith(0, tr.doc.content.size, tr.doc.type.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, 1));
  } else {
    tr.delete(position, position + source.node.nodeSize);
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(position, tr.doc.content.size))));
  }
  tr.scrollIntoView();
  return true;
}
export const blockTitles: Record<string, string> = {
  paragraph: "Текст", heading: "Заголовок", bulletList: "Маркированный список", orderedList: "Нумерованный список",
  blockquote: "Цитата", horizontalRule: "Разделитель", table: "Таблица", codeBlock: "Программный код",
  informationBlock: "Информационная карточка", diagramBlock: "Диаграмма", mathBlock: "Математическая формула", interactiveBlock: "Интерактивная демонстрация робота", imageBlock: "Изображение",
};
