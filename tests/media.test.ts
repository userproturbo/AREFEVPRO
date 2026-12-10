import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import sharp from "sharp";
import { mediaUploadBytes } from "../src/content/media";
import { validateArticleDocument } from "../src/content/article-document";
import { blockRegistry } from "../src/content/editor/blocks";
import { imageBlockIds } from "../src/content/editor/document";
import { readMediaUpload } from "../src/server/media/body";
import { processImage } from "../src/server/media/process";

const fixture = { create: { width: 96, height: 48, channels: 4 as const, background: "#ff811f84" } };

test("image processing validates native formats, keeps alpha and applies orientation before stripping metadata", async () => {
  for (const format of ["jpeg", "png", "webp"] as const) {
    const input = format === "jpeg"
      ? await sharp(fixture).jpeg().withMetadata({ orientation: 6 }).withExifMerge({ IFD3: { GPSLatitudeRef: "N" } }).toBuffer()
      : await sharp(fixture).toFormat(format).toBuffer();
    if (format === "jpeg") assert.equal((await sharp(input).metadata()).orientation, 6);
    const image = await processImage(input);
    const metadata = await sharp(image.full).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.orientation, undefined);
    assert.equal(metadata.hasAlpha, format !== "jpeg");
    assert.deepEqual([image.width, image.height], format === "jpeg" ? [48, 96] : [96, 48]);
  }
  const large = await sharp({ create: { ...fixture.create, width: 3000, height: 1500 } }).png().toBuffer();
  const resized = await processImage(large);
  assert.deepEqual([resized.width, resized.height], [2560, 1280]);
  const thumb = await sharp(resized.thumbnail).metadata();
  assert.deepEqual([thumb.width, thumb.height], [400, 200]);
});

test("rejects foreign formats, corrupt raster images, APNG animation and excessive pixel count", async () => {
  const valid = await sharp(fixture).png().toBuffer();
  const animationChunk = Buffer.from("000000086163544c000000020000000000000000", "hex");
  await assert.rejects(processImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), /JPEG/);
  await assert.rejects(processImage(valid.subarray(0, 64)), /декодировать/);
  await assert.rejects(processImage(Buffer.concat([valid.subarray(0, 33), animationChunk, valid.subarray(33)])), /статические/);
  const large = await sharp({ create: { ...fixture.create, width: 6400, height: 6300 } }).jpeg().toBuffer();
  await assert.rejects(processImage(large), /40 Мп/);
});

test("upload reader enforces actual chunked byte count, detects disconnects and stops idle requests", async () => {
  function request(stream: ReadableStream<Uint8Array>, headers?: HeadersInit) {
    return new Request("http://localhost", { method: "POST", body: stream, duplex: "half", headers } as RequestInit);
  }
  let remaining = 3;
  const oversized = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (remaining-- === 0) controller.close();
      else controller.enqueue(new Uint8Array(8 * 1024 * 1024));
    },
  });
  await assert.rejects(readMediaUpload(request(oversized)), { status: 413 });
  await assert.rejects(readMediaUpload(new Request("http://localhost", {
    method: "POST", body: "a", headers: { "content-length": String(mediaUploadBytes + 1) },
  })), { status: 413 });
  const interrupted = new ReadableStream<Uint8Array>({ pull(controller) { controller.error(new Error("disconnect")); } });
  await assert.rejects(readMediaUpload(request(interrupted)), { status: 400 });
  const idle = new ReadableStream<Uint8Array>();
  await assert.rejects(readMediaUpload(request(idle), 25), { status: 408 });
  assert.equal((await readMediaUpload(new Request("http://localhost", { method: "POST", body: "bytes" }))).toString(), "bytes");
});

test("image blocks require v3 and canonical references with only local alt, caption and width", () => {
  const mediaId = randomUUID();
  const image = { type: "imageBlock", attrs: { ...blockRegistry.imageBlock.defaults, mediaId, alt: "optical encoder", caption: "fixture caption" } };
  const doc = { type: "doc", content: [image, { type: "blockquote", content: [image] }] };
  const validated = validateArticleDocument(3, doc);
  assert.ok(validated.ok);
  assert.match(JSON.stringify(validated.body), /optical encoder/);
  assert.deepEqual(imageBlockIds(doc), [mediaId]);
  assert.equal(validateArticleDocument(2, doc).ok, false);
  assert.equal(validateArticleDocument(3, { type: "doc", content: [] }).ok, false);
  for (const attrs of [{ mediaId: "blob:local" }, { src: "https://example.test/a.jpg" }, { width: "100vw" }, { caption: "x".repeat(301) }]) {
    assert.equal(validateArticleDocument(3, { type: "doc", content: [{ ...image, attrs: { ...image.attrs, ...attrs } }] }).ok, false);
  }
});
