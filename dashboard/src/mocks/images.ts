import { MockError } from './context';

const MAX_WIDTH = 900;

/** The browser's storage is small, so pictures are kept as small copies. Nothing is uploaded. */
export const shrinkImage = async (file: File): Promise<string> => {
  const picture = await createImageBitmap(file).catch(() => {
    throw new MockError(400, 'invalid_image', 'This image can’t be read');
  });
  const scale = Math.min(1, MAX_WIDTH / picture.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas
    .getContext('2d')!
    .drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.8);
};
