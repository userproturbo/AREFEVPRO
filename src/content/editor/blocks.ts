import { isMediaId, mediaTextLimit } from "../media";

export const languages = ["text", "javascript", "typescript", "python", "cpp", "c", "json", "bash", "sql", "css", "html"] as const;
export const informationKinds = { note: "Заметка", tip: "Совет", important: "Важно", warning: "Предупреждение" };
export function safeLink(value: unknown): value is string {
  if (typeof value !== "string" || /[\s\u0000-\u001f\\]/u.test(value)) return false;
  if (/^https?:\/\//i.test(value)) {
    try { return Boolean(new URL(value).hostname); } catch { return false; }
  }
  return /^mailto:[^?]+/i.test(value) || /^\/(?!\/)/.test(value) || /^#[\w-]+$/.test(value);
}
export function safeDiagram(source: string) {
  return source.length <= 12000 && /^(flowchart|graph|sequenceDiagram|stateDiagram-v2|classDiagram|erDiagram|pie)\b/.test(source.trim())
    && !/%%\{|^\s*---|\b(click|href|callback|call|style|classDef|linkStyle)\b|<|javascript:|https?:|data:/im.test(source);
}
export const blockRegistry = {
  informationBlock: { version: 1, title: "Информация", defaults: { version: 1, kind: "note", text: "Текст заметки" } },
  diagramBlock: { version: 1, title: "Диаграмма", defaults: { version: 1, source: "flowchart LR\n  A[Датчик] --> B[Регулятор]\n  B --> C[Моторы]", caption: "Схема управления" } },
  mathBlock: { version: 1, title: "Формула", defaults: { version: 1, source: "u = K_p e + K_d \\frac{de}{dt}", caption: "Закон коррекции" } },
  imageBlock: { version: 1, title: "Изображение", defaults: { version: 1, mediaId: "", alt: "", caption: "", width: "full" } },
  interactiveBlock: { version: 1, title: "Балансирующий робот", defaults: { version: 1, component: "balance-robot", initialAngle: 0 } },
} as const;
export type BlockType = keyof typeof blockRegistry;
export function isBlockType(type: string): type is BlockType { return Object.hasOwn(blockRegistry, type); }
export function blockText(type: BlockType, attrs: Record<string, unknown>) {
  if (type === "interactiveBlock") return "Упрощённая демонстрация стабилизации двухколёсного робота";
  return [attrs.caption, attrs.text, attrs.source, attrs.alt].filter((value) => typeof value === "string").join("\n");
}
export function validBlock(type: BlockType, attrs: Record<string, unknown>) {
  const definition = blockRegistry[type];
  const keys = Object.keys(definition.defaults);
  if (attrs.version !== definition.version || Object.keys(attrs).some((key) => !keys.includes(key))) return false;
  const text = (value: unknown, max: number) => typeof value === "string" && value.length <= max;
  switch (type) {
    case "informationBlock": return typeof attrs.kind === "string" && Object.hasOwn(informationKinds, attrs.kind) && text(attrs.text, 12000);
    case "diagramBlock": return typeof attrs.source === "string" && safeDiagram(attrs.source) && text(attrs.caption, 300);
    case "mathBlock": return text(attrs.source, 4000) && text(attrs.caption, 300);
    case "imageBlock": return isMediaId(attrs.mediaId) &&
      text(attrs.alt, mediaTextLimit) && text(attrs.caption, mediaTextLimit) &&
      (attrs.width === "full" || attrs.width === "compact");
    case "interactiveBlock": return attrs.component === "balance-robot" && typeof attrs.initialAngle === "number" && Number.isFinite(attrs.initialAngle) && Math.abs(attrs.initialAngle) <= 30;
  }
}
