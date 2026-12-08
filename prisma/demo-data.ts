import { articleContentVersion, toArticleDocument } from "../src/content/article-document";
import { posts } from "../src/content/posts";
import { sections } from "../src/content/sections";
import type { PrismaClient } from "../src/generated/prisma/client";

export async function seedDemoData(database: PrismaClient) {
  await database.$transaction(async (transaction) => {
    const sectionIds = new Map(sections.map(({ slug, id }) => [slug, id]));

    await transaction.section.createMany({
      data: sections.map((section, sortOrder) => ({ ...section, sortOrder, visibility: "PUBLIC" })),
      skipDuplicates: true,
    });

    if (await transaction.section.count({ where: { id: { in: [...sectionIds.values()] } } }) !== sections.length) {
      throw new Error("A demo section slug is already assigned to another section.");
    }

    await transaction.publication.createMany({
      data: posts.map((post) => ({
        id: post.id,
        slug: post.slug,
        title: post.title,
        summary: post.summary,
        sectionId: sectionIds.get(post.section)!,
        coverSrc: post.cover.src,
        coverAlt: post.cover.alt,
        content: toArticleDocument(post.body),
        contentVersion: articleContentVersion,
        publishedAt: new Date(post.publishedOn),
        status: "PUBLISHED",
        visibility: "PUBLIC",
        isDemo: true,
      })),
      skipDuplicates: true,
    });

    if (await transaction.publication.count({ where: { id: { in: posts.map(({ id }) => id) } } }) !== posts.length) {
      throw new Error("A demo publication slug is already assigned to another publication.");
    }
  });
}
