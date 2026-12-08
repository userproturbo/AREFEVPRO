import { CalendarDays, Eye, Heart, MessageSquare } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { PostSummary, Section } from "@/content/model";
import { formatDate, postPath } from "@/lib/format";
import { BookmarkButton } from "./bookmark-button";
import { SectionIcon } from "./section-icon";

export function PostDate({ date }: { date: string }) {
  return (
    <time className="post-date" dateTime={date}>
      <CalendarDays size={18} strokeWidth={1.5} aria-hidden="true" />
      {formatDate(date)}
    </time>
  );
}

export function FutureEngagement() {
  return (
    <span className="future-engagement" aria-label="Реакции, комментарии и просмотры появятся позже" role="img"
      title="Реакции, комментарии и просмотры появятся позже">
      <Heart size={16} aria-hidden="true" />
      <MessageSquare size={16} aria-hidden="true" />
      <Eye size={16} aria-hidden="true" />
    </span>
  );
}

export function CategoryBadge({ section }: { section: Section }) {
  return <span className="category-badge"><SectionIcon icon={section.icon} size={19} />{section.title}</span>;
}

export function PostGrid({ posts, sections }: { posts: readonly PostSummary[]; sections: readonly Section[] }) {
  const sectionsBySlug = new Map(sections.map((section) => [section.slug, section]));

  return (
    <div className="post-grid">
      {posts.map((post) => {
        const section = sectionsBySlug.get(post.section);

        return (
          <article className="post-card frame" key={post.slug}>
            <div className="post-cover" aria-hidden="true">
              <Image src={post.cover.src} alt="" fill />
            </div>
            <div className="post-card-copy">
              {section && <CategoryBadge section={section} />}
              <h3><Link href={postPath(post.slug)}>{post.title}</Link></h3>
              <div className="post-card-meta">
                <PostDate date={post.publishedOn} />
                <FutureEngagement />
                <BookmarkButton slug={post.slug} />
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
