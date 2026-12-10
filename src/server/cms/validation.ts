import "server-only";

import { articleContentVersion, validateArticleDocument } from "@/content/article-document";
import { artworkOptions, cmsLimits, postStatus, postVisibility, sectionIcons, sectionVisibility } from "@/content/cms-options";
import { coverMediaId, mediaTextLimit } from "@/content/media";
import { imageBlockIds } from "@/content/editor/document";
import type { Prisma } from "@/generated/prisma/client";

export class CmsError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new CmsError(400, "Некорректные данные формы.");
  }
  return value as Record<string, unknown>;
}

export function text(value: unknown, label: string, limit: number, required = true) {
  if (typeof value !== "string" || value.length > limit || !value.isWellFormed() || value.includes("\0") || (required && !value.trim())) {
    throw new CmsError(400, `Проверьте поле «${label}» (до ${limit} символов).`);
  }
  return value.trim();
}

function slug(value: unknown) {
  const result = text(value, "Slug", cmsLimits.slug);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(result)) {
    throw new CmsError(400, "Укажите slug строчными латинскими буквами, цифрами и дефисами между словами.");
  }
  return result;
}

export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export function id(value: unknown) {
  if (!isId(value)) throw new CmsError(400, "Некорректный идентификатор записи.");
  return value;
}

function integer(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new CmsError(400, `Проверьте поле «${label}».`);
  }
  return value;
}

export function revision(value: unknown) {
  return integer(value, "Версия записи", 0, 2_147_483_646);
}

function hasOption<Options extends Record<string, string>>(value: unknown, options: Options): value is keyof Options {
  return typeof value === "string" && Object.hasOwn(options, value);
}

function option<Options extends Record<string, string>>(value: unknown, options: Options, label: string) {
  if (!hasOption(value, options)) throw new CmsError(400, `Выберите значение поля «${label}» из списка.`);
  return value;
}

function artwork(value: unknown, fallback: string, previous?: string) {
  const mediaId = typeof value === "string" ? coverMediaId(value) : null;
  if (mediaId) return { mediaId, source: previous ?? fallback };
  const source = typeof value === "string" && value === previous ? value : option(value, artworkOptions, "Изображение");
  return { mediaId: null, source };
}

export function sectionFields(value: unknown, previousArtwork?: string, previousAlt = "") {
  const fields = record(value);
  const image = artwork(fields.artwork, "/art/travel.svg", previousArtwork);
  return {
    title: text(fields.title, "Название", cmsLimits.title),
    slug: slug(fields.slug),
    description: text(fields.description, "Описание", cmsLimits.description),
    icon: option(fields.icon, sectionIcons, "Иконка"),
    artwork: image.source,
    mediaId: image.mediaId,
    artworkAlt: text(fields.artworkAlt ?? previousAlt, "Альтернативный текст", mediaTextLimit, false),
    sortOrder: integer(fields.sortOrder, "Порядок", -2_147_483_648, 2_147_483_647),
    visibility: option(fields.visibility, sectionVisibility, "Видимость"),
  };
}

export function postFields(value: unknown, previousCover?: string) {
  const fields = record(value);
  const document = validateArticleDocument(fields.contentVersion ?? articleContentVersion, fields.content);
  if (!document.ok) throw new CmsError(400, "Проверьте структуру документа, ссылки и параметры блоков.");
  if (fields.contentVersion === 3 && imageBlockIds(fields.content).length > 64) {
    throw new CmsError(400, "В статье можно использовать до 64 разных изображений.");
  }
  const image = artwork(fields.coverSrc, "/art/travel-cover.webp", previousCover);
  const json = JSON.stringify(fields.content);
  // PostgreSQL JSONB cannot represent NUL or unpaired UTF-16 surrogates.
  if (/(?<!\\)(?:\\\\)*\\u(?:0000|d[89a-f][0-9a-f]{2})/i.test(json)) {
    throw new CmsError(400, "Удалите недопустимые символы из текста статьи.");
  }
  if (Buffer.byteLength(json) > cmsLimits.documentBytes) {
    throw new CmsError(400, "Размер документа превышает 240 КБ.");
  }
  return {
    title: text(fields.title, "Заголовок", cmsLimits.title),
    slug: slug(fields.slug),
    summary: text(fields.summary, "Краткое описание", cmsLimits.description, false),
    sectionId: id(fields.sectionId),
    coverSrc: image.source,
    mediaId: image.mediaId,
    coverAlt: text(fields.coverAlt, "Альтернативный текст", cmsLimits.coverAlt, false),
    content: fields.content as Prisma.InputJsonObject,
    contentVersion: (fields.contentVersion ?? articleContentVersion) as number,
    visibility: option(fields.visibility, postVisibility, "Видимость"),
  };
}

export function postFilters(query: Record<string, unknown>) {
  return {
    q: typeof query.q === "string" ? query.q.replaceAll("\0", "").trim().slice(0, cmsLimits.search).toWellFormed() : "",
    section: isId(query.section) ? query.section : "",
    status: hasOption(query.status, postStatus) ? query.status : "",
    visibility: hasOption(query.visibility, postVisibility) ? query.visibility : "",
  } as const;
}

export function requirePublishable(contentVersion: number, content: unknown, summary: string, coverAlt: string) {
  const result = validateArticleDocument(contentVersion, content);
  const hasBody = result.ok && result.body.some(({ blocks }) => blocks.some((block) =>
    block.type === "paragraph" ? block.text.trim() : block.items.some((item) => item.trim()),
  ));
  const hasImage = result.ok && contentVersion === 3 && imageBlockIds(content).length > 0;
  if (!(hasBody || hasImage) || !summary.trim() || !coverAlt.trim()) {
    throw new CmsError(400, "Для публикации заполните краткое описание, альтернативный текст обложки и основной текст.");
  }
}
