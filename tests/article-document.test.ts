import assert from "node:assert/strict";
import test from "node:test";
import { articleContentVersion, fromArticleDocument, toArticleDocument } from "../src/content/article-document";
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
  assert.throws(() => fromArticleDocument(2, { type: "doc" }), /version/);
  assert.throws(() => fromArticleDocument(1, { type: "doc", content: [{ type: "html" }] }), /Invalid/);
  assert.throws(() => fromArticleDocument(1, { type: "doc", content: "text" }), /Invalid/);
});
