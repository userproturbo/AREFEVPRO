import assert from "node:assert/strict";
import test from "node:test";
import { articleContentVersion, fromArticleDocument, toArticleDocument, validateArticleDocument } from "../src/content/article-document";
import { posts } from "../src/content/posts";

test("demo publications round-trip through the versioned Tiptap document", () => {
  for (const post of posts) {
    const document = toArticleDocument(post.body);
    assert.equal(document.type, "doc");
    assert.deepEqual(fromArticleDocument(articleContentVersion, document), post.body);
  }
});

test("supports both an empty draft and an opening paragraph without a heading", () => {
  assert.deepEqual(fromArticleDocument(1, { type: "doc", content: [] }), []);
  const body = [{ title: "", blocks: [{ type: "paragraph", text: "Вступление" }] }] as const;
  assert.deepEqual(fromArticleDocument(1, toArticleDocument(body)), body);
});

test("rejects unsupported versions and content outside the supported nodes", () => {
  assert.throws(() => fromArticleDocument(999, { type: "doc" }), /version/);
  assert.throws(() => fromArticleDocument(1, { type: "doc", content: [{ type: "html" }] }), /Invalid/);
  assert.throws(() => fromArticleDocument(1, { type: "doc", content: "text" }), /Invalid/);
});

test("validation returns a safe issue code or the parsed body for future write paths", () => {
  const inline = (child: unknown) => ({ type: "doc", content: [{ type: "paragraph", content: [child] }] });
  assert.deepEqual(validateArticleDocument(1, { type: "doc", content: [] }), { ok: true, body: [] });
  assert.deepEqual(validateArticleDocument("1", {}), { ok: false, issue: "unsupported_version" });
  for (const invalid of [{ type: "doc" }, { type: "doc", content: [null] }, inline({ type: "text", text: 10 })]) {
    assert.deepEqual(validateArticleDocument(1, invalid), { ok: false, issue: "invalid_structure" });
  }
  for (const unsupported of [inline({ type: "image" }), inline({ type: "text", text: "example", marks: [{ type: "bold" }] })]) {
    assert.deepEqual(validateArticleDocument(1, unsupported), { ok: false, issue: "unsupported_node" });
  }
});
