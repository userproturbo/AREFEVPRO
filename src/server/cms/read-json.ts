import { CmsError, record } from "./validation";

export async function readJson(request: Request, maxBytes: number) {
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
      if (size > maxBytes) {
        await reader.cancel();
        throw new CmsError(413, `Форма превышает допустимый размер ${Math.round(maxBytes / 1000)} КБ.`);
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
