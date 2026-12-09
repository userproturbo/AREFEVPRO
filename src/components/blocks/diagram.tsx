"use client";
import { useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { safeDiagram } from "@/content/editor/blocks";

let queue = Promise.resolve();
let sequence = 0;
export function Diagram({ source, caption }: { source: string; caption: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    queue = queue.then(async () => {
      if (!safeDiagram(source)) { setError(true); return; }
      const { default: mermaid } = await import("mermaid");
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "dark",
        htmlLabels: false, suppressErrorRendering: true, maxTextSize: 12000, maxEdges: 200, flowchart: { htmlLabels: false } });
      try {
        const { svg } = await mermaid.render(`arefevpro-diagram-${++sequence}`, source);
        const clean = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true },
          FORBID_TAGS: ["foreignObject", "a", "image", "script", "iframe"], FORBID_ATTR: ["href", "xlink:href"] });
        if (!cancelled && holder.current) {
          holder.current.innerHTML = clean;
          const diagram = holder.current.querySelector("svg");
          if (diagram && diagram.viewBox.baseVal.width > 0) {
            diagram.style.width = diagram.viewBox.baseVal.width + "px";
            diagram.style.maxWidth = "none";
          }
          setError(false);
        }
      } catch { if (!cancelled) setError(true); }
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [source]);
  return <figure className="diagram-block">
    {caption && <figcaption>{caption}</figcaption>}
    {error ? <p role="status">Диаграмма недоступна. Ниже сохранён её исходный текст.</p> : <div ref={holder} aria-label={caption || "Диаграмма"} role="img" />}
    <details><summary>Текст диаграммы</summary><pre>{source}</pre></details>
  </figure>;
}
