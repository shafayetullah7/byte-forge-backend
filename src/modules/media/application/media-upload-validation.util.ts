import { BadRequestException } from '@nestjs/common';
import {
  AllowedMimeType,
  type TAllowedMimeType,
} from '@/_db/drizzle/enum/mime.type.enum';

export function validateMediaUpload(
  file: Express.Multer.File,
  allowedMimeTypes: readonly TAllowedMimeType[],
  maxBytes: number,
): void {
  if (!allowedMimeTypes.includes(file.mimetype as TAllowedMimeType)) {
    throw new BadRequestException(`File type ${file.mimetype} is not allowed`);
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
  if (!matchesKnownSignature(file.buffer, file.mimetype)) {
    throw new BadRequestException(
      'File content does not match its declared type',
    );
  }
}

// Basic format checks, not a substitute for decoding or malware scanning.
function matchesKnownSignature(buffer: Buffer, mimeType: string): boolean {
  const startsWith = (signature: Buffer) =>
    buffer.subarray(0, signature.length).equals(signature);

  switch (mimeType) {
    case AllowedMimeType.PNG:
      return startsWith(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    case AllowedMimeType.JPEG:
      return startsWith(Buffer.from([255, 216, 255]));
    case AllowedMimeType.GIF:
      return (
        startsWith(Buffer.from('GIF87a')) || startsWith(Buffer.from('GIF89a'))
      );
    case AllowedMimeType.WEBP:
      return (
        startsWith(Buffer.from('RIFF')) &&
        buffer.subarray(8, 12).equals(Buffer.from('WEBP'))
      );
    case AllowedMimeType.PDF:
      return startsWith(Buffer.from('%PDF-'));
    default:
      return true;
  }
}
