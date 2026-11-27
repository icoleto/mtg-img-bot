import sharp from 'sharp';

export function composeRow(buffers: Buffer[], gapPx: number = 8): Promise<Buffer> {
  if (buffers.length === 0) {
    return Promise.reject(new Error('No hay imágenes para componer'));
  }

  if (buffers.length === 1) {
    return sharp(buffers[0]).png().toBuffer();
  }

  return composeMany(buffers, gapPx);
}

async function composeMany(buffers: Buffer[], gapPx: number): Promise<Buffer> {
  const metadata = await Promise.all(buffers.map((buffer) => sharp(buffer).metadata()));
  const heights = metadata.map((item) => item.height ?? 0);

  if (heights.some((height) => height <= 0)) {
    throw new Error('No se pudo leer el tamaño de alguna imagen');
  }

  const targetHeight = Math.min(...heights);
  const resized = await Promise.all(
    buffers.map((buffer) => sharp(buffer).resize({ height: targetHeight }).png().toBuffer())
  );

  const resizedMetadata = await Promise.all(resized.map((buffer) => sharp(buffer).metadata()));
  const widths = resizedMetadata.map((item) => item.width ?? 0);

  if (widths.some((width) => width <= 0)) {
    throw new Error('No se pudo calcular el ancho de alguna imagen');
  }

  const gap = Number.isFinite(gapPx) ? Math.max(0, Math.floor(gapPx)) : 0;
  const totalWidth = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);

  let left = 0;
  const inputs = resized.map((input, index) => {
    const placement = { input, left, top: 0 };
    left += widths[index] + gap;
    return placement;
  });

  return sharp({
    create: {
      width: totalWidth,
      height: targetHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    }
  })
    .composite(inputs)
    .png()
    .toBuffer();
}
