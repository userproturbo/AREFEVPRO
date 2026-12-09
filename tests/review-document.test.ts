import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { renderToStaticMarkup } from "react-dom/server";
import { validateArticleDocument, toEditableDocument, tryEditableDocument } from "../src/content/article-document";
import { DocumentRenderer } from "../src/components/blocks/document-renderer";
import { importMarkdown } from "../src/content/editor/import";

test("legacy edge structures remain readable and empty lists gain an editable empty item without mutating storage", () => {
  const cases = [
    { type: "doc", content: [] },
    { type: "doc", content: [{ type: "paragraph" }] },
    { type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [] }] },
    { type: "doc", content: [{ type: "bulletList", content: [] }] },
    { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [] }] }] }] },
    { type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] }, { type: "bulletList" }, { type: "paragraph", content: [{ type: "text", text: "Retain text" }] }] },
  ];
  for (const document of cases) {
    const original = structuredClone(document);
    assert.equal(validateArticleDocument(1, document).ok, true);
    const editable = toEditableDocument(1, document);
    assert.equal(validateArticleDocument(2, editable).ok, true);
    assert.equal(JSON.stringify(editable).includes('"bulletList","content":[]'), false);
    assert.deepEqual(document, original);
  }
});

test("unknown legacy attributes keep legacy reading available but editing refuses silent metadata loss", () => {
  const document = { type: "doc", content: [{ type: "paragraph", attrs: { legacyMetadata: "preserve" }, content: [{ type: "text", text: "Readable legacy text" }] }] };
  const original = structuredClone(document);
  const result = validateArticleDocument(1, document);
  assert.equal(result.ok, true);
  assert.ok(result.ok && JSON.stringify(result.body).includes("Readable legacy text"));
  assert.equal(tryEditableDocument(1, document), undefined);
  assert.throws(() => toEditableDocument(1, document));
  assert.deepEqual(document, original);
});

test("public table rendering honours alignment, merged cells and column widths without changing JSON", async () => {
  const document = { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [
    { type: "tableHeader", attrs: { colspan: 2, rowspan: 1, colwidth: [180, 240], align: "right" }, content: [{ type: "paragraph", content: [{ type: "text", text: "Header" }] }] },
  ] }, { type: "tableRow", content: [
    { type: "tableCell", attrs: { colwidth: [180], align: "center" }, content: [{ type: "paragraph" }] },
    { type: "tableCell", attrs: { colwidth: [240], align: "left" }, content: [{ type: "paragraph" }] },
  ] }] }] };
  const original = structuredClone(document);
  assert.equal(validateArticleDocument(2, document).ok, true);
  const html = renderToStaticMarkup(await DocumentRenderer({ document }));
  assert.match(html, /table style="width:420px"/);
  assert.match(html, /col style="width:180px"/);
  assert.match(html, /col style="width:240px"/);
  for (const align of ["right", "center", "left"]) assert.ok(html.includes('text-align:' + align));
  assert.match(html, /colSpan="2"/i);
  assert.deepEqual(document, original);
});

test("Shiki failure falls back to escaped multiline code and preserves the rest of the article and copy control", () => {
  execFileSync(process.execPath, ["--experimental-test-module-mocks", "--import", "tsx", "--input-type=module", "-"], {
    input: `import assert from 'node:assert/strict';
import {mock} from 'node:test';
mock.module('shiki',{namedExports:{codeToHtml:async()=>{throw Error('forced highlighter failure')}}});
const {DocumentRenderer}=await import('./src/components/blocks/document-renderer.tsx');
const {renderToStaticMarkup}=await import('react-dom/server');
const source='<script>alert(1)</script>\\n    indented';
const document={type:'doc',content:[{type:'codeBlock',attrs:{language:'html',filename:'example.html'},content:[{type:'text',text:source}]},{type:'paragraph',content:[{type:'text',text:'Surviving neighbour'}]}]};
const html=renderToStaticMarkup(await DocumentRenderer({document}));
assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;\\n    indented'));
assert.ok(!html.includes('<script>'));
assert.ok(html.includes('Surviving neighbour'));
assert.ok(html.includes('Копировать код'));
assert.ok(html.includes('example.html'));`,
    stdio: ["pipe", "pipe", "pipe"], timeout: 15000,
  });
});

test("Markdown table alignment survives validation and public rendering", async () => {
  const document = importMarkdown("| A | B |\n| :--- | ---: |\n| 1 | 2 |");
  assert.equal(validateArticleDocument(2, document).ok, true);
  const html = renderToStaticMarkup(await DocumentRenderer({ document }));
  assert.equal((html.match(/text-align:left/g) ?? []).length, 2);
  assert.equal((html.match(/text-align:right/g) ?? []).length, 2);
});
