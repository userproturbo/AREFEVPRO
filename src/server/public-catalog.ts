import { fromArticleDocument } from "../content/article-document";
import type { Post, PostSummary, Section } from "../content/model";
import type { Prisma, PrismaClient } from "../generated/prisma/client";

const sectionFields = {
  slug: true,
  title: true,
  description: true,
  icon: true,
  artwork: true,
} satisfies Prisma.SectionSelect;

const postSummaryFields = {
  slug: true,
  title: true,
  summary: true,
  publishedAt: true,
  coverSrc: true,
  coverAlt: true,
  section: { select: { slug: true } },
} satisfies Prisma.PublicationSelect;

const postOrder = [{ publishedAt: "desc" }, { slug: "asc" }] satisfies Prisma.PublicationOrderByWithRelationInput[];
type PostRow = Prisma.PublicationGetPayload<{ select: typeof postSummaryFields }>;

function publicPosts(sectionSlug?: string): Prisma.PublicationWhereInput {
  return {
    status: "PUBLISHED",
    visibility: "PUBLIC",
    publishedAt: { lte: new Date() },
    section: { visibility: "PUBLIC", ...(sectionSlug && { slug: sectionSlug }) },
  };
}

function summarize(row: PostRow): PostSummary {
  if (!row.publishedAt) throw new Error("A public publication must have a publication date.");

  return {
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    section: row.section.slug,
    publishedOn: row.publishedAt.toISOString().slice(0, 10) as PostSummary["publishedOn"],
    cover: { src: row.coverSrc, alt: row.coverAlt },
  };
}

function words(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("ru").replaceAll("ё", "е").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function searchableText(row: PostRow & { content: Prisma.JsonValue; contentVersion: number; section: { title: string } }) {
  const body = fromArticleDocument(row.contentVersion, row.content);
  const paragraphs = body.flatMap(({ title, blocks }) => [
    title,
    ...blocks.flatMap((block) => block.type === "paragraph" ? block.text : block.items),
  ]);
  return [row.title, row.summary, row.section.title, ...paragraphs].join(" ");
}

export function createPublicCatalog(database: () => PrismaClient) {
  return {
    async getSections(): Promise<Section[]> {
      return database().section.findMany({
        where: { visibility: "PUBLIC" },
        select: sectionFields,
        orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
      });
    },

    async getSection(slug: string): Promise<Section | null> {
      return database().section.findUnique({
        where: { slug, visibility: "PUBLIC" },
        select: sectionFields,
      });
    },

    async getPosts(sectionSlug?: string): Promise<PostSummary[]> {
      const rows = await database().publication.findMany({
        where: publicPosts(sectionSlug),
        select: postSummaryFields,
        orderBy: postOrder,
      });
      return rows.map(summarize);
    },

    async getPost(slug: string): Promise<Post | null> {
      const row = await database().publication.findUnique({
        where: { slug, AND: publicPosts() },
        select: { ...postSummaryFields, content: true, contentVersion: true, isDemo: true },
      });

      return row && {
        ...summarize(row),
        isDemo: row.isDemo,
        body: fromArticleDocument(row.contentVersion, row.content),
      };
    },

    async searchPosts(query: string): Promise<PostSummary[]> {
      const terms = words(query);
      if (!terms.length) return [];

      const rows = await database().publication.findMany({
        where: publicPosts(),
        select: {
          ...postSummaryFields,
          content: true,
          contentVersion: true,
          section: { select: { slug: true, title: true } },
        },
        orderBy: postOrder,
      });
      return rows.filter((row) => {
        const index = words(searchableText(row)).join(" ");
        return terms.every((term) => index.includes(term));
      }).map(summarize);
    },
  };
}
