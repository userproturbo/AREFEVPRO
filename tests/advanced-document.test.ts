import assert from "node:assert/strict";
import test from "node:test";
import { readAdvancedDocument, documentText } from "../src/content/editor/document";
import { toEditableDocument, validateArticleDocument, toArticleDocument } from "../src/content/article-document";
import { blockRegistry, safeLink } from "../src/content/editor/blocks";
import { importMarkdown } from "../src/content/editor/import";
import { posts } from "../src/content/posts";

test("legacy articles migrate without losing text or block structure", () => {
  for (const post of posts) {
    const original = toArticleDocument(post.body);
    assert.deepEqual(toEditableDocument(1, original), original);
    assert.equal(validateArticleDocument(2, original).ok, true);
  }
});
test("rich formatting, table and special block registry share a valid schema", () => {
  const document = { type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text: "Bold link", marks: [
      { type: "bold" }, { type: "italic" }, { type: "underline" }, { type: "strike" }, { type: "link", attrs: { href: "https://example.test" } },
    ] }] },
    { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }] },
    ...Object.entries(blockRegistry).filter(([type]) => type !== "imageBlock").map(([type, definition]) => ({ type, attrs: definition.defaults })),
    { type: "codeBlock", attrs: { language: "python", filename: "robot.py", lineNumbers: true, version: 1 }, content: [{ type: "text", text: "if True:\n    print('<script>')\n" }] },
  ] };
  assert.deepEqual(readAdvancedDocument(document), document);
  assert.match(documentText(document), /Схема управления/);
  assert.match(documentText(document), /стабилизации/);
});
test("unsupported structure, node attributes, marks, URLs and block parameters fail closed", () => {
  const invalid = [
    { type: "html" }, { type: "paragraph", attrs: { onclick: "alert(1)" } },
    { type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] },
    { type: "interactiveBlock", attrs: { version: 1, component: "arbitrary", initialAngle: 0 } },
    { type: "diagramBlock", attrs: { version: 1, source: "graph LR\n click A callback", caption: "" } },
    { type: "diagramBlock", attrs: { version: 1, source: "%%{init: {securityLevel: 'loose'}}%%\ngraph LR\n A-->B", caption: "" } },
    { type: "mathBlock", attrs: { version: 2, source: "x", caption: "" } },
  ];
  for (const node of invalid) assert.throws(() => readAdvancedDocument({ type: "doc", content: [node] }));
  for (const url of ["javascript:alert(1)", "data:text/html,test", "//outside.test", "/\\outside", "https:\n//test"]) assert.equal(safeLink(url), false);
  assert.equal(validateArticleDocument(999, { type: "doc", content: [] }).ok, false);
});
test("Markdown retains formatting and code indentation, rejects unsupported imports", () => {
  const imported = importMarkdown("# Heading\n\n**bold** and *italic*\n\n1. first\n2. second\n\n> quote\n\n```python\nif True:\n    print(1)\n```");
  assert.match(JSON.stringify(imported), /"bold"/);
  assert.match(documentText(imported), /    print\(1\)/);
  assert.match(JSON.stringify(imported), /orderedList/);
  for (const source of ["<script>alert(1)</script>", "![image](https://example.test/a.png)", "[link](javascript:alert(1))", "- [ ] task"]) assert.throws(() => importMarkdown(source));
});

test("code and formula source render as data with safe fallback", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { DocumentRenderer } = await import("../src/components/blocks/document-renderer");
  const document = readAdvancedDocument({ type: "doc", content: [
    { type: "codeBlock", attrs: { language: "html", filename: "<img onerror=alert(1)>", version: 1, lineNumbers: true },
      content: [{ type: "text", text: "<script>alert(1)</script>\n    indented" }] },
    { type: "mathBlock", attrs: { version: 1, source: "\\href{javascript:alert(1)}{X}", caption: "<script>caption</script>" } },
  ] });
  const html = renderToStaticMarkup(await DocumentRenderer({ document }));
  assert.ok(html.includes("shiki"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>") && !html.includes('href="javascript:'));
  assert.ok(html.includes("indented"));
});
