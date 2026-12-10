import { readAuthSettings } from "@/server/auth/config";
import { CmsError } from "@/server/cms/validation";
import { readJson } from "@/server/cms/read-json";
import { ownerForMedia } from "@/server/media/access";
import { MediaBodyError } from "@/server/media/body";
import { ImageInputError } from "@/server/media/process";
import { editMedia, listMedia, uploadMedia } from "@/server/media/library";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };

async function handle(request: Request) {
  try {
    if (request.method !== "GET" && request.headers.get("origin") !== readAuthSettings().origin) {
      throw new CmsError(403, "Источник запроса не совпадает с адресом сайта.");
    }
    const owner = await ownerForMedia(request.headers);
    if (request.method === "GET") return Response.json(await listMedia(new URL(request.url).searchParams), { headers });
    if (request.method === "POST") return Response.json(await uploadMedia(request, owner.id), { status: 201, headers });
    return Response.json(await editMedia(await readJson(request, 4096)), { headers });
  } catch (error) {
    if (error instanceof CmsError || error instanceof MediaBodyError) {
      return Response.json({ error: error.message }, { status: error.status, headers });
    }
    if (error instanceof ImageInputError) return Response.json({ error: error.message }, { status: 422, headers });
    if ((error as NodeJS.ErrnoException)?.code === "ENOSPC") {
      return Response.json({ error: "На диске недостаточно места." }, { status: 507, headers });
    }
    console.error("[media] Media operation failed.");
    return Response.json({ error: "Медиахранилище временно недоступно." }, { status: 503, headers });
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
