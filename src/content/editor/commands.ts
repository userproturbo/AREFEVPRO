import { NodeSelection, Selection, TextSelection, type Transaction } from "@tiptap/pm/state";
import { Fragment, Slice, type Node as ProseMirrorNode } from "@tiptap/pm/model";

/** Insert beside selected atoms and preserve every unconverted neighbouring node. */
export function insertBlock(tr: Transaction, block: ProseMirrorNode, convertText = false) {
  const { selection } = tr;
  const ordinaryText = selection instanceof TextSelection
    && selection.$from.sameParent(selection.$to)
    && ["paragraph", "heading"].includes(selection.$from.parent.type.name);

  if (convertText && ordinaryText && !selection.empty) {
    const text = tr.doc.textBetween(selection.from, selection.to);
    const content = text ? tr.doc.type.schema.text(text) : undefined;
    block = block.type.create(block.attrs, content);
    tr.replaceSelectionWith(block, false);
  } else {
    let position = selection.to;
    if (ordinaryText) position = selection.from;
    else if (!(selection instanceof NodeSelection) && selection.$to.depth) position = selection.$to.after(1);
    tr.replaceRangeWith(position, position, block);
  }

  let insertedAt: number | undefined;
  tr.doc.descendants((node, position) => {
    if (node === block) insertedAt = position;
  });
  if (insertedAt === undefined) return false;

  if (block.isTextblock) {
    tr.setSelection(TextSelection.create(tr.doc, insertedAt + 1));
  } else {
    const after = insertedAt + block.nodeSize;
    if (!tr.doc.nodeAt(after)?.isTextblock) tr.insert(after, tr.doc.type.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
  }
  tr.scrollIntoView();
  return true;
}

/** Insert an entire imported document as one transaction, retaining its block order. */
export function insertBlocks(tr: Transaction, blocks: ProseMirrorNode[]) {
  if (!blocks.length) return false;
  const { selection } = tr;
  let position = selection.to;
  if (selection instanceof TextSelection && ["paragraph", "heading"].includes(selection.$from.parent.type.name)) {
    position = selection.from;
  } else if (!(selection instanceof NodeSelection) && selection.$to.depth) {
    position = selection.$to.after(1);
  }
  tr.replaceRange(position, position, new Slice(Fragment.fromArray(blocks), 0, 0));
  const last = blocks.at(-1)!;
  let after: number | undefined;
  tr.doc.descendants((node, at) => { if (node === last) after = at + node.nodeSize; });
  if (after !== undefined) tr.setSelection(Selection.near(tr.doc.resolve(after), 1));
  tr.scrollIntoView();
  return true;
}
