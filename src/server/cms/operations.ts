import "server-only";

import { artworkSource } from "@/content/media";
import { imageBlockIds } from "@/content/editor/document";
import { lockReadyMedia, requireReadyMedia } from "@/server/media/access";
import { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/server/db";
import { publicPostState } from "@/server/public-posts";
import { readPrincipal, hasRole } from "@/server/auth/session";
import { CmsError, id, isId, postFields, postFilters, record, requirePublishable, revision, sectionFields } from "./validation";

async function ownerDatabase(headers: Headers) {
  if (!hasRole(await readPrincipal(headers), "OWNER")) {
    throw new CmsError(403, "Управление контентом доступно только владельцу. При необходимости войдите снова.");
  }
  return getDatabase();
}

const sectionSelect = {
  id: true, title: true, slug: true, description: true, icon: true, artwork: true, artworkAlt: true, mediaId: true,
  sortOrder: true, visibility: true, revision: true, slugLocked: true,
} satisfies Prisma.SectionSelect;

const postListSelect = {
  id: true, title: true, slug: true, status: true, visibility: true,
  section: { select: { title: true } },
} satisfies Prisma.PublicationSelect;

const postEditSelect = {
  id: true, title: true, slug: true, status: true, visibility: true, revision: true, slugLocked: true,
  summary: true, sectionId: true, coverSrc: true, coverAlt: true, mediaId: true, content: true, contentVersion: true,
  publishedAt: true,
} satisfies Prisma.PublicationSelect;

const referenceSelect = { id: true, title: true, visibility: true } satisfies Prisma.SectionSelect;
const sectionOrder = [{ sortOrder: "asc" }, { slug: "asc" }] satisfies Prisma.SectionOrderByWithRelationInput[];

export async function getOverview(headers: Headers) {
  const db = await ownerDatabase(headers);
  return db.$transaction([
    db.section.count(),
    db.publication.count({ where: { status: "PUBLISHED" } }),
    db.publication.count({ where: { status: "DRAFT" } }),
  ], { isolationLevel: "RepeatableRead" });
}

export async function listSections(headers: Headers) {
  const db = await ownerDatabase(headers);
  return db.section.findMany({ orderBy: sectionOrder, select: sectionSelect });
}

export async function getSectionForEdit(headers: Headers, sectionId: string) {
  const db = await ownerDatabase(headers);
  if (!isId(sectionId)) return null;
  const row = await db.section.findUnique({ where: { id: sectionId }, select: sectionSelect });
  if (!row) return null;
  const { mediaId, ...section } = row;
  return { ...section, artwork: artworkSource(section.artwork, mediaId) };
}

export async function listPosts(headers: Headers, filters: ReturnType<typeof postFilters>) {
  const db = await ownerDatabase(headers);
  return db.publication.findMany({
    where: {
      ...(filters.q ? { title: { contains: filters.q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } } : {}),
      sectionId: filters.section || undefined,
      status: filters.status || undefined,
      visibility: filters.visibility || undefined,
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: postListSelect,
  });
}

export async function listPostSections(headers: Headers) {
  const db = await ownerDatabase(headers);
  return db.section.findMany({ orderBy: sectionOrder, select: referenceSelect });
}

export async function getPostForEdit(headers: Headers, postId: string) {
  const db = await ownerDatabase(headers);
  if (!isId(postId)) return null;
  const row = await db.publication.findUnique({ where: { id: postId }, select: postEditSelect });
  if (!row) return null;
  const { mediaId, ...post } = row;
  return { ...post, coverSrc: artworkSource(post.coverSrc, mediaId) };
}

export async function getPostForPreview(headers: Headers, postId: string) {
  const db = await ownerDatabase(headers);
  if (!isId(postId)) return null;
  const row = await db.publication.findUnique({
    where: { id: postId },
    select: {
      title: true, summary: true, coverSrc: true, coverAlt: true, mediaId: true, content: true, contentVersion: true,
      section: { select: { title: true } },
    },
  });
  if (!row) return null;
  const { mediaId, ...post } = row;
  return { ...post, coverSrc: artworkSource(post.coverSrc, mediaId) };
}

function conflict(): never {
  throw new CmsError(409, "Запись изменилась в другой вкладке или сеансе. Скопируйте свои правки и откройте актуальную версию.");
}

function found<T>(value: T | null): T {
  if (!value) throw new CmsError(404, "Запись не найдена.");
  return value;
}

function checkSlug(original: string, locked: boolean, proposed: string) {
  if (locked && original !== proposed) {
    throw new CmsError(409, "Slug уже закреплён за этим адресом.");
  }
}

async function write<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") throw new CmsError(409, "Такой slug уже используется.");
      if (error.code === "P2003") throw new CmsError(400, "Выбранный раздел больше недоступен.");
    }
    throw error;
  }
}

type PostMedia = { mediaId: string | null; contentVersion: number; content: unknown };

function inlineMediaIds(fields: PostMedia) {
  return fields.contentVersion === 3 ? imageBlockIds(fields.content) : [];
}

function postMediaIds(fields: PostMedia) {
  const uses = inlineMediaIds(fields);
  if (fields.mediaId) uses.push(fields.mediaId);
  return [...new Set(uses)];
}

// Serialize section visibility and publication writes in the affected sections.
// Take all section locks before acquiring any media-row locks.
async function lockSections(tx: Prisma.TransactionClient, sectionIds: string[]) {
  for (const sectionId of [...new Set(sectionIds.map(id => id.toLowerCase()))].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`arefevpro:section:${sectionId}`}, 0))`;
  }
}

async function requireSectionOpeningMedia(tx: Prisma.TransactionClient, sectionId: string, coverId: string | null) {
  const publication = { sectionId, ...publicPostState() };
  const assets = await tx.mediaAsset.findMany({
    where: { OR: [{ covers: { some: publication } }, { uses: { some: { publication } } }] },
    select: { id: true },
  });
  const ids = assets.map(asset => asset.id);
  if (coverId) ids.push(coverId);
  try {
    await requireReadyMedia(tx, ids);
  } catch (error) {
    if (!(error instanceof CmsError)) throw error;
    throw new CmsError(409, "Раздел остался скрыт. Проверьте обложку раздела и изображения опубликованных материалов в медиахранилище.");
  }
}

export async function createSection(headers: Headers, value: unknown) {
  const db = await ownerDatabase(headers);
  const fields = sectionFields(value);
  const { mediaId } = fields;
  return write(() => db.$transaction(async tx => {
    await requireReadyMedia(tx, mediaId ? [mediaId] : []);
    return tx.section.create({ data: { ...fields, visibility: "HIDDEN" }, select: { id: true } });
  }));
}

export async function updateSection(headers: Headers, value: unknown) {
  const db = await ownerDatabase(headers);
  const input = record(value);
  const sectionId = id(input.id);
  const expected = revision(input.revision);
  const current = found(await db.section.findUnique({ where: { id: sectionId }, select: sectionSelect }));
  if (current.revision !== expected) conflict();
  const fields = sectionFields(input, current.artwork, current.artworkAlt);
  const slugLocked = sectionSlugLocked(current);
  checkSlug(current.slug, slugLocked, fields.slug);
  const { mediaId } = fields;
  await write(() => db.$transaction(async tx => {
    await lockSections(tx, [sectionId]);
    if (current.visibility === "HIDDEN" && fields.visibility === "PUBLIC") {
      await requireSectionOpeningMedia(tx, sectionId, mediaId);
    } else if (mediaId && mediaId === current.mediaId && current.visibility === "PUBLIC" && fields.visibility === "HIDDEN") {
      // Removing public access must work even when the existing file cannot be read.
      await lockReadyMedia(tx, [mediaId]);
    } else {
      await requireReadyMedia(tx, mediaId ? [mediaId] : []);
    }
    const { count } = await tx.section.updateMany({
      where: { id: sectionId, revision: expected },
      data: { ...fields, slugLocked: slugLocked || fields.visibility === "PUBLIC", revision: { increment: 1 } },
    });
    if (count !== 1) conflict();
  }));
  return { id: sectionId };
}

export async function createPost(headers: Headers, value: unknown) {
  const db = await ownerDatabase(headers);
  const fields = postFields(value);
  const uses = postMediaIds(fields);
  return write(() => db.$transaction(async tx => {
    await requireReadyMedia(tx, uses);
    const post = await tx.publication.create({
      data: { ...fields, status: "DRAFT", visibility: "PRIVATE" }, select: { id: true },
    });
    if (uses.length) await tx.publicationMedia.createMany({
      data: uses.map(id => ({ publicationId: post.id, mediaId: id })),
    });
    return post;
  }));
}

export async function updatePost(headers: Headers, value: unknown) {
  const db = await ownerDatabase(headers);
  const input = record(value);
  const postId = id(input.id);
  const expected = revision(input.revision);
  const current = found(await db.publication.findUnique({ where: { id: postId }, select: postEditSelect }));
  if (current.revision !== expected) conflict();
  // A newer document format must not be overwritten by this editor.
  if (![1, 2, 3].includes(current.contentVersion) || ![current.contentVersion, 2, 3].includes(input.contentVersion as number)) {
    throw new CmsError(409, "Версия документа недоступна для редактирования.");
  }
  if (input.autosave === true && (current.status !== "DRAFT" || current.visibility !== "PRIVATE" || input.visibility !== "PRIVATE")) {
    throw new CmsError(409, "Автосохранение доступно только для приватного черновика.");
  }
  const fields = postFields(input, current.coverSrc);
  checkSlug(current.slug, postSlugLocked(current), fields.slug);

  if (fields.visibility === "PUBLIC" && (current.status !== "PUBLISHED" || current.visibility !== "PUBLIC")) {
    throw new CmsError(400, "Публичная видимость включается отдельным действием «Опубликовать».");
  }
  if (current.status === "PUBLISHED" && fields.visibility === "PUBLIC") {
    requirePublishable(fields.contentVersion, fields.content, fields.summary, fields.coverAlt);
    if (input.confirmPublicEdit !== true) throw new CmsError(400, "Подтвердите обновление публичной версии.");
  }
  const uses = postMediaIds(fields);
  let filesToCheck = uses;
  if (current.visibility === "PUBLIC" && fields.visibility === "PRIVATE") {
    const oldInline = new Set(inlineMediaIds(current));
    filesToCheck = inlineMediaIds(fields).filter(id => !oldInline.has(id));
    if (fields.mediaId && fields.mediaId !== current.mediaId) filesToCheck.push(fields.mediaId);
    filesToCheck = [...new Set(filesToCheck)];
  }
  await write(() => db.$transaction(async tx => {
    await lockSections(tx, [current.sectionId, fields.sectionId]);
    await requireReadyMedia(tx, uses, filesToCheck);
    const { count } = await tx.publication.updateMany({
      where: { id: postId, revision: expected },
      data: { ...fields, revision: { increment: 1 } },
    });
    if (count !== 1) conflict();
    if (current.contentVersion === 3 || current.mediaId) {
      await tx.publicationMedia.deleteMany({ where: { publicationId: postId } });
    }
    if (uses.length) await tx.publicationMedia.createMany({ data: uses.map(id => ({ publicationId: postId, mediaId: id })) });
  }));
  return { id: postId, revision: expected + 1 };
}

export function sectionSlugLocked(section: { slugLocked: boolean; visibility: string }) {
  return section.slugLocked || section.visibility === "PUBLIC";
}

export function postSlugLocked(post: { slugLocked: boolean; status: string; publishedAt: Date | null }) {
  return post.slugLocked || post.status === "PUBLISHED" || post.publishedAt !== null;
}

export async function changePostPublication(headers: Headers, value: unknown, publish: boolean) {
  const db = await ownerDatabase(headers);
  const input = record(value);
  const postId = id(input.id);
  const expected = revision(input.revision);
  if (input.confirmed !== true) throw new CmsError(400, "Подтвердите действие с публикацией.");
  const current = found(await db.publication.findUnique({ where: { id: postId }, select: postEditSelect }));
  if (current.revision !== expected) conflict();
  if (publish) {
    if (current.status === "PUBLISHED" && current.visibility === "PUBLIC") {
      throw new CmsError(409, "Материал уже опубликован с публичной видимостью.");
    }
    requirePublishable(current.contentVersion, current.content, current.summary, current.coverAlt);
  } else if (current.status !== "PUBLISHED") {
    throw new CmsError(409, "Материал уже является черновиком.");
  }
  await db.$transaction(async tx => {
    await lockSections(tx, [current.sectionId]);
    if (publish) {
      const section = await tx.section.findUnique({ where: { id: current.sectionId }, select: { visibility: true } });
      if (section?.visibility !== "PUBLIC") {
        throw new CmsError(400, "Сначала сделайте тематический раздел публичным.");
      }
      await requireReadyMedia(tx, postMediaIds(current));
    }
    const { count } = await tx.publication.updateMany({
      where: { id: postId, revision: expected },
      data: {
        status: publish ? "PUBLISHED" : "DRAFT",
        visibility: publish ? "PUBLIC" : "PRIVATE",
        publishedAt: publish ? new Date() : current.publishedAt,
        slugLocked: true,
        revision: { increment: 1 },
      },
    });
    if (count !== 1) conflict();
  });
  return { id: postId };
}
