"use client";
import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { topLevelBlocks } from "@/content/editor/block-operations";

let tooltipSequence = 0;
export function blockBoundaries(onInsert: (doc: Node, position: number, label: string) => void) {
  return Extension.create({
    name: "articleBlockBoundaries",
    addProseMirrorPlugins() {
      return [new Plugin({ props: { decorations(state) {
        const blocks = topLevelBlocks(state.doc);
        const positions = [...blocks.map(block => block.position), state.doc.content.size];
        return DecorationSet.create(state.doc, positions.map((position, index) => {
          const label = index === 0 ? "Добавить блок в начало" : index === blocks.length ? "Добавить блок в конец" : `Добавить блок между ${index} и ${index + 1}`;
          return Decoration.widget(position, view => {
            const gap = document.createElement("div");
            gap.className = "editor-block-gap";
            gap.contentEditable = "false";
            const button = document.createElement("button");
            button.type = "button";
            button.setAttribute("aria-label", label);
            const tooltip = document.createElement("span");
            tooltip.id = "article-gap-tooltip-" + ++tooltipSequence;
            tooltip.className = "editor-gap-tooltip";
            tooltip.setAttribute("role", "tooltip");
            tooltip.textContent = label;
            tooltip.hidden = true;
            button.setAttribute("aria-describedby", tooltip.id);
            button.onpointerenter = button.onfocus = () => { tooltip.hidden = false; };
            button.onpointerleave = button.onblur = () => { tooltip.hidden = true; };
            button.onkeydown = event => { if (event.key === "Escape") tooltip.hidden = true; };
            button.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>';
            button.onmousedown = event => event.preventDefault();
            button.onclick = () => onInsert(view.state.doc, position, label.replace("Добавить блок", "Вставка"));
            gap.append(button, tooltip);
            return gap;
          }, { side: -1, key: `article-gap-${position}-${index}-${blocks.length}`, stopEvent: () => true });
        }));
      } } })];
    },
  });
}
