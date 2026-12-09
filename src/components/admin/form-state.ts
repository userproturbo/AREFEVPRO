"use client";

import { useEffect, useRef, useState } from "react";

export function useCmsForm(path: string) {
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const leaving = useRef(false);
  const saving = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self")) return;
      if (link.pathname === location.pathname && link.search === location.search && link.hash) return;
      if (!window.confirm("В форме есть несохранённые изменения. Покинуть страницу?")) {
        event.preventDefault();
        event.stopPropagation();
      } else {
        event.preventDefault();
        leaving.current = true;
        window.location.assign(link.href);
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  // A browser history restore can reuse the form, including its unsaved fields.
  useEffect(() => {
    function resume() { leaving.current = false; }
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, []);

  async function send(payload: object, result: string) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Не удалось сохранить изменения.");
        return;
      }
      leaving.current = true;
      window.location.replace(`${path}/${data.id}?result=${result}`);
    } catch {
      setError("Сервер не подтвердил операцию. Проверьте соединение и актуальную версию записи.");
    } finally {
      if (!leaving.current) {
        saving.current = false;
        setBusy(false);
      }
    }
  }

  return { dirty, markSaved: () => setDirty(false), markDirty: () => setDirty(true), busy, error, send };
}

export function formString(data: FormData, key: string) {
  return String(data.get(key) ?? "");
}
