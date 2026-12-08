import { ArrowLeft, MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookmarkButton } from "@/components/bookmark-button";
import { Breadcrumb } from "@/components/breadcrumb";
import { CategoryBadge, FutureEngagement, PostDate } from "@/components/post-cards";
import { getPost, getPosts, getSection } from "@/content/catalog";
import { sectionPath } from "@/lib/format";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getPosts().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) notFound();

  return {
    title: post.title,
    description: post.summary,
    openGraph: {
      title: post.title,
      description: post.summary,
      siteName: "AREFEVPRO",
      locale: "ru_RU",
      type: "article",
      publishedTime: post.publishedOn,
    },
  };
}

export default async function PostPage({ params }: PageProps) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  const section = getSection(post.section);
  const parent = section ? { title: section.title, href: sectionPath(section.slug) } : undefined;

  return (
    <div className="wrap inner-page article-page">
      <Breadcrumb current={post.title} parent={parent} />
      <article>
        <header className="article-header">
          {section && <Link className="article-category" href={sectionPath(section.slug)}><CategoryBadge section={section} /></Link>}
          <h1>{post.title}</h1>
          <p className="article-summary">{post.summary}</p>
          <div className="article-meta">
            <PostDate date={post.publishedOn} />
            <span className="demo-label">Демонстрационная публикация</span>
            <FutureEngagement />
            <BookmarkButton slug={post.slug} />
          </div>
        </header>
        <div className="article-image frame">
          <Image src={post.cover.src} alt={post.cover.alt} fill preload />
        </div>
        <div className="article-body">
          {post.body.map(({ title, blocks }) => (
            <section key={title}>
              <h2>{title}</h2>
              {blocks.map((block, index) => block.type === "paragraph"
                ? <p key={index}>{block.text}</p>
                : <ul key={index}>{block.items.map((item) => <li key={item}>{item}</li>)}</ul>)}
            </section>
          ))}
        </div>
      </article>
      <section className="comments-panel frame" aria-labelledby="comment-title">
        <MessageSquare size={25} aria-hidden="true" />
        <div>
          <h2 id="comment-title">Комментарии</h2>
          <p>Обсуждения появятся после подключения аккаунтов.</p>
        </div>
      </section>
      <Link className="button button-outline" href={parent?.href ?? "/posts"}>
        <ArrowLeft size={20} aria-hidden="true" /> {parent ? "К публикациям раздела" : "К ленте публикаций"}
      </Link>
    </div>
  );
}
