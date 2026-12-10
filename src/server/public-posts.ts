import type { Prisma } from "../generated/prisma/client";

export function publicPosts(sectionSlug?: string): Prisma.PublicationWhereInput {
  return {
    status: "PUBLISHED",
    visibility: "PUBLIC",
    publishedAt: { lte: new Date() },
    section: { visibility: "PUBLIC", ...(sectionSlug && { slug: sectionSlug }) },
  };
}
