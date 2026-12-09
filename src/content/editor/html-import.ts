import { DOMParser as ProseMirrorDOMParser } from "@tiptap/pm/model";
import { articleSchema } from "./extensions";
import { documentText, readAdvancedDocument } from "./document";
import { languages, safeLink } from "./blocks";

const supported = new Set(["P","DIV","SPAN","SECTION","ARTICLE","MAIN","HEADER","FOOTER","H1","H2","H3","H4","H5","H6","STRONG","B","EM","I","U","S","DEL","STRIKE","A","UL","OL","LI","BLOCKQUOTE","HR","BR","PRE","CODE","TABLE","THEAD","TBODY","TR","TH","TD","COLGROUP","COL"]);
const attributes: Record<string, string[]> = {
  A: ["href", "target", "rel"], OL: ["start"], TD: ["colspan", "rowspan", "colwidth", "align", "width"],
  TH: ["colspan", "rowspan", "colwidth", "align", "width"], COL: ["width", "span"],
};
const aliases: Record<string, string> = { "c++": "cpp", cxx: "cpp", cc: "cpp", js: "javascript", ts: "typescript", py: "python", sh: "bash" };
function reject(): never { throw Error("HTML содержит неподдерживаемые значимые параметры. Выберите вставку обычного текста или отмените действие."); }
function integer(value: string | null, min: number, max: number) {
  return value !== null && /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;
}
function prepareHTML(html: string) {
  if (html.length > 200000) reject();
  const dom = new DOMParser().parseFromString(html, "text/html");
  if (dom.head.textContent?.trim() || dom.querySelector("style,script")) reject();
  for (const element of dom.body.querySelectorAll<HTMLElement>("*")) {
    const tag = element.tagName;
    if (!supported.has(tag)) reject();
    for (const attr of element.attributes) {
      const inert = attr.name === "class" || /^aria-(?!hidden$)/.test(attr.name)
        || ["data-message-author-role", "data-start", "data-end", "data-is-last-node", "data-is-only-node"].includes(attr.name);
      if (!inert && attr.name !== "style" && !attributes[tag]?.includes(attr.name)) reject();
    }
    for (let index = 0; index < element.style.length; index++) {
      const name = element.style[index];
      const value = element.style.getPropertyValue(name).trim().toLowerCase();
      const cell = tag === "TD" || tag === "TH";
      const allowed = name === "font-weight" && /^(normal|400|bold|600|700|800|900)$/.test(value)
        || name === "font-style" && /^(normal|italic)$/.test(value)
        || /^(text-decoration|text-decoration-line)$/.test(name) && /^(none|underline|line-through|underline line-through|line-through underline)$/.test(value)
        || name === "white-space" && ["PRE", "CODE"].includes(tag) && /^(pre|pre-wrap)$/.test(value)
        || name === "text-align" && cell && /^(left|right|center)$/.test(value)
        || name === "width" && ["COL", "TD", "TH"].includes(tag) && /^\d+px$/.test(value) && integer(value.slice(0, -2), 20, 2000);
      if (!allowed || element.style.getPropertyPriority(name)) reject();
    }
    if (tag === "OL" && element.hasAttribute("start") && !integer(element.getAttribute("start"), 1, 10000)) reject();
    if (["TD", "TH", "COL"].includes(tag)) {
      for (const key of ["colspan", "rowspan", "span"]) if (element.hasAttribute(key) && !integer(element.getAttribute(key), 1, 30)) reject();
      if (element.hasAttribute("align") && !/^(left|right|center)$/i.test(element.getAttribute("align")!)) reject();
      if (element.hasAttribute("width") && !integer(element.getAttribute("width"), 20, 2000)) reject();
      if (element.hasAttribute("colwidth") && (element.getAttribute("colwidth")!.split(",").length > 30 || !element.getAttribute("colwidth")!.split(",").every(value => integer(value, 20, 2000)))) reject();
      const width = element.getAttribute("width") || element.style.width.replace(/px$/, "");
      if (width) {
        if (tag === "COL") element.setAttribute("width", width);
        else if (!element.hasAttribute("colwidth")) {
          if (Number(element.getAttribute("colspan") ?? 1) !== 1) reject();
          element.setAttribute("colwidth", width);
        } else if (element.getAttribute("colwidth")!.split(",").reduce((sum, value) => sum + Number(value), 0) !== Number(width)) reject();
      }
      // Tiptap's colgroup importer handles one physical column per cell.
      if (element.closest("table")?.querySelector("colgroup") && ["colspan", "rowspan", "span"].some(key => Number(element.getAttribute(key) ?? 1) !== 1)) reject();
    }
    if (tag === "A") {
      if (!safeLink(element.getAttribute("href"))) reject();
      if (![null, "", "_self", "_blank"].includes(element.getAttribute("target"))) reject();
      const rel = (element.getAttribute("rel") ?? "").split(/\s+/).filter(Boolean);
      if (rel.some(value => !["noopener", "noreferrer", "nofollow"].includes(value))) reject();
      element.removeAttribute("class");
      if (element.getAttribute("target") !== "_blank") element.removeAttribute("target");
      element.setAttribute("rel", "noopener noreferrer nofollow");
    }
    if (tag === "CODE") {
      const language = [...element.classList].find(name => name.startsWith("language-"))?.slice(9);
      if (language) {
        const canonical = aliases[language] ?? language;
        if (!(languages as readonly string[]).includes(canonical)) reject();
        element.classList.remove("language-" + language);
        element.classList.add("language-" + canonical);
      }
    }
  }
  return dom;
}
export function importFormattedHTML(html: string) {
  const dom = prepareHTML(html);
  const document = readAdvancedDocument(ProseMirrorDOMParser.fromSchema(articleSchema()).parse(dom.body).toJSON());
  const compact = (value: string) => value.replace(/\s+/gu, "");
  if (compact(dom.body.textContent ?? "") !== compact(documentText(document))) reject();
  const originalCode = [...dom.body.querySelectorAll("pre")].map(node => node.textContent ?? "");
  const importedCode: string[] = [];
  function collect(node: import("@tiptap/core").JSONContent) {
    if (node.type === "codeBlock") importedCode.push((node.content ?? []).map(part => part.text ?? "").join(""));
    node.content?.forEach(collect);
  }
  collect(document);
  if (JSON.stringify(originalCode) !== JSON.stringify(importedCode)) reject();
  return document;
}
export function normalizePastedHTML(html: string) {
  try { return prepareHTML(html).body.innerHTML; } catch { return html; }
}
export function unsupportedPaste(html: string): boolean {
  try { importFormattedHTML(html); return false; } catch { return true; }
}
