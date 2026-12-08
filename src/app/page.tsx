import { HomeHero, TopicGrid } from "@/components/home-intro";
import { PublicationFeed } from "@/components/publication-feed";
import { getPosts, getSections } from "@/content/catalog";

export default async function HomePage() {
  const [sections, posts] = await Promise.all([getSections(), getPosts()]);

  return (
    <>
      <HomeHero />
      <TopicGrid sections={sections} />
      <PublicationFeed sections={sections} posts={posts} preview />
    </>
  );
}
