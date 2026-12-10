import { mediaUploadBytes } from "@/content/media";

export class MediaBodyError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function readMediaUpload(request: Request, timeoutMs = 30_000) {
  const expected = request.headers.get("content-length");
  function tooLarge(): never {
    throw new MediaBodyError(413, "Максимальный размер файла — 20 МиБ.");
  }
  if (expected !== null && Number(expected) > mediaUploadBytes) tooLarge();
  if (!request.body) throw new MediaBodyError(400, "Выберите файл для загрузки.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  let complete = false;
  function cancel() {
    void reader.cancel().catch(() => undefined);
  }
  const timer = setTimeout(() => {
    timedOut = true;
    cancel();
  }, timeoutMs);
  request.signal.addEventListener("abort", cancel, { once: true });
  try {
    while (!request.signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done) {
        complete = true;
        break;
      }
      size += chunk.value.byteLength;
      if (size > mediaUploadBytes) tooLarge();
      if (chunk.value.byteLength) chunks.push(chunk.value);
    }
    if (timedOut) throw new MediaBodyError(408, "Истекло время загрузки.");
    if (!complete || request.signal.aborted || (expected !== null && Number(expected) !== size)) {
      throw new MediaBodyError(400, "Загрузка прервана.");
    }
    if (!size) throw new MediaBodyError(400, "Файл пуст.");
    return Buffer.concat(chunks, size);
  } catch (error) {
    if (error instanceof MediaBodyError) throw error;
    throw new MediaBodyError(400, "Загрузка прервана.");
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", cancel);
    if (!complete) cancel();
    reader.releaseLock();
  }
}
