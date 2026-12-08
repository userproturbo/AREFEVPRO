"use client";

import { Bookmark } from "lucide-react";
import { toggleBookmark, useBookmarkIds } from "@/lib/bookmarks";

export function BookmarkButton({ slug }: { slug: string }) {
  const saved = useBookmarkIds()?.includes(slug) ?? false;
  const label = saved ? "Убрать из закладок" : "Сохранить в закладки";

  return (
    <button
      type="button"
      className="icon-control bookmark-button"
      aria-label={label}
      aria-pressed={saved}
      title={label}
      onClick={() => toggleBookmark(slug)}
    >
      <Bookmark size={21} strokeWidth={1.5} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}
