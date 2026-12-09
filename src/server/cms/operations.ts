import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/server/db";
import { readPrincipal, hasRole } from "@/server/auth/session";
import { CmsError, id, isId, postFields, postFilters, record, requirePublishable, revision, sectionFields } from "./validation";

async function ownerDatabase(headers: Headers) {
  if (!hasRole(await readPrincipal(headers), "OWNER")) {
    throw new CmsError(403, "Управление контентом доступно только владельцу. При необходимости войдите снова.");
  }
  return getDatabase();
}

const sectionSelect = {
  id: true, title: true, slug: true, description: true, icon: true, artwork: true,
  sortOrder: true, visibility: true, revision: true, slugLocked: true,
} satisfies Prisma.SectionSelect;

const postListSelect = {
  id: true, title: true, slug: true, status: true, visibility: true,
  section: { select: { title: true } },
} satisfies Prisma.PublicationSelect;

const postEditSelect = {
  id: true, title: true, slug: true, status: true, visibility: true, revision: true, slugLocked: true,
  summary: true, sectionId: true, coverSrc: true, coverAlt: true, content: true, contentVersion: true,
  publishedAt: true, section: { select: { title: true, visibility: true } },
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
  return db.section.findUnique({ where: { id: sectionId }, select: sectionSelect });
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
  return db.publication.findUnique({ where: { id: postId }, select: postEditSelect });
}

export async function getPostForPreview(headers: Headers, postId: string) {
  const db = await ownerDatabase(headers);
  if (!isId(postId)) return null;
  return db.publication.findUnique({
    where: { id: postId },
    select: {
      title: true, summary: true, coverSrc: true, coverAlt: true, content: true, contentVersion: true,
      section: { select: { title: true } },
    },
  });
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

export async function createSection(headers: Headers, value: unknown) {
  const db = await ownerDatabase(headers);
  const fields = sectionFields(value);
  return write(() => db.section.create({
    data: { ...fields, visibility: "HIDDEN" }, select: { id: true },
  }));
}

export async function updateSection(headers: Headers, value: unknown) {
  const db = await ownerDatabase(headers);
  const input = record(value);
  const sectionId = id(input.id);
  const expected = revision(input.revision);
  const current = found(await db.section.findUnique({ where: { id: sectionId }, select: sectionSelect }));
  if (current.revision !== expected) conflict();
  const fields = sectionFields(input, current.artwork);
  const slugLocked = sectionSlugLocked(current);
  checkSlug(current.slug, slugLocked, fields.slug);
  const { count } = await write(() => db.section.updateMany({
    where: { id: sectionId, revision: expected },
    data: { ...fields, slugLocked: slugLocked || fields.visibility === "PUBLIC", revision: { increment: 1 } },
  }));
  if (count !== 1) conflict();
  return { id: sectionId };
}

export async function createPost(headers: Headers, value: unknown) {
  const db = await ownerDatabase(headers);
  const fields = postFields(value);
  return write(() => db.publication.create({
    data: { ...fields, status: "DRAFT", visibility: "PRIVATE" }, select: { id: true },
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
  if (!([1, 2].includes(current.contentVersion)) || ![current.contentVersion, 2].includes(Number(input.contentVersion))) {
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
  const { count } = await write(() => db.publication.updateMany({
    where: { id: postId, revision: expected },
    data: { ...fields, revision: { increment: 1 } },
  }));
  if (count !== 1) conflict();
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
    if (current.section.visibility !== "PUBLIC") {
      throw new CmsError(400, "Сначала сделайте тематический раздел публичным.");
    }
    requirePublishable(current.contentVersion, current.content, current.summary, current.coverAlt);
  } else if (current.status !== "PUBLISHED") {
    throw new CmsError(409, "Материал уже является черновиком.");
  }
  const { count } = await db.publication.updateMany({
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
  return { id: postId };
}
