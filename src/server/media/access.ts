import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { hasRole, readPrincipal } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { publicPosts } from "@/server/public-posts";
import { CmsError } from "@/server/cms/validation";
import { mediaStorage } from "./storage";

export function publicMedia(): Prisma.MediaAssetWhereInput {
  return {
    OR: [
      { sections: { some: { visibility: "PUBLIC" } } },
      { uses: { some: { publication: publicPosts() } } },
    ],
  };
}

export async function ownerForMedia(headers: Headers) {
  const principal = await readPrincipal(headers);
  if (principal?.role !== "OWNER") throw new CmsError(403, "Медиатека доступна только владельцу.");
  return principal;
}

export async function mediaForDelivery(id: string, headers: Headers) {
  const owner = hasRole(await readPrincipal(headers), "OWNER");
  return getDatabase().mediaAsset.findFirst({
    where: { id, state: "READY", ...(owner ? {} : publicMedia()) },
    select: { storageKey: true, mimeType: true, size: true, thumbnailSize: true },
  });
}

// The no-op conditional UPDATE takes the same row lock as archiving. The
// caller holds the lock until the material and all its references commit.
export async function lockReadyMedia(tx: Prisma.TransactionClient, ids: string[]) {
  for (const id of [...new Set(ids)].sort()) {
    const { count } = await tx.mediaAsset.updateMany({ where: { id, state: "READY" }, data: { state: "READY" } });
    if (count !== 1) throw new CmsError(400, "Выбранное изображение недоступно в медиатеке.");
  }
}

export async function requireReadyMedia(
  tx: Prisma.TransactionClient,
  ids: string[],
  filesToCheck = ids,
) {
  await lockReadyMedia(tx, ids);
  if (!filesToCheck.length) return;
  const assets = await tx.mediaAsset.findMany({
    where: { id: { in: filesToCheck } }, select: { storageKey: true, size: true, thumbnailSize: true },
  });
  try {
    for (const asset of assets) {
      await (await mediaStorage.open(asset.storageKey, "image", asset.size)).close();
      await (await mediaStorage.open(asset.storageKey, "thumbnail", asset.thumbnailSize)).close();
    }
  } catch {
    throw new CmsError(409, "Файл изображения недоступен. Проверьте медиахранилище.");
  }
}
