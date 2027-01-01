import { HttpStatus, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { v2 } from 'cloudinary';
import { CodedException } from '@src/common/errors';
import { Logger } from '@src/common/logger';
import { Secrets } from '@src/common/secrets';

const ALLOWED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/heic',
  'image/heif',
];

interface UploadedImage {
  url: string;
  publicId: string;
}

interface UploadImageInput {
  folder: `nimbus/orgs/${string}/${string}`;
  /** What the image is of. It starts the file's name. */
  name: string;
}

@Injectable()
export class CloudinaryService {
  private readonly logger = Logger(CloudinaryService.name);

  constructor() {
    v2.config({
      cloud_name: Secrets.CLOUDINARY_CLOUD_NAME,
      api_key: Secrets.CLOUDINARY_API_KEY,
      api_secret: Secrets.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  /** Checks an uploaded file and stores it. Throws what the person uploading it should see. */
  async storeImage(
    file: Express.Multer.File | undefined,
    input: UploadImageInput,
  ): Promise<UploadedImage> {
    if (!file) {
      throw new CodedException(
        HttpStatus.BAD_REQUEST,
        'image_required',
        'Attach an image file in the `file` field',
      );
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      throw new CodedException(
        HttpStatus.BAD_REQUEST,
        'invalid_image',
        'Use a PNG, JPEG, WebP or HEIC image',
      );
    }

    return this.uploadImage(file.buffer, input).catch((error: unknown) => {
      this.logger.error(`Upload to ${input.folder} failed: ${String(error)}`);
      throw new CodedException(
        HttpStatus.BAD_GATEWAY,
        'image_upload_failed',
        'Could not upload the image; please try again',
      );
    });
  }

  /** Deletes an image nothing uses any more. A failure is only logged. */
  async discardImage(publicId: string | null): Promise<void> {
    if (!publicId) return;
    try {
      await this.destroy(publicId);
    } catch (error) {
      this.logger.warn(
        `Failed to delete Cloudinary asset ${publicId}: ${String(error)}`,
      );
    }
  }

  uploadImage(buffer: Buffer, input: UploadImageInput): Promise<UploadedImage> {
    const publicId = `${input.name}-${Date.now()}-${randomUUID()
      .replace(/-/g, '')
      .slice(0, 12)}`;

    return new Promise((resolve, reject) => {
      const stream = v2.uploader.upload_stream(
        {
          folder: input.folder,
          public_id: publicId,
          overwrite: false,
          resource_type: 'image',
        },
        (error, result) => {
          if (error || !result) {
            reject(
              new Error(
                error?.message ??
                  'Cloudinary returned no result for the upload',
              ),
            );
            return;
          }
          resolve({ url: result.secure_url, publicId: result.public_id });
        },
      );
      stream.end(buffer);
    });
  }

  async destroy(publicId: string): Promise<void> {
    await v2.uploader.destroy(publicId, {
      resource_type: 'image',
      invalidate: true,
    });
  }

  /** A delivery URL capped to `width`, so nobody downloads the full-size asset. */
  imageUrl(publicId: string, width: number): string {
    return v2.url(publicId, { secure: true, width, crop: 'limit' });
  }

  /** The same for web pages, in a format the browser can show: most can't open HEIC. */
  webImageUrl(publicId: string, width: number): string {
    return v2.url(publicId, {
      secure: true,
      width,
      crop: 'limit',
      fetch_format: 'auto',
    });
  }
}
