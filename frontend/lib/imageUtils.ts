export async function buildImageDataUrl(buffer: Buffer, mimeType = 'image/jpeg') {
  try {
    const sharp = (await import('sharp')).default;
    const resized = await sharp(buffer).resize(1600).jpeg({ quality: 92 }).toBuffer();
    return `data:${mimeType};base64,${resized.toString('base64')}`;
  } catch (error) {
    console.warn('[imageUtils] sharp unavailable, falling back to original buffer', error);
    return `data:${mimeType};base64,${buffer.toString('base64')}`;
  }
}
