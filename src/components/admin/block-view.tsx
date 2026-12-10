"use client";

import { useState } from "react";
import { mediaTextLimit } from "@/content/media";
import { MediaPicker } from "./media-library";
import { NodeViewContent, NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Settings2, SquareMousePointer } from "lucide-react";
import { blockRegistry, informationKinds, isBlockType, languages } from "@/content/editor/blocks";
import { IconButton } from "./icon-button";
import { SpecialBlock } from "@/components/blocks/special";

export function BlockView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  const [picking, setPicking] = useState(false);
  const type = node.type.name;
  const title = isBlockType(type) ? blockRegistry[type].title : "Программный код";

  function selectBlock() {
    const position = getPos();
    if (typeof position === "number") editor.commands.setNodeSelection(position);
  }

  return <NodeViewWrapper className="editor-special" data-node-type={type}>
    <div contentEditable={false} onPointerDown={(event) => event.stopPropagation()}>
      <header className="editor-block-header">
        <strong>{title}</strong>
        <IconButton className="cms-icon" label={`Выбрать блок «${title}»`} icon={SquareMousePointer} onClick={() => {
          selectBlock(); editor.view.focus();
        }} />
      </header>
      <details className="editor-block-settings">
        <summary><Settings2 size={16} aria-hidden="true" />Настройки блока</summary>
        <div onFocusCapture={selectBlock} onKeyDown={(event) => event.stopPropagation()}>
          {type === "imageBlock" && <>
            <button type="button" className="button button-outline" onClick={() => setPicking(true)}>Заменить изображение</button>
            {picking && <MediaPicker onClose={() => setPicking(false)} onChoose={asset => {
              updateAttributes({ mediaId: asset.id, alt: asset.alt });
              setPicking(false);
            }} />}
          </>}
          {Object.entries(node.attrs).filter(([key]) => !["version", "component", "mediaId"].includes(key)).map(([key, value]) => {
            if (key === "width") return <label key={key}>Ширина изображения
              <select value={String(value)} onChange={event => updateAttributes({ width: event.target.value })}>
                <option value="full">По ширине статьи</option>
                <option value="compact">Компактная</option>
              </select>
            </label>;
            if (key === "lineNumbers") return <label key={key} className="editor-checkbox">
              <input type="checkbox" checked={Boolean(value)} onChange={(event) => updateAttributes({ [key]: event.target.checked })} />
              Номера строк
            </label>;
            if (key === "language" || key === "kind") return <label key={key}>{key === "language" ? "Язык кода" : "Вариант карточки"}
              <select aria-label={key === "language" ? "Язык кода" : "Вариант карточки"} value={String(value ?? "text")} onChange={(event) => updateAttributes({ [key]: event.target.value })}>
                {(key === "language" ? languages : Object.keys(informationKinds)).map((item) =>
                  <option key={item} value={item}>{key === "kind" ? informationKinds[item as keyof typeof informationKinds] : item}</option>)}
              </select>
            </label>;
            if (key === "initialAngle") return <label key={key}>Начальный угол
              <input type="number" min={-30} max={30} value={Number(value)}
                onChange={(event) => updateAttributes({ initialAngle: Number(event.target.value) })} />
            </label>;
            const label = { source: "Исходный текст", alt: "Альтернативный текст изображения", caption: "Подпись", text: "Текст карточки", filename: "Имя файла" }[key] ?? key;
            return <label key={key}>{label}
              <textarea aria-label={label} maxLength={type === "imageBlock" ? mediaTextLimit : undefined} rows={key === "source" || key === "text" ? 4 : 1} value={String(value)}
                onChange={(event) => updateAttributes({ [key]: event.target.value })} />
            </label>;
          })}
        </div>
      </details>
      {isBlockType(type) && <div onChange={(event) => event.stopPropagation()}><SpecialBlock type={type} attrs={node.attrs} /></div>}
    </div>
    {type === "codeBlock" && <pre className="editor-code"><NodeViewContent<"code"> as="code" style={{ whiteSpace: "pre" }} /></pre>}
  </NodeViewWrapper>;
}
