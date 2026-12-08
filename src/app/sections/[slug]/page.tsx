import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/breadcrumb";
import { SectionHeading } from "@/components/heading";
import { PostGrid } from "@/components/post-cards";
import { SectionIcon } from "@/components/section-icon";
import { getPosts, getSection, getSections } from "@/content/catalog";

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getSections().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const section = getSection((await params).slug);
  if (!section) notFound();

  return { title: section.title, description: section.description };
}

export default async function SectionPage({ params }: PageProps) {
  const section = getSection((await params).slug);
  if (!section) notFound();

  const posts = getPosts(section.slug);

  return (
    <div className="wrap inner-page">
      <Breadcrumb current={section.title} />
      <header className="page-intro section-intro frame">
        <Image src={section.artwork} alt="" fill className="section-hero-art" />
        <div className="section-intro-copy">
          <SectionIcon icon={section.icon} size={34} />
          <h1>{section.title}</h1>
          <p>{section.description}</p>
        </div>
      </header>
      <section className="page-results" aria-labelledby="section-posts">
        <SectionHeading id="section-posts">Публикации раздела</SectionHeading>
        {posts.length > 0
          ? <PostGrid posts={posts} sections={getSections()} />
          : <p className="empty-note">В этом разделе пока нет публикаций.</p>}
      </section>
    </div>
  );
}
