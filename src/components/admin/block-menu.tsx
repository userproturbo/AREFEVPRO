"use client";
import { useId, type KeyboardEvent } from "react";
import { Plus, Type, CodeXml, Info, Workflow, Sigma, Bot, ImagePlus } from "lucide-react";
import { blockRegistry } from "@/content/editor/blocks";
const choices = [
  { type: "paragraph", label: "Текст", description: "Обычный абзац с форматированием", icon: Type },
  { type: "codeBlock", label: "Программный код", description: "Язык, имя файла и подсветка в предпросмотре", icon: CodeXml },
  { type: "informationBlock", label: "Информационная карточка", description: "Заметка, совет или предупреждение", icon: Info },
  { type: "diagramBlock", label: "Диаграмма", description: "Схема на языке Mermaid", icon: Workflow },
  { type: "mathBlock", label: "Математическая формула", description: "Формула LaTeX с подписью", icon: Sigma },
  { type: "imageBlock", label: "Изображение", description: "Из медиатеки, с подписью и альтернативным текстом", icon: ImagePlus },
  { type: "interactiveBlock", label: "Интерактивная демонстрация робота", description: "Учебная демонстрация стабилизации", icon: Bot },
];
export function BlockMenu({ open, onOpen, position, onPosition, onChoose }: {
  open: boolean; onOpen: (value: boolean) => void; position: string;
  onPosition: (edge: "start" | "end") => void;
  onChoose: (type: string, attrs?: Record<string, unknown>) => void;
}) {
  const id = useId();
  function keyboard(event: KeyboardEvent<HTMLElement>) {
    const details = event.currentTarget;
    if (event.key === "Escape") { event.preventDefault(); onOpen(false); details.querySelector("summary")?.focus(); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault(); onOpen(true);
    requestAnimationFrame(() => {
      const buttons = [...details.querySelectorAll<HTMLButtonElement>("button")];
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (current + (event.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    });
  }
  return <details open={open} onToggle={event => onOpen(event.currentTarget.open)} className="editor-add-menu" onKeyDown={keyboard}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) onOpen(false); }}>
    <summary aria-describedby={id}><Plus size={18} aria-hidden="true" />Добавить блок</summary>
    <div>
      <p className="editor-insert-position" id={id}>{position}</p>
      <div className="editor-insert-edges"><button type="button" onClick={() => onPosition("start")}>В начало документа</button><button type="button" onClick={() => onPosition("end")}>В конец документа</button></div>
      {choices.map(({ type, label, description, icon: Icon }) => <button key={type} type="button" aria-label={label} aria-describedby={`${id}-${type}`}
        onMouseDown={event => event.preventDefault()} onClick={() => onChoose(type, type in blockRegistry ? blockRegistry[type as keyof typeof blockRegistry].defaults : undefined)}>
        <Icon size={20} aria-hidden="true" /><span><strong>{label}</strong><small id={`${id}-${type}`}>{description}</small></span>
      </button>)}
    </div>
  </details>;
}
