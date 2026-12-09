"use client";
import { useState } from "react";
export function CopyCode({ source }: { source: string }) {
  const [message, setMessage] = useState("Копировать код");
  return <button type="button" onClick={async () => {
    try { await navigator.clipboard.writeText(source); setMessage("Скопировано"); }
    catch { setMessage("Выделите код и скопируйте вручную"); }
  }}>{message}</button>;
}
