import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/breadcrumb";
import { SectionHeading } from "@/components/heading";
import { PostGrid } from "@/components/post-cards";
import { getSections, searchPosts } from "@/content/catalog";
import { getQueryParam } from "@/lib/format";

export const metadata: Metadata = {
  title: "Поиск",
  description: "Поиск по публикациям AREFEVPRO.",
  robots: { index: false, follow: true },
};

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const query = getQueryParam((await searchParams).q).slice(0, 160).trim();
  const [results, sections] = query ? await Promise.all([searchPosts(query), getSections()]) : [[], []];

  return (
    <div className="wrap inner-page">
      <Breadcrumb current="Поиск" />
      <header className="page-intro">
        <h1>Поиск</h1>
        <p>Найдите материал по заголовку, теме или словам из текста.</p>
      </header>
      <form className="search-form" method="get" action="/search" role="search">
        <label className="sr-only" htmlFor="query">Поисковый запрос</label>
        <div className="search-field">
          <Search size={22} strokeWidth={1.6} aria-hidden="true" />
          <input id="query" name="q" type="search" defaultValue={query} maxLength={160} placeholder="Например, Robot Fix" required />
        </div>
        <button className="button button-primary" type="submit">Найти</button>
      </form>
      {query ? (
        <section className="page-results" aria-labelledby="search-results-title">
          <div className="results-heading">
            <SectionHeading id="search-results-title">Результаты поиска</SectionHeading>
            <p>Найдено: {results.length}</p>
          </div>
          {results.length > 0 ? <PostGrid posts={results} sections={sections} />
            : <p className="empty-note">По запросу «{query}» ничего не найдено. Попробуйте другое слово или откройте <Link href="/posts">всю ленту</Link>.</p>}
        </section>
      ) : (
        <div className="search-suggestions" aria-label="Примеры запросов">
          <p>Попробуйте</p>
          {["Горы", "Robot Fix", "FPV", "AI"].map((term) => (
            <Link key={term} href={`/search?q=${encodeURIComponent(term)}`}>{term}</Link>
          ))}
        </div>
      )}
    </div>
  );
}
