import type { ContentBlock, Post } from "./model";

export const articleContentVersion = 1;

type ArticleBody = Post["body"];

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
  attrs?: { level?: unknown };
}

function invalidDocument(): never {
  throw new Error("Invalid article document.");
}

function readNode(value: unknown): DocumentNode {
  if (!value || typeof value !== "object" || !("type" in value) || typeof value.type !== "string") {
    invalidDocument();
  }
  return value as DocumentNode;
}

function readChildren(node: DocumentNode) {
  const values = node.content ?? [];
  if (!Array.isArray(values)) invalidDocument();
  return values.map(readNode);
}

function readText(node: DocumentNode) {
  return readChildren(node).map((child) => {
    if (child.type !== "text" || typeof child.text !== "string") invalidDocument();
    return child.text;
  }).join("");
}

export function fromArticleDocument(version: number, value: unknown): ArticleBody {
  if (version !== articleContentVersion) throw new Error("Unsupported article document version.");
  const root = readNode(value);
  if (root.type !== "doc") invalidDocument();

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
        invalidDocument();
    }
  }

  if (section.title || section.blocks.length) body.push(section);
  return body;
}
