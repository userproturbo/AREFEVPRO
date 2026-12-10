import { readAdvancedDocument, documentText, editableDocumentVersion } from "./editor/document";
import type { ArticleJSON } from "./editor/document";
import type { ContentBlock, Post } from "./model";

export const articleContentVersion = 1;

type ArticleBody = Post["body"];

export type ArticleDocumentIssue = "invalid_structure" | "unsupported_node" | "unsupported_version";

type ArticleDocumentValidation =
  | { ok: true; body: ArticleBody }
  | { ok: false; issue: ArticleDocumentIssue };

function textNodes(text: string) {
  return text ? [{ type: "text", text }] : [];
}

function paragraph(text: string) {
  return { type: "paragraph", content: textNodes(text) };
}

export function toArticleDocument(body: ArticleBody) {
  return {
    type: "doc",
    content: body.flatMap(({ title, blocks }) => [
      ...(title ? [{ type: "heading", attrs: { level: 2 }, content: textNodes(title) }] : []),
      ...blocks.map((block) => block.type === "paragraph" ? paragraph(block.text) : {
        type: "bulletList",
        content: block.items.map((item) => ({ type: "listItem", content: [paragraph(item)] })),
      }),
    ]),
  };
}

interface DocumentNode {
  type: string;
  content?: unknown;
  text?: unknown;
  marks?: unknown;
  attrs?: { level?: unknown };
}

class ArticleDocumentError extends Error {
  constructor(readonly issue: ArticleDocumentIssue) {
    super(issue === "unsupported_version" ? "Unsupported article document version." : "Invalid article document.");
  }
}

function invalidDocument(issue: ArticleDocumentIssue = "invalid_structure"): never {
  throw new ArticleDocumentError(issue);
}

function readNode(value: unknown): DocumentNode {
  if (!value || typeof value !== "object" || !("type" in value) || typeof value.type !== "string") {
    invalidDocument();
  }
  return value as DocumentNode;
}

function readChildren(node: DocumentNode) {
  const values = node.content === undefined ? [] : node.content;
  if (!Array.isArray(values)) invalidDocument();
  return values.map(readNode);
}

function readText(node: DocumentNode) {
  return readChildren(node).map((child) => {
    if (child.type !== "text") invalidDocument("unsupported_node");
    if (typeof child.text !== "string" || !child.text || child.content !== undefined) invalidDocument();
    if (child.marks !== undefined && (!Array.isArray(child.marks) || child.marks.length > 0)) {
      invalidDocument("unsupported_node");
    }
    return child.text;
  }).join("");
}

function readDocument(value: unknown): ArticleBody {
  const root = readNode(value);
  if (root.type !== "doc" || !Array.isArray(root.content)) invalidDocument();

  const body: { title: string; blocks: ContentBlock[] }[] = [];
  let section = { title: "", blocks: [] as ContentBlock[] };

  for (const node of readChildren(root)) {
    switch (node.type) {
      case "heading":
        if (node.attrs?.level !== 2) invalidDocument();
        if (section.title || section.blocks.length) body.push(section);
        section = { title: readText(node), blocks: [] };
        break;
      case "paragraph":
        section.blocks.push({ type: "paragraph", text: readText(node) });
        break;
      case "bulletList":
        section.blocks.push({
          type: "list",
          items: readChildren(node).map((item) => {
            const paragraphs = readChildren(item);
            if (item.type !== "listItem" || paragraphs.length !== 1 || paragraphs[0].type !== "paragraph") {
              invalidDocument();
            }
            return readText(paragraphs[0]);
          }),
        });
        break;
      default:
        invalidDocument("unsupported_node");
    }
  }

  if (section.title || section.blocks.length) body.push(section);
  return body;
}

export function validateArticleDocument(version: unknown, value: unknown): ArticleDocumentValidation {
  if (version === 2 || version === 3) {
    try {
      const doc = readAdvancedDocument(value);
      if (editableDocumentVersion(doc) !== version) return { ok: false, issue: "invalid_structure" };
      return { ok: true, body: [{ title: "", blocks: [{ type: "paragraph", text: documentText(doc) }] }] };
    } catch { return { ok: false, issue: "invalid_structure" }; }
  }
  if (version !== articleContentVersion) return { ok: false, issue: "unsupported_version" };
  try {
    const body = readDocument(value);
    return { ok: true, body };
  } catch (error) {
    if (!(error instanceof ArticleDocumentError)) throw error;
    return { ok: false, issue: error.issue };
  }
}

export function fromArticleDocument(version: number, value: unknown): ArticleBody {
  const result = validateArticleDocument(version, value);
  if (!result.ok) invalidDocument(result.issue);
  return result.body;
}


// Copy legacy input; normalise only the empty-list shape accepted by v1.
export function toEditableDocument(version: number, value: unknown): ArticleJSON {
  const validated = validateArticleDocument(version, value);
  if (!validated.ok) throw new Error("Unsupported or damaged article document");
  if (version !== 1) return readAdvancedDocument(value);
  const copy = structuredClone(value) as ArticleJSON;
  for (const node of copy.content) {
    if (node.type === "bulletList" && !node.content?.length) {
      node.content = [{ type: "listItem", content: [{ type: "paragraph", content: [] }] }];
    }
  }
  return readAdvancedDocument(copy);
}

/** Legacy records can remain readable even when lossless editing is unavailable. */
export function tryEditableDocument(version: number, value: unknown): ArticleJSON | undefined {
  try { return toEditableDocument(version, value); } catch { return undefined; }
}
