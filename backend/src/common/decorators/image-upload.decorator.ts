import { UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

/** Takes one image, in the `file` field of a multipart form. */
export const ImageUpload = (maxMegabytes: number) =>
  UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: maxMegabytes * 1024 * 1024 },
    }),
  );
