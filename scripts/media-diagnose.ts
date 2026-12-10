import "dotenv/config";
import { createHash } from "node:crypto";
import { mediaVariants } from "../src/content/media";
import { createDatabase } from "../src/server/db";
import { mediaStorage, mediaFileName } from "../src/server/media/storage";

const db = createDatabase();
try {
  const files = await mediaStorage.inventory();
  const assets = await db.mediaAsset.findMany({
    select: { id: true, storageKey: true, size: true, thumbnailSize: true, checksum: true },
  });
  const expected = new Set<string>();
  let issues = 0;
  for (const asset of assets) {
    for (const variant of mediaVariants) {
      const file = mediaFileName(asset.storageKey, variant);
      const size = variant === "image" ? asset.size : asset.thumbnailSize;
      expected.add(file);
      try {
        if (files.get(file) !== size) throw new Error("Missing file or unexpected size.");
        if (variant === "image") {
          const handle = await mediaStorage.open(asset.storageKey, variant, size);
          const hash = createHash("sha256");
          for await (const chunk of handle.stream()) hash.update(chunk);
          if (hash.digest("hex") !== asset.checksum) throw new Error("Checksum mismatch.");
        }
      } catch {
        issues++;
        console.log(`Недоступный или повреждённый вариант: ${asset.id}/${variant}`);
      }
    }
  }
  for (const file of files.keys()) {
    if (expected.has(file)) continue;
    issues++;
    // Only print server-generated keys, never arbitrary file names.
    const key = /^[\da-f-]{36}\.(image|thumbnail)\.webp(?:\.pending)?$/.test(file) ? file : "(нестандартное имя)";
    console.log(`Файл без связанной записи: ${key}`);
  }
  console.log(`Проверено записей: ${assets.length}, несоответствий: ${issues}.`);
  if (issues) process.exitCode = 1;
} finally {
  await db.$disconnect();
}
