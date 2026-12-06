import { BadRequestException } from '@nestjs/common';
import type { TAllowedMimeType } from '@/_db/drizzle/enum/mime.type.enum';

export function validateMediaUpload(
  file: Express.Multer.File,
  allowedMimeTypes: readonly TAllowedMimeType[],
  maxBytes: number,
): void {
  if (!allowedMimeTypes.includes(file.mimetype as TAllowedMimeType)) {
    throw new BadRequestException(
      `File type ${file.mimetype} is not allowed`,
    );
  }
  if (
    !Buffer.isBuffer(file.buffer) ||
    file.size !== file.buffer.length ||
    file.size <= 0 ||
    file.size > maxBytes
  ) {
    throw new BadRequestException('Invalid file size');
  }
  if (!file.originalname.trim() || file.originalname.length > 255) {
    throw new BadRequestException('Invalid file name');
  }
}
