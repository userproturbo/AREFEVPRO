export const mediaVariants = ["image", "thumbnail"] as const;
export type MediaVariant = (typeof mediaVariants)[number];
export const mediaTextLimit = 300;
export const mediaUploadBytes = 20 * 1024 * 1024;

export function isMediaId(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export function mediaUrl(id: string, variant: MediaVariant = "image") {
  return `/media/${id}/${variant}`;
}

export function coverMediaId(source: string) {
  const match = /^\/media\/([\da-f-]+)\/image$/.exec(source);
  return match && isMediaId(match[1]) ? match[1].toLowerCase() : null;
}

export function artworkSource(fallback: string, mediaId: string | null) {
  return mediaId ? mediaUrl(mediaId) : fallback;
}

export type MediaItem = {
  id: string;
  originalName: string;
  title: string;
  alt: string;
  size: number;
  width: number;
  height: number;
  uploadedAt: string;
  state: "READY" | "ARCHIVED";
  useCount: number;
  isPublic: boolean;
};
