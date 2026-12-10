import { isMediaId, mediaVariants, type MediaVariant } from "@/content/media";
import { mediaForDelivery } from "@/server/media/access";
import { mediaStorage } from "@/server/media/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function deliver(request: Request, { params }: { params: Promise<{ id: string; variant: string }> }) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  const missing = () => new Response(null, { status: 404, headers });
  const { id, variant } = await params;
  if (!isMediaId(id) || !mediaVariants.includes(variant as MediaVariant)) return missing();
  try {
    const asset = await mediaForDelivery(id, request.headers);
    if (!asset || asset.mimeType !== "image/webp") return missing();
    const length = variant === "thumbnail" ? asset.thumbnailSize : asset.size;
    const file = await mediaStorage.open(asset.storageKey, variant as MediaVariant, length);
    const responseHeaders = { ...headers, "Content-Type": asset.mimeType, "Content-Length": String(length) };
    if (request.method === "HEAD") {
      await file.close();
      return new Response(null, { headers: responseHeaders });
    }
    return new Response(file.stream() as unknown as ReadableStream<Uint8Array>, { headers: responseHeaders });
  } catch {
    return missing();
  }
}

export const GET = deliver;
export const HEAD = deliver;
