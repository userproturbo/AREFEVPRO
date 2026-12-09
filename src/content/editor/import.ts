import { MarkdownManager } from "@tiptap/markdown";
import { marked } from "marked";
import { articleExtensions } from "./extensions";
import { readAdvancedDocument, type ArticleJSON } from "./document";

export function importMarkdown(source: string): ArticleJSON {
  if (source.length > 200000) throw Error("Markdown превышает 200 КБ.");
  const tokens = marked.lexer(source);
  const codeSources: string[] = [];
  marked.walkTokens(tokens, (token) => {
    if (token.type === "code") codeSources.push(token.text);
    if (token.type === "html" || token.type === "image" || (token.type === "list_item" && token.task)) {
      throw Error("HTML, изображения и списки задач требуют отдельного импорта. Исходный текст сохранён в поле импорта.");
    }
  });
  const result = new MarkdownManager({ extensions: articleExtensions() }).parse(source);
  try {
    const importedCode: string[] = [];
    const aliases: Record<string, string> = { "c++": "cpp", cxx: "cpp", cc: "cpp", js: "javascript", ts: "typescript", py: "python", sh: "bash" };
    function inspect(node: import("@tiptap/core").JSONContent) {
      if (node.type === "codeBlock") {
        if (typeof node.attrs?.language === "string" && Object.hasOwn(aliases, node.attrs.language)) {
          node.attrs.language = aliases[node.attrs.language];
        }
        importedCode.push((node.content ?? []).map((part) => part.text ?? "").join(""));
      }
      node.content?.forEach(inspect);
    }
    inspect(result);
    if (JSON.stringify(codeSources) !== JSON.stringify(importedCode)) throw Error("code content mismatch");
    return readAdvancedDocument(result);
  }
  catch { throw Error("Документ содержит неподдерживаемые параметры или ссылки. Исходный текст сохранён в поле импорта."); }
}

export { unsupportedPaste, normalizePastedHTML } from "./html-import";
