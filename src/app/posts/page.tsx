import type { Metadata } from "next";
import { Breadcrumb } from "@/components/breadcrumb";
import { PublicationFeed } from "@/components/publication-feed";
import { getPosts, getSections } from "@/content/catalog";
import { getQueryParam } from "@/lib/format";

export const metadata: Metadata = {
  title: "Лента публикаций",
  description: "Все публикации AREFEVPRO о путешествиях, роботах, FPV и AI.",
};

export default async function PostsPage({ searchParams }: {
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const query = getQueryParam((await searchParams).section);
  const [sections, posts] = await Promise.all([getSections(), getPosts()]);
  const selected = sections.some(({ slug }) => slug === query) ? query : "";

  return (
    <div className="wrap inner-page">
      <Breadcrumb current="Публикации" />
      <header className="page-intro">
        <h1>Лента публикаций</h1>
        <p>Материалы о путешествиях, технологиях и личных проектах.</p>
      </header>
      <PublicationFeed key={selected} posts={posts} sections={sections} initialSection={selected} />
    </div>
  );
}
