import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { normalizeRasterImage } from './image-safety.service.js';

test('safe raster images are losslessly normalized to WebP without resizing', async () => {
  const input = await sharp({ create: { width: 12, height: 10, channels: 3, background: '#d22' } }).png().toBuffer();
  const output = await normalizeRasterImage(input);
  const metadata = await sharp(output).metadata();
  const inputPixels = await sharp(input).raw().toBuffer();
  const outputPixels = await sharp(output).raw().toBuffer();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 12);
  assert.equal(metadata.height, 10);
  assert.deepEqual(outputPixels, inputPixels);
});

test('damaged or unsupported active-content images are rejected', async () => {
  await assert.rejects(normalizeRasterImage(Buffer.from('<svg><script>alert(1)</script></svg>')));
  await assert.rejects(normalizeRasterImage(Buffer.from('not an image')));
});
