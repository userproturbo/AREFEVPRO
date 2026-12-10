import "server-only";

import { randomUUID, createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { getDatabase } from "@/server/db";
import { CmsError, id, record, text } from "@/server/cms/validation";
import { mediaTextLimit, type MediaItem } from "@/content/media";
import { lockReadyMedia, publicMedia } from "./access";
import { readMediaUpload } from "./body";
import { processImage } from "./process";
import { mediaStorage } from "./storage";

const listSize = 24;
const itemSelect = {
  id: true, originalName: true, title: true, alt: true, size: true, width: true, height: true,
  uploadedAt: true, state: true, _count: { select: { sections: true, uses: true } },
} satisfies Prisma.MediaAssetSelect;

function mediaItem({ _count, uploadedAt, ...asset }: Prisma.MediaAssetGetPayload<{ select: typeof itemSelect }>, isPublic: boolean): MediaItem {
  return { ...asset, uploadedAt: uploadedAt.toISOString(), useCount: _count.sections + _count.uses, isPublic };
}

export async function listMedia(params: URLSearchParams) {
  const query = (params.get("q") || "").replaceAll("\0", "").trim().slice(0, 100).toWellFormed().replace(/[\\%_]/g, "\\$&");
  const page = Number(params.get("page") ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 100_000) throw new CmsError(400, "Некорректная страница медиатеки.");
  return getDatabase().$transaction(async tx => {
    const rows = await tx.mediaAsset.findMany({
      where: {
        state: params.get("archive") === "1" ? "ARCHIVED" : "READY",
        ...(query ? { OR: ["originalName", "title"].map(key => ({ [key]: { contains: query, mode: "insensitive" } })) } : {}),
      },
      orderBy: [{ uploadedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * listSize,
      take: listSize + 1,
      select: itemSelect,
    });
    const results = rows.slice(0, listSize);
    const published = new Set((await tx.mediaAsset.findMany({
      where: { id: { in: results.map(row => row.id) }, state: "READY", ...publicMedia() },
      select: { id: true },
    })).map(row => row.id));
    return { items: results.map(row => mediaItem(row, published.has(row.id))), more: rows.length > listSize };
  }, { isolationLevel: "RepeatableRead" });
}

function uploadName(header: string | null) {
  try {
    const name = decodeURIComponent(header ?? "").split(/[\\/]/).at(-1)?.replace(/[\p{Cc}\p{Cf}]/gu, "").trim();
    if (name) return name.slice(0, 255).toWellFormed();
  } catch { /* Invalid file name is replaced by a display name. */ }
  return "Изображение";
}

const uploadState = globalThis as typeof globalThis & { arefevproUploadActive?: boolean };

export async function uploadMedia(request: Request, uploaderId: string) {
  if (request.headers.get("content-type") !== "application/octet-stream") {
    throw new CmsError(415, "Ожидается один файл изображения.");
  }
  if (uploadState.arefevproUploadActive) throw new CmsError(429, "Обрабатывается другая загрузка. Попробуйте чуть позже.");
  uploadState.arefevproUploadActive = true;
  try {
    const input = await readMediaUpload(request);
    const image = await processImage(input);
    if (request.signal.aborted) throw new CmsError(400, "Загрузка прервана.");
    const originalName = uploadName(request.headers.get("x-file-name"));
    const quota = Number(process.env.MEDIA_QUOTA_BYTES ?? 2 * 1024 ** 3);
    if (!Number.isSafeInteger(quota) || quota < 1) throw new Error("Invalid MEDIA_QUOTA_BYTES.");
    const asset = await getDatabase().$transaction(async tx => {
      // Serialize quota checks across instances sharing this database and storage.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(884608637, 1)`;
      const files = await mediaStorage.inventory();
      const used = [...files.values()].reduce((total, size) => total + Math.max(0, size), 0);
      if (used + image.full.length + image.thumbnail.length > quota) throw new CmsError(507, "Квота медиахранилища исчерпана.");
      if (request.signal.aborted) throw new CmsError(400, "Загрузка прервана.");
      const storageKey = randomUUID();
      await mediaStorage.write(storageKey, { image: image.full, thumbnail: image.thumbnail });
      // Keep completed files on database errors: the outcome of COMMIT can be unknown.
      return tx.mediaAsset.create({
        data: {
          storageKey, originalName, title: originalName.replace(/\.[^.]+$/, "") || originalName, alt: "",
          mimeType: "image/webp", size: image.full.length, thumbnailSize: image.thumbnail.length,
          width: image.width, height: image.height, checksum: createHash("sha256").update(image.full).digest("hex"), uploaderId,
        },
        select: itemSelect,
      });
    }, { timeout: 20_000 });
    return mediaItem(asset, false);
  } finally {
    uploadState.arefevproUploadActive = false;
  }
}

export async function editMedia(value: unknown) {
  const input = record(value);
  const mediaId = id(input.id);
  if (input.action === "archive") {
    await getDatabase().$transaction(async tx => {
      await lockReadyMedia(tx, [mediaId]);
      const { count } = await tx.mediaAsset.updateMany({
        where: { id: mediaId, sections: { none: {} }, covers: { none: {} }, uses: { none: {} } },
        data: { state: "ARCHIVED" },
      });
      if (count !== 1) throw new CmsError(409, "Изображение используется в материалах. Сначала уберите все ссылки.");
    });
    return { id: mediaId };
  }
  if (input.action !== "edit") throw new CmsError(400, "Действие недоступно.");
  const { count } = await getDatabase().mediaAsset.updateMany({
    where: { id: mediaId, state: "READY" },
    data: { title: text(input.title, "Название", mediaTextLimit), alt: text(input.alt, "Альтернативный текст", mediaTextLimit, false) },
  });
  if (count !== 1) throw new CmsError(404, "Изображение не найдено.");
  return { id: mediaId };
}
