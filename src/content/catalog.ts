import { posts } from "./posts";
import { sections as sectionEntries } from "./sections";
import type { Post, Section } from "./model";

const sections: readonly Section[] = sectionEntries;
const sectionsBySlug = new Map(sections.map((section) => [section.slug, section]));
const sortedPosts = [...posts].sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));

export function getSections() {
  return sections;
}

export function getSection(slug: string) {
  return sectionsBySlug.get(slug);
}

export function getPosts(section?: string) {
  return section ? sortedPosts.filter((post) => post.section === section) : sortedPosts;
}

export function getPost(slug: string) {
  return sortedPosts.find((post) => post.slug === slug);
}

function words(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("ru").replaceAll("ё", "е").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function searchableText(post: Post) {
  const body = post.body.flatMap(({ title, blocks }) => [
    title,
    ...blocks.flatMap((block) => block.type === "paragraph" ? block.text : block.items),
  ]);
  return [post.title, post.summary, getSection(post.section)?.title, ...body].join(" ");
}

export function searchPosts(query: string) {
  const terms = words(query);
  if (!terms.length) return [];

  return sortedPosts.filter((post) => {
    const index = words(searchableText(post)).join(" ");
    return terms.every((term) => index.includes(term));
  });
}
