"use client";
import { useEffect, useId, useState, type ButtonHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";

export function IconButton({ label, shortcut, icon: Icon, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string; shortcut?: string; icon: LucideIcon;
}) {
  const id = useId();
  const [tooltip, setTooltip] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!tooltip) return;
    const hide = () => setTooltip(null);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") hide(); };
    window.addEventListener("keydown", escape);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => { window.removeEventListener("keydown", escape); window.removeEventListener("scroll", hide, true); window.removeEventListener("resize", hide); };
  }, [tooltip]);
  function show(button: HTMLButtonElement) {
    if (button.disabled) return;
    const rect = button.getBoundingClientRect();
    const tools = button.closest(".editor-tools")?.getBoundingClientRect();
    const top = rect.top >= 60 ? rect.top - 52 : (tools?.bottom ?? rect.bottom) + 8;
    setTooltip({ left: Math.max(130, Math.min(window.innerWidth - 130, rect.left + rect.width / 2)), top });
  }
  return <>
    <button {...props} type="button" aria-label={label} aria-describedby={tooltip ? id : undefined}
      onPointerEnter={event => { show(event.currentTarget); props.onPointerEnter?.(event); }}
      onPointerLeave={event => { setTooltip(null); props.onPointerLeave?.(event); }}
      onFocus={event => { show(event.currentTarget); props.onFocus?.(event); }}
      onBlur={event => { setTooltip(null); props.onBlur?.(event); }}
      onMouseDown={event => { event.preventDefault(); props.onMouseDown?.(event); }}
      onClick={event => { setTooltip(null); props.onClick?.(event); }}
      onKeyDown={event => { if (event.key === "Escape") setTooltip(null); props.onKeyDown?.(event); }}>
      <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
    </button>
    {tooltip && createPortal(<div role="tooltip" id={id} className="cms-tooltip" style={tooltip}>
      {label}{shortcut && <kbd>{shortcut}</kbd>}
    </div>, document.body)}
  </>;
}
