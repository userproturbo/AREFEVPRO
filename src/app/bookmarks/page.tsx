import type { Metadata } from "next";
import { BookmarksList } from "@/components/bookmarks-list";
import { Breadcrumb } from "@/components/breadcrumb";
import { getPosts, getSections } from "@/content/catalog";

export const metadata: Metadata = { title: "Закладки", robots: { index: false, follow: true } };

export default function BookmarksPage() {
  return (
    <div className="wrap inner-page">
      <Breadcrumb current="Закладки" />
      <header className="page-intro">
        <h1>Закладки</h1>
        <p>Сохранённые в этом браузере публикации.</p>
      </header>
      <BookmarksList posts={getPosts()} sections={getSections()} />
    </div>
  );
}
