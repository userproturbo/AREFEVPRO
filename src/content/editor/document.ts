import type { JSONContent } from "@tiptap/core";
import { isMediaId } from "../media";
import { articleSchema } from "./extensions";
import { blockText, isBlockType, languages, safeLink, validBlock } from "./blocks";

export type ArticleJSON = JSONContent & { type: "doc"; content: JSONContent[] };

function verifyNode(value: unknown, depth = 0): asserts value is JSONContent {
  if (!value || typeof value !== "object" || Array.isArray(value) || depth > 30) throw Error("structure");
  const node = value as JSONContent;
  if (typeof node.type !== "string" || Object.keys(node).some((key) => !["type", "content", "attrs", "marks", "text"].includes(key))) throw Error("node");
  const spec = articleSchema().nodes[node.type];
  if (!spec) throw Error("unknown node");
  if (node.type === "text" && (node.attrs !== undefined || node.content !== undefined)) throw Error("text shape");
  if (node.type !== "text" && node.text !== undefined) throw Error("non-text shape");
  if (node.marks !== undefined && node.type !== "text" && node.type !== "hardBreak") throw Error("block marks");
  const attrs = node.attrs ?? {};
  if (!attrs || typeof attrs !== "object" || Array.isArray(attrs) || Object.keys(attrs).some((key) => !Object.hasOwn(spec.spec.attrs ?? {}, key))) throw Error("attrs");
  if (node.type === "heading" && ![1,2,3,4,5,6].includes(attrs.level)) throw Error("heading");
  if (node.type === "orderedList" && attrs.start !== undefined && (!Number.isInteger(attrs.start) || attrs.start < 1 || attrs.start > 10000)) throw Error("list");
  if (node.type === "codeBlock") {
    if (attrs.language != null && !languages.includes(attrs.language)) throw Error("language");
    if (attrs.filename !== undefined && (typeof attrs.filename !== "string" || attrs.filename.length > 200)) throw Error("filename");
    if (attrs.version !== undefined && attrs.version !== 1) throw Error("code version");
    if (attrs.lineNumbers !== undefined && typeof attrs.lineNumbers !== "boolean") throw Error("line numbers");
  }
  if (isBlockType(node.type) && !validBlock(node.type, attrs)) throw Error("block");
  if (node.type === "tableCell" || node.type === "tableHeader") {
    for (const key of ["colspan","rowspan"]) if (attrs[key] !== undefined && (!Number.isInteger(attrs[key]) || attrs[key] < 1 || attrs[key] > 30)) throw Error("cell");
    if (attrs.colwidth != null && (!Array.isArray(attrs.colwidth) || attrs.colwidth.length > 30 || attrs.colwidth.some((n: unknown) => typeof n !== "number" || n < 20 || n > 2000))) throw Error("width");
    if (attrs.align != null && !["left", "right", "center"].includes(attrs.align)) throw Error("align");
  }
  if (node.text !== undefined && (typeof node.text !== "string" || !node.text.isWellFormed() || node.text.includes("\0"))) throw Error("text");
  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks)) throw Error("marks");
    for (const mark of node.marks) {
      if (!mark || typeof mark.type !== "string" || !articleSchema().marks[mark.type] || Object.keys(mark).some((key) => !["type","attrs"].includes(key))) throw Error("mark");
      if (mark.attrs !== undefined && (!mark.attrs || typeof mark.attrs !== "object" || Array.isArray(mark.attrs))) throw Error("mark attrs shape");
      const allowed = articleSchema().marks[mark.type].spec.attrs ?? {};
      if (Object.keys(mark.attrs ?? {}).some((key) => !Object.hasOwn(allowed, key))) throw Error("mark attrs");
      if (mark.type === "link") {
        if (!safeLink(mark.attrs?.href) || (mark.attrs?.target != null && mark.attrs.target !== "_blank") ||
          (mark.attrs?.rel != null && mark.attrs.rel !== "noopener noreferrer nofollow") ||
          (mark.attrs?.class != null)) throw Error("link");
      }
    }
  }
  if (node.content !== undefined) {
    if (!Array.isArray(node.content)) throw Error("children");
    for (const child of node.content) verifyNode(child, depth + 1);
  }
}
export function readAdvancedDocument(value: unknown): ArticleJSON {
  if (JSON.stringify(value).length > 240000) throw Error("size");
  verifyNode(value);
  if (value.type !== "doc" || !Array.isArray(value.content)) throw Error("document");
  const parsed = articleSchema().nodeFromJSON(value);
  // Empty draft documents are valid storage values.
  if (value.content.length) parsed.check();
  return value as ArticleJSON;
}
export function documentText(node: JSONContent): string {
  if (node.type && isBlockType(node.type)) return blockText(node.type, node.attrs ?? {});
  return node.text ?? (node.content ?? []).map(documentText).join(node.type === "paragraph" || node.type === "heading" ? "" : "\n");
}

export function imageBlockIds(document: unknown) {
  const ids = new Set<string>();
  function visit(node: JSONContent) {
    if (node.type === "imageBlock" && isMediaId(node.attrs?.mediaId)) ids.add(node.attrs.mediaId.toLowerCase());
    node.content?.forEach(visit);
  }
  visit(document as JSONContent);
  return [...ids];
}

export function editableDocumentVersion(document: ArticleJSON) {
  return imageBlockIds(document).length ? 3 : 2;
}
