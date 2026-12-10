import sharp from "sharp";

export const mediaPixelLimit = 40_000_000;

export class ImageInputError extends Error {}

function detectedFormat(input: Buffer) {
  if (input.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpeg";
  if (input.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "png";
  if (input.toString("ascii", 0, 4) === "RIFF" && input.toString("ascii", 8, 12) === "WEBP") return "webp";
  throw new ImageInputError("Выберите изображение JPEG, PNG или WebP.");
}

function animatedPng(input: Buffer) {
  for (let offset = 8; offset + 12 <= input.length;) {
    if (["acTL", "fcTL", "fdAT"].includes(input.toString("ascii", offset + 4, offset + 8))) return true;
    offset += input.readUInt32BE(offset) + 12;
  }
  return false;
}

export async function processImage(input: Buffer) {
  const format = detectedFormat(input);
  try {
    const image = sharp(input, { failOn: "warning", limitInputPixels: mediaPixelLimit, limitInputChannels: 4 });
    // Check decoder format and animation before requesting any decoded pixels.
    const metadata = await image.metadata();
    if (metadata.format !== format || !metadata.width || !metadata.height ||
      metadata.width * metadata.height > mediaPixelLimit) {
      throw new ImageInputError("Допустимое разрешение изображения — до 40 Мп.");
    }
    if ((metadata.pages ?? 1) > 1 || (format === "png" && animatedPng(input)) ||
      (format === "webp" && input.toString("ascii", 12, 16) === "VP8X" && (input[20] & 2))) {
      throw new ImageInputError("Медиатека принимает только статические изображения.");
    }
    const { data: full, info } = await image.autoOrient()
      .resize(2560, 2560, { fit: "inside", withoutEnlargement: true })
      .webp(format === "jpeg" ? { quality: 90, smartSubsample: true, effort: 3 } : { lossless: true, effort: 3 })
      .toBuffer({ resolveWithObject: true });
    const thumbnail = await sharp(full).resize(400, 400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85, effort: 2 }).toBuffer();
    return { full, thumbnail, width: info.width, height: info.height };
  } catch (error) {
    if (error instanceof ImageInputError) throw error;
    if (error instanceof Error && error.message.includes("pixel limit")) {
      throw new ImageInputError("Допустимое разрешение изображения — до 40 Мп.");
    }
    throw new ImageInputError("Не удалось декодировать изображение. Проверьте, что файл целый.");
  }
}
