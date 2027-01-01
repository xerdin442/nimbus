/** What the API takes. */
export const IMAGE_TYPES =
  'image/png,image/jpeg,image/webp,image/heic,image/heif';

/** Why a picture can't be uploaded, or null when it can. */
export const sizeProblem = (file: File, maxMegabytes: number): string | null =>
  file.size > maxMegabytes * 1024 * 1024
    ? `Use an image under ${maxMegabytes} MB.`
    : null;
