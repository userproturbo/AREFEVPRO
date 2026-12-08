import { HomeHero, TopicGrid } from "@/components/home-intro";
import { PublicationFeed } from "@/components/publication-feed";
import { getPosts, getSections } from "@/content/catalog";

export default function HomePage() {
  const sections = getSections();

  return (
    <>
      <HomeHero />
      <TopicGrid sections={sections} />
      <PublicationFeed sections={sections} posts={getPosts()} preview />
    </>
  );
}
