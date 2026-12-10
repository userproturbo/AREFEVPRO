import type { Prisma } from "../generated/prisma/client";

export function publicPostState(): Prisma.PublicationWhereInput {
  return {
    status: "PUBLISHED",
    visibility: "PUBLIC",
    publishedAt: { lte: new Date() },
  };
}

export function publicPosts(sectionSlug?: string): Prisma.PublicationWhereInput {
  return {
    ...publicPostState(),
    section: { visibility: "PUBLIC", ...(sectionSlug && { slug: sectionSlug }) },
  };
}
