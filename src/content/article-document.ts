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
  if (version !== articleContentVersion) return { ok: false, issue: "unsupported_version" };
  try {
    return { ok: true, body: readDocument(value) };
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
