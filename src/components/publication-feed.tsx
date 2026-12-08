"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { PostSummary, Section } from "@/content/model";
import { SectionHeading } from "./heading";
import { PostGrid } from "./post-cards";

export function PublicationFeed({
  posts,
  sections,
  initialSection = "",
  preview = false,
}: {
  posts: readonly PostSummary[];
  sections: readonly Section[];
  initialSection?: string;
  preview?: boolean;
}) {
  const [selected, setSelected] = useState(initialSection);
  const filters = [{ slug: "", title: "Все" }, ...sections];
  const matches = selected ? posts.filter((post) => post.section === selected) : posts;
  const visible = preview ? matches.slice(0, 3) : matches;

  return (
    <section className={preview ? "feed wrap home-feed" : "feed"} id="feed" aria-label="Лента публикаций">
      <div className="feed-toolbar">
        {preview ? <SectionHeading>Лента публикаций</SectionHeading> : <h2 className="sr-only">Публикации</h2>}
        <div className="feed-filters" role="group" aria-label="Фильтр по разделам">
          {filters.map(({ slug, title }) => (
            <button type="button" className="filter-button" key={slug} aria-controls="feed-results"
              aria-pressed={selected === slug} onClick={() => setSelected(slug)}>
              {title}
            </button>
          ))}
        </div>
      </div>
      <p className="sr-only" role="status">Найдено публикаций: {matches.length}</p>
      <div id="feed-results">
        {visible.length > 0
          ? <PostGrid posts={visible} sections={sections} />
          : <p className="empty-note">В этом разделе пока нет публикаций.</p>}
      </div>
      {preview && (
        <div className="feed-more">
          <Link className="button button-outline" href={selected ? `/posts?section=${encodeURIComponent(selected)}` : "/posts"}>
            Все публикации <ArrowRight size={20} aria-hidden="true" />
          </Link>
        </div>
      )}
    </section>
  );
}
