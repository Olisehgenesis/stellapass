import test from 'node:test';
import assert from 'node:assert/strict';
import { buildImageDataUrl } from './imageUtils';

test('buildImageDataUrl converts a buffer to a data URL', () => {
  const buffer = Buffer.from([0, 255, 128]);
  const dataUrl = buildImageDataUrl(buffer, 'image/png');

  assert.equal(dataUrl, 'data:image/png;base64,AP4=');
});
