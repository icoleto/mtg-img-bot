import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { composeRow } from '../src/compose';

type Color = { r: number; g: number; b: number };

function solid(width: number, height: number, background: Color): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
}

function pixel(data: Buffer, width: number, channels: number, x: number, y: number): number[] {
  const offset = (y * width + x) * channels;
  return [data[offset], data[offset + 1], data[offset + 2], data[offset + 3]];
}

test('compone dos imágenes en horizontal respetando altura, gap y orden', async () => {
  const red = await solid(10, 20, { r: 255, g: 0, b: 0 });
  const blue = await solid(20, 40, { r: 0, g: 0, b: 255 });

  const result = await composeRow([red, blue], 4);
  const metadata = await sharp(result).metadata();

  assert.equal(metadata.format, 'png');
  assert.equal(metadata.width, 24);
  assert.equal(metadata.height, 20);

  const raw = await sharp(result).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data, info } = raw;

  assert.deepEqual(pixel(data, info.width, info.channels, 0, 0), [255, 0, 0, 255]);
  assert.equal(pixel(data, info.width, info.channels, 12, 0)[3], 0);
  assert.deepEqual(pixel(data, info.width, info.channels, 18, 0), [0, 0, 255, 255]);
});

test('invierte el orden de entrada y el resultado cambia en consecuencia', async () => {
  const red = await solid(10, 20, { r: 255, g: 0, b: 0 });
  const blue = await solid(10, 20, { r: 0, g: 0, b: 255 });

  const result = await composeRow([blue, red], 2);
  const raw = await sharp(result).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  assert.deepEqual(pixel(raw.data, raw.info.width, raw.info.channels, 0, 0), [0, 0, 255, 255]);
  assert.deepEqual(pixel(raw.data, raw.info.width, raw.info.channels, 12, 0), [255, 0, 0, 255]);
});

test('una sola imagen se convierte a PNG sin cambiar dimensiones', async () => {
  const green = await solid(12, 18, { r: 0, g: 255, b: 0 });
  const result = await composeRow([green]);
  const metadata = await sharp(result).metadata();

  assert.equal(metadata.format, 'png');
  assert.equal(metadata.width, 12);
  assert.equal(metadata.height, 18);
});

test('sin imágenes la composición falla', async () => {
  await assert.rejects(() => composeRow([]), /No hay imágenes/);
});
