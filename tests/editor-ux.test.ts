import assert from "node:assert/strict";
import test from "node:test";
import { EditorState, NodeSelection, TextSelection, AllSelection } from "@tiptap/pm/state";
import { CellSelection } from "@tiptap/pm/tables";
import { history, undo, redo } from "@tiptap/pm/history";
import { articleSchema } from "../src/content/editor/extensions";
import { readAdvancedDocument } from "../src/content/editor/document";
import { blockRegistry } from "../src/content/editor/blocks";
import { topLevelBlocks, selectedBlock, insertAtBoundary, moveBlock, deleteBlock } from "../src/content/editor/block-operations";
const schema = articleSchema();
const p = (text: string) => schema.nodes.paragraph.create(null, text ? schema.text(text, [schema.marks.bold.create()]) : undefined);
const nodes = [
  p("Formatted paragraph"),
  schema.nodes.codeBlock.create({ language: "cpp", filename: "balance.cpp", lineNumbers: false, version: 1 }, schema.text("int main() {\n    return 0;\n}")),
  ...Object.entries(blockRegistry).filter(([type]) => type !== "imageBlock").map(([type, definition]) => schema.nodes[type].create(definition.defaults)),
  schema.nodes.bulletList.create(null, [schema.nodes.listItem.create(null, [p("List text"), p("Second paragraph")])]),
  schema.nodes.table.create(null, [schema.nodes.tableRow.create(null, [schema.nodes.tableCell.create({ colwidth: [180], align: "right" }, p("Cell text"))])]),
];
const document = schema.nodes.doc.create(null, nodes);
function stateAt(index: number) { return EditorState.create({ schema, doc: document, selection: NodeSelection.create(document, topLevelBlocks(document)[index].position), plugins: [history()] }); }
function historyRoundTrip(state: EditorState, changed: EditorState) {
  const after = changed.doc.toJSON();
  undo(changed, tr => { changed = changed.apply(tr); });
  assert.deepEqual(changed.doc.toJSON(), state.doc.toJSON());
  redo(changed, tr => { changed = changed.apply(tr); });
  assert.deepEqual(changed.doc.toJSON(), after);
}
test("every logical block moves intact in both directions with independent undo and redo", () => {
  for (let index = 0; index < nodes.length; index++) for (const direction of [-1, 1] as const) {
    const state = stateAt(index);
    const tr = state.tr;
    const neighbour = index + direction;
    const possible = neighbour >= 0 && neighbour < nodes.length;
    assert.equal(moveBlock(tr, topLevelBlocks(document)[index].position, direction), possible);
    if (!possible) { assert.equal(tr.steps.length, 0); continue; }
    const expected = [...nodes];
    [expected[index], expected[neighbour]] = [expected[neighbour], expected[index]];
    const changed = state.apply(tr);
    readAdvancedDocument(changed.doc.toJSON());
    assert.deepEqual(changed.doc.toJSON(), schema.nodes.doc.create(null, expected).toJSON());
    assert.equal(changed.selection instanceof NodeSelection, true);
    assert.deepEqual((changed.selection as NodeSelection).node.toJSON(), nodes[index].toJSON());
    historyRoundTrip(state, changed);
  }
});
test("insertion at the start, between every pair and at the end preserves neighbours and focuses the new paragraph", () => {
  for (const position of [...topLevelBlocks(document).map(block => block.position), document.content.size]) {
    const state = stateAt(0);
    const tr = state.tr;
    assert.ok(insertAtBoundary(tr, position, p("")));
    const changed = state.apply(tr);
    const insertionIndex = topLevelBlocks(changed.doc).findIndex(block => block.position === position);
    const expected = [...nodes]; expected.splice(insertionIndex, 0, p(""));
    assert.deepEqual(changed.doc.toJSON(), schema.nodes.doc.create(null, expected).toJSON());
    assert.equal(changed.selection.from, position + 1);
    assert.equal(changed.selection.$from.parent.type.name, "paragraph");
    historyRoundTrip(state, changed);
  }
  const tr = stateAt(0).tr;
  assert.equal(insertAtBoundary(tr, 2, p("")), false);
  assert.equal(tr.steps.length, 0);
});
test("deletion preserves neighbours, restores every node with undo and keeps the final document editable", () => {
  for (let index = 0; index < nodes.length; index++) {
    const state = stateAt(index); const tr = state.tr;
    assert.ok(deleteBlock(tr, topLevelBlocks(document)[index].position));
    const changed = state.apply(tr);
    assert.deepEqual(changed.doc.toJSON(), schema.nodes.doc.create(null, nodes.filter((_, i) => i !== index)).toJSON());
    historyRoundTrip(state, changed);
  }
  const doc = schema.nodes.doc.create(null, nodes[1]);
  const state = EditorState.create({ schema, doc, plugins: [history()] });
  const tr = state.tr; deleteBlock(tr, 0);
  assert.equal(tr.doc.firstChild?.type.name, "paragraph");
  assert.equal(tr.selection.from, 1);
  historyRoundTrip(state, state.apply(tr));
});
test("text and cell selection follow their whole top-level block without splitting nested structures", () => {
  const table = topLevelBlocks(document).at(-1)!;
  for (const selection of [TextSelection.create(document, table.position + 4), CellSelection.create(document, table.position + 2)]) {
    const state = EditorState.create({ schema, doc: document, selection });
    assert.equal(selectedBlock(state)?.node.type.name, "table");
    const tr = state.tr; moveBlock(tr, table.position, -1);
    assert.equal(tr.selection.constructor, selection.constructor);
    assert.equal(tr.selection.anchor, selection.anchor - nodes.at(-2)!.nodeSize);
    assert.deepEqual(tr.doc.child(nodes.length - 2).toJSON(), table.node.toJSON());
  }
  assert.equal(selectedBlock(EditorState.create({ schema, doc: document, selection: new AllSelection(document) })), undefined);
});

test("table deletion preserves nested containers, siblings, attributes and exact undo/redo", async () => {
  const { selectedTable, deleteTableAt } = await import("../src/content/editor/block-operations");
  const table = nodes.at(-1)!;
  const empty = schema.nodes.paragraph.create();
  const quote = (children: typeof nodes) => schema.nodes.blockquote.create(null, children);
  const list = (children: typeof nodes) => schema.nodes.orderedList.create({ start: 5 }, schema.nodes.listItem.create(null, children));
  const outerTable = (children: typeof nodes) => schema.nodes.table.create(null, schema.nodes.tableRow.create(null,
    schema.nodes.tableCell.create({ align: "center", colwidth: [240] }, children)));
  for (const [before, after] of [
    [table, empty],
    [quote([p("Before"), table, p("After")]), quote([p("Before"), p("After")])],
    [quote([table]), quote([empty])],
    [list([p("Before"), table, p("After")]), list([p("Before"), p("After")])],
    [outerTable([p("Before"), table, p("After")]), outerTable([p("Before"), p("After")])],
    [outerTable([table]), outerTable([empty])],
  ]) {
    const doc = schema.nodes.doc.create(null, before);
    const expected = schema.nodes.doc.create(null, after).toJSON();
    let position = -1;
    doc.descendants((node, at) => { if (node === table) position = at; });
    for (const selection of [TextSelection.create(doc, position + 4), NodeSelection.create(doc, position), CellSelection.create(doc, position + 2)]) {
      const state = EditorState.create({ schema, doc, selection, plugins: [history()] });
      assert.equal(selectedTable(state)?.position, position, "Target the inner table for text, node and cell selections");
      const tr = state.tr;
      assert.ok(deleteTableAt(tr, position));
      const changed = state.apply(tr);
      readAdvancedDocument(changed.doc.toJSON());
      assert.deepEqual(changed.doc.toJSON(), expected);
      historyRoundTrip(state, changed);
    }
  }
  const state = stateAt(0);
  assert.equal(selectedTable(state), undefined);
  assert.equal(deleteTableAt(state.tr, 0), false);
});

test("exact selected-node deletion preserves nested blocks and refuses invalid container changes", async () => {
  const { canDeleteNodeAt, deleteNodeAt } = await import("../src/content/editor/block-operations");
  const empty = schema.nodes.paragraph.create();
  const quote = (children: typeof nodes) => schema.nodes.blockquote.create(null, children);
  const list = (children: typeof nodes) => schema.nodes.orderedList.create({ start: 5 }, schema.nodes.listItem.create(null, children));
  const cell = (children: typeof nodes) => schema.nodes.table.create(null, schema.nodes.tableRow.create(null,
    schema.nodes.tableCell.create({ align: "right", colwidth: [240] }, children)));
  for (const target of nodes.slice(1, 6).concat(nodes.at(-1)!)) {
    for (const [before, after] of [
      [quote([p("Before"), target, p("After")]), quote([p("Before"), p("After")])],
      [list([p("Before"), target, p("After")]), list([p("Before"), p("After")])],
      [cell([p("Before"), target, p("After")]), cell([p("Before"), p("After")])],
      [quote([target]), quote([empty])], [cell([target]), cell([empty])],
    ]) {
      const doc = schema.nodes.doc.create(null, before); let position = -1;
      doc.descendants((node, at) => { if (node === target) position = at; });
      const state = EditorState.create({ schema, doc, selection: NodeSelection.create(doc, position), plugins: [history()] });
      assert.ok(canDeleteNodeAt(doc, state.selection.from)); const tr = state.tr;
      assert.ok(deleteNodeAt(tr, state.selection.from)); const changed = state.apply(tr);
      assert.deepEqual(changed.doc.toJSON(), schema.nodes.doc.create(null, after).toJSON());
      readAdvancedDocument(changed.doc.toJSON()); historyRoundTrip(state, changed);
    }
  }
  const doc = schema.nodes.doc.create(null, cell([p("Keep")]));
  for (const position of [1, 2]) { // A sole table row or cell cannot be replaced with a paragraph.
    const state = EditorState.create({ schema, doc, selection: NodeSelection.create(doc, position) });
    assert.equal(canDeleteNodeAt(doc, position), false); const tr = state.tr;
    assert.equal(deleteNodeAt(tr, position), false); assert.equal(tr.steps.length, 0); assert.ok(tr.doc.eq(doc));
  }
});
