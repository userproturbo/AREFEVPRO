"use client";

import { useSyncExternalStore } from "react";

const storageKey = "arefevpro:bookmarks:v1";
const updateEvent = "arefevpro:bookmarks-changed";
let memoryValue: string | undefined;

function readStoredValue(): string {
  if (memoryValue !== undefined) return memoryValue;
  try {
    return window.localStorage.getItem(storageKey) ?? "[]";
  } catch {
    return "[]";
  }
}

function parseIds(value: string) {
  try {
    const ids: unknown = JSON.parse(value);
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(updateEvent, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(updateEvent, callback);
  };
}

export function useBookmarkIds() {
  const value = useSyncExternalStore(subscribe, readStoredValue, () => undefined);
  return value === undefined ? undefined : parseIds(value);
}

export function toggleBookmark(slug: string) {
  const ids = new Set(parseIds(readStoredValue()));
  if (ids.has(slug)) {
    ids.delete(slug);
  } else {
    ids.add(slug);
  }

  const value = JSON.stringify([...ids]);
  try {
    window.localStorage.setItem(storageKey, value);
    memoryValue = undefined;
  } catch {
    memoryValue = value;
  }
  window.dispatchEvent(new Event(updateEvent));
}
