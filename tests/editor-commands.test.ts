import { engineeringMarkdown } from "./fixtures/engineering-markdown";
import assert from "node:assert/strict";
import test from "node:test";
import { AllSelection, EditorState, NodeSelection, TextSelection } from "@tiptap/pm/state";
import { history, undo, redo, closeHistory } from "@tiptap/pm/history";
import { articleSchema } from "../src/content/editor/extensions";
import { insertBlock, insertBlocks } from "../src/content/editor/commands";
import { blockRegistry } from "../src/content/editor/blocks";
import { importMarkdown } from "../src/content/editor/import";
import { documentText } from "../src/content/editor/document";

const schema = articleSchema();
const specialNodes = Object.entries(blockRegistry).filter(([type]) => type !== "imageBlock").map(([type, definition]) => schema.nodes[type].create(definition.defaults));
const paragraph = schema.nodes.paragraph.create(null, schema.text("Original paragraph"));
const code = schema.nodes.codeBlock.create({ language: "cpp", filename: "robot.cpp", lineNumbers: true, version: 1 }, schema.text("int main() {\n    return 0;\n}"));

test("insertion at each selected special block preserves that block, attributes and neighbours", () => {
  for (const selected of [...specialNodes, code]) {
    const doc = schema.nodes.doc.create(null, [paragraph, selected, paragraph]);
    const state = EditorState.create({ schema, doc, selection: NodeSelection.create(doc, paragraph.nodeSize) });
    const tr = state.tr;
    assert.equal(insertBlock(tr, schema.nodes.codeBlock.create(), true), true);
    assert.deepEqual(tr.doc.child(1).toJSON(), selected.toJSON());
    assert.deepEqual(tr.doc.child(0).toJSON(), paragraph.toJSON());
    assert.deepEqual(tr.doc.lastChild?.toJSON(), paragraph.toJSON());
    assert.equal(tr.doc.child(2).type.name, "codeBlock");
  }
});

test("inserting special blocks into a selected code block preserves its source and metadata", () => {
  for (const special of specialNodes) {
    const doc = schema.nodes.doc.create(null, [code, paragraph]);
    const state = EditorState.create({ schema, doc, selection: NodeSelection.create(doc, 0) });
    const tr = state.tr;
    assert.ok(insertBlock(tr, special));
    assert.deepEqual(tr.doc.firstChild?.toJSON(), code.toJSON());
    assert.deepEqual(tr.doc.child(1).toJSON(), special.toJSON());
  }
});

test("CodeBlock converts only selected ordinary text, and AllSelection appends without rewriting", () => {
  const doc = schema.nodes.doc.create(null, [paragraph, ...specialNodes, code, paragraph]);
  const state = EditorState.create({ schema, doc, selection: TextSelection.create(doc, 1, 9) });
  const tr = state.tr;
  assert.ok(insertBlock(tr, schema.nodes.codeBlock.create(), true));
  assert.equal(tr.doc.firstChild?.textContent, "Original");
  assert.equal(tr.doc.child(1).textContent, " paragraph");
  for (const node of specialNodes) assert.ok(JSON.stringify(tr.doc.toJSON()).includes(JSON.stringify(node.toJSON())));

  const all = EditorState.create({ schema, doc, selection: new AllSelection(doc) }).tr;
  assert.ok(insertBlock(all, schema.nodes.codeBlock.create(), true));
  for (let i = 0; i < doc.childCount; i++) assert.deepEqual(all.doc.child(i).toJSON(), doc.child(i).toJSON());
});

test("undo and redo restore inserted blocks and independent edits of block attributes", () => {
  const doc = schema.nodes.doc.create(null, [paragraph, specialNodes[2], code]);
  let state = EditorState.create({ schema, doc, selection: NodeSelection.create(doc, paragraph.nodeSize), plugins: [history()] });
  const tr = state.tr;
  insertBlock(tr, schema.nodes.codeBlock.create(), true);
  state = state.apply(tr);
  const added = state.doc.toJSON();
  undo(state, (transaction) => { state = state.apply(transaction); });
  assert.deepEqual(state.doc.toJSON(), doc.toJSON());
  redo(state, (transaction) => { state = state.apply(transaction); });
  assert.deepEqual(state.doc.toJSON(), added);
  let mathAt = 0;
  state.doc.descendants((node, at) => { if (node.type.name === "mathBlock") mathAt = at; });
  const originalMath = state.doc.nodeAt(mathAt)!;
  state = state.apply(closeHistory(state.tr).setNodeMarkup(mathAt, undefined, { ...originalMath.attrs, source: "y^3" }));
  const changed = state.doc.toJSON();
  undo(state, (transaction) => { state = state.apply(transaction); });
  assert.deepEqual(state.doc.toJSON(), added);
  redo(state, (transaction) => { state = state.apply(transaction); });
  assert.deepEqual(state.doc.toJSON(), changed);
});


test("engineering Markdown retains the C++ fenced source through every subsequent block insertion", () => {
  const imported = importMarkdown(engineeringMarkdown);
  let state = EditorState.create({ schema, doc: schema.nodeFromJSON(imported) });
  const importedCode = imported.content.find((node) => node.type === "codeBlock")!;
  assert.equal(importedCode.attrs?.language, "cpp");
  assert.equal(importedCode.content?.[0].text, "int main() {\n    return 0;\n}");
  for (const node of [...specialNodes, code]) {
    const tr = state.tr.setSelection(new AllSelection(state.doc));
    insertBlock(tr, node);
    state = state.apply(tr);
  }
  state.doc.check();
  const result = state.doc.toJSON();
  assert.ok(documentText(result).includes("Описание алгоритма"));
  const blocks = result.content.filter((node: { type: string }) => node.type === "codeBlock");
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks[0], schema.nodeFromJSON(importedCode).toJSON());
});


test("batch Markdown insertion preserves original order and selected neighbouring blocks", () => {
  const imported = importMarkdown(engineeringMarkdown);
  const doc = schema.nodes.doc.create(null, [specialNodes[2], code]);
  const tr = EditorState.create({ schema, doc, selection: NodeSelection.create(doc, 0) }).tr;
  const blocks = imported.content.map((node) => schema.nodeFromJSON(node));
  assert.ok(insertBlocks(tr, blocks));
  assert.deepEqual(tr.doc.firstChild?.toJSON(), specialNodes[2].toJSON());
  for (let i = 0; i < blocks.length; i++) assert.deepEqual(tr.doc.child(i + 1).toJSON(), blocks[i].toJSON());
  assert.deepEqual(tr.doc.lastChild?.toJSON(), code.toJSON());
});
