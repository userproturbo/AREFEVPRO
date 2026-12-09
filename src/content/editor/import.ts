import { MarkdownManager } from "@tiptap/markdown";
import { marked } from "marked";
import { safeLink } from "./blocks";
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

export function unsupportedPaste(html: string): boolean {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const supported = new Set(["P","DIV","SPAN","SECTION","ARTICLE","MAIN","HEADER","FOOTER","H1","H2","H3","H4","H5","H6","STRONG","B","EM","I","U","S","DEL","STRIKE","A","UL","OL","LI","BLOCKQUOTE","HR","BR","PRE","CODE","TABLE","THEAD","TBODY","TR","TH","TD"]);
  return [...doc.body.querySelectorAll("*")].some((element) =>
    !supported.has(element.tagName) || [...element.attributes].some(({ name }) => name.startsWith("on")) ||
    (element.tagName === "A" && !safeLink(element.getAttribute("href"))) ||
    (element.hasAttribute("style") && (element.getAttribute("style") ?? "").split(";").filter(Boolean).some((declaration) =>
      !/^(font-weight|font-style|text-decoration(?:-line)?|white-space)\s*:/i.test(declaration.trim()))),

  );
}
