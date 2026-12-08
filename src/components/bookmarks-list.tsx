"use client";

import { ArrowRight, Bookmark } from "lucide-react";
import Link from "next/link";
import type { PostSummary, Section } from "@/content/model";
import { useBookmarkIds } from "@/lib/bookmarks";
import { PostGrid } from "./post-cards";

export function BookmarksList({ posts, sections }: { posts: readonly PostSummary[]; sections: readonly Section[] }) {
  const ids = useBookmarkIds();
  if (ids === undefined) return <p className="empty-note" role="status">Загружаем закладки…</p>;

  const saved = posts.filter(({ slug }) => ids.includes(slug));

  return saved.length > 0 ? (
    <section>
      <h2 className="sr-only">Сохранённые публикации</h2>
      <PostGrid posts={saved} sections={sections} />
    </section>
  ) : (
    <div className="empty-note">
      <Bookmark size={26} aria-hidden="true" />
      <h2>Пока нет закладок</h2>
      <p>Сохраните публикации, к которым хотите вернуться.</p>
      <Link className="button button-outline" href="/posts">Открыть ленту <ArrowRight size={19} aria-hidden="true" /></Link>
    </div>
  );
}
