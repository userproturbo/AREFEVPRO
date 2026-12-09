import { Node, getSchema, type Extensions } from "@tiptap/core";
import { insertBlock } from "./commands";
import BaseCodeBlock from "@tiptap/extension-code-block";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { blockRegistry, type BlockType, safeLink } from "./blocks";

// CodeBlock keeps the standard ProseMirror node name for Markdown compatibility.
export const ArticleCodeBlock = BaseCodeBlock.extend({
  addCommands() {
    return {
      ...this.parent?.(),
      toggleCodeBlock: (attrs) => ({ tr, dispatch }) => {
        if (!dispatch) return true;
        return insertBlock(tr, tr.doc.type.schema.nodes.codeBlock.create(attrs), true);
      },
    };
  },
  addAttributes() {
    return { ...this.parent?.(), filename: { default: "" }, lineNumbers: { default: true }, version: { default: 1 } };
  },
});
export function specialNode(type: BlockType) {
  const definition = blockRegistry[type];
  return Node.create({
    name: type, group: "block", atom: true, selectable: true, draggable: true,
    addAttributes() {
      return Object.fromEntries(Object.entries(definition.defaults).map(([name, value]) => [name, { default: value }]));
    },
    // Clipboard HTML never gets to supply custom block attributes.
    parseHTML() { return []; },
    renderHTML() { return ["div", { "data-arefevpro-block": type }, definition.title]; },
  });
}
export function articleExtensions(): Extensions {
  return [
    StarterKit.configure({
      // Explicit boundary controls allow typing after any final node without adding hidden content on unrelated moves.
      trailingNode: false, codeBlock: false, heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: { openOnClick: false, autolink: false, HTMLAttributes: { target: null }, isAllowedUri: (url) => safeLink(url) },
    }),
    ArticleCodeBlock,
    TableKit.configure({ table: { resizable: false } }),
    ...Object.keys(blockRegistry).map((type) => specialNode(type as BlockType)),
  ];
}
let schema: ReturnType<typeof getSchema> | undefined;
export function articleSchema() { return schema ??= getSchema(articleExtensions()); }
