import sharp from 'sharp';

const supportedRasterFormats = new Set(['jpeg', 'png', 'webp', 'gif', 'tiff', 'heif']);

export async function normalizeRasterImage(input: Buffer) {
  const image = sharp(input, { animated: true, failOn: 'warning', limitInputPixels: 40_000_000 });
  const metadata = await image.metadata();
  if (!metadata.format || !supportedRasterFormats.has(metadata.format)) {
    throw new Error('Unsupported raster image format.');
  }
  return image
    .rotate()
    .keepIccProfile()
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
}
