import { constants } from "node:fs";
import { mkdir, open, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { relative, resolve, sep } from "node:path";
import { isMediaId, mediaVariants, type MediaVariant } from "@/content/media";

export interface MediaStorage {
  write(key: string, variants: Record<MediaVariant, Buffer>): Promise<void>;
  open(key: string, variant: MediaVariant, expectedSize: number): Promise<{
    stream: () => ReadableStream<Uint8Array>;
    close: () => Promise<void>;
  }>;
  inventory(): Promise<Map<string, number>>;
}

function contains(parent: string, child: string) {
  const path = relative(parent, child);
  return path !== ".." && !path.startsWith(`..${sep}`);
}

async function storageRoot(create = false) {
  const project = await realpath(process.cwd());
  const configured = resolve(project, process.env.MEDIA_STORAGE_DIR || "media-data");
  function validate(path: string) {
    if (contains(path, project) || ["public", ".next", "src", ".git"].some(name => contains(resolve(project, name), path))) {
      throw new Error("MEDIA_STORAGE_DIR must designate a dedicated private directory.");
    }
  }
  validate(configured);
  if (create) await mkdir(configured, { recursive: true, mode: 0o700 });
  // This is a private runtime volume and must stay outside the deployment trace.
  const root = await realpath(/* turbopackIgnore: true */ configured);
  validate(root);
  if ((await stat(root)).mode & 0o077) throw new Error("MEDIA_STORAGE_DIR permissions must be 0700.");
  return root;
}

function filename(key: string, variant: MediaVariant) {
  if (!isMediaId(key) || !mediaVariants.includes(variant)) throw new Error("Invalid storage key.");
  return `${key}.${variant}.webp`;
}

export const mediaStorage: MediaStorage = {
  async write(key, variants) {
    const root = await storageRoot(true);
    const written: string[] = [];
    try {
      for (const variant of mediaVariants) {
        const path = resolve(root, filename(key, variant));
        const pending = `${path}.pending`;
        const handle = await open(pending, "wx", 0o600);
        written.push(pending);
        try {
          await writeFile(handle, variants[variant]);
          await handle.sync();
        } finally {
          await handle.close();
        }
        await rename(pending, path);
        written.push(path);
      }
    } catch (error) {
      await Promise.allSettled(written.map(path => rm(path, { force: true })));
      throw error;
    }
  },
  async open(key, variant, expectedSize) {
    const name = filename(key, variant);
    const root = await storageRoot();
    const handle = await open(resolve(root, name), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const file = await handle.stat();
      if (!file.isFile() || file.size !== expectedSize) throw new Error("Missing or damaged media file.");
      return {
        stream: () => Readable.toWeb(handle.createReadStream({ autoClose: true }), {
          strategy: { highWaterMark: 64 * 1024, size: chunk => chunk.byteLength },
        }),
        close: () => handle.close(),
      };
    } catch (error) {
      await handle.close();
      throw error;
    }
  },
  async inventory() {
    const root = await storageRoot().catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    const files = new Map<string, number>();
    if (!root) return files;
    for (const entry of await readdir(root, { withFileTypes: true })) {
      files.set(entry.name, entry.isFile() ? (await stat(resolve(root, entry.name))).size : -1);
    }
    return files;
  },
};

export function mediaFileName(key: string, variant: MediaVariant) {
  return filename(key, variant);
}
