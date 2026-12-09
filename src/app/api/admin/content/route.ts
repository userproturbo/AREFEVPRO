import { cmsLimits } from "@/content/cms-options";
import { readAuthSettings } from "@/server/auth/config";
import { changePostPublication, createPost, createSection, updatePost, updateSection } from "@/server/cms/operations";
import { CmsError, record } from "@/server/cms/validation";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
const actions = {
  "create-section": createSection,
  "update-section": updateSection,
  "create-post": createPost,
  "update-post": updatePost,
  publish: (headers: Headers, value: unknown) => changePostPublication(headers, value, true),
  unpublish: (headers: Headers, value: unknown) => changePostPublication(headers, value, false),
};

async function readJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" || !request.body) {
    throw new CmsError(415, "Ожидается запрос в формате JSON.");
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > cmsLimits.requestBytes) {
        await reader.cancel();
        throw new CmsError(413, "Форма превышает допустимый размер 256 КБ.");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return record(JSON.parse(text + decoder.decode()));
  } catch (error) {
    if (error instanceof CmsError) throw error;
    throw new CmsError(400, "Некорректные данные формы.");
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== readAuthSettings().origin) {
      throw new CmsError(403, "Источник запроса не совпадает с адресом сайта. Откройте панель по настроенному адресу.");
    }
    const input = await readJson(request);
    if (typeof input.action !== "string" || !Object.hasOwn(actions, input.action)) {
      throw new CmsError(400, "Действие недоступно.");
    }
    const operation = actions[input.action as keyof typeof actions];
    const result = await operation(request.headers, input);
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof CmsError) return Response.json({ error: error.message }, { status: error.status, headers });
    console.error("[cms] Content operation failed.");
    return Response.json({ error: "Не удалось выполнить операцию. Попробуйте позже." }, { status: 503, headers });
  }
}
