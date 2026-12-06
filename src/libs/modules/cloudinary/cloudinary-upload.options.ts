import { randomUUID } from 'node:crypto';
import type { UploadApiOptions } from 'cloudinary';
import {
  AllowedMimeType,
  TAllowedMimeType,
} from '@/_db/drizzle/enum/mime.type.enum';

const RASTER_IMAGE_MIMES = new Set<TAllowedMimeType>([
  AllowedMimeType.JPEG,
  AllowedMimeType.PNG,
  AllowedMimeType.WEBP,
]);

const MAX_IMAGE_DIMENSION = 2048;

export type CloudinaryResourceType = 'image' | 'video' | 'raw';

const RAW_EXTENSIONS: Partial<Record<TAllowedMimeType, string>> = {
  [AllowedMimeType.DOC]: 'doc',
  [AllowedMimeType.XLS]: 'xls',
  [AllowedMimeType.PPT]: 'ppt',
  [AllowedMimeType.TXT]: 'txt',
};

export function getCloudinaryResourceType(
  mimeType: string,
  deliveryUrl?: string,
): CloudinaryResourceType {
  // Preserve the actual resource type for previously uploaded assets.
  if (deliveryUrl) {
    const type = deliveryUrl.match(/\/(image|video|raw)\/upload\//)?.[1];
    if (type === 'image' || type === 'video' || type === 'raw') return type;
  }
  if (mimeType.startsWith('video/') || mimeType.startsWith('audio/')) {
    return 'video';
  }
  return RAW_EXTENSIONS[mimeType as TAllowedMimeType] ? 'raw' : 'image';
}

export function buildCloudinaryUploadOptions(
  mimeType: string,
  folder?: string,
): UploadApiOptions {
  const options: UploadApiOptions = {};

  if (folder) {
    options.folder = folder;
  }

  if (RASTER_IMAGE_MIMES.has(mimeType as TAllowedMimeType)) {
    options.transformation = [
      {
        width: MAX_IMAGE_DIMENSION,
        height: MAX_IMAGE_DIMENSION,
        crop: 'limit',
      },
    ];
    options.quality = 'auto:good';
    options.flags = 'strip_profile';
    return options;
  }

  if (mimeType === AllowedMimeType.GIF) {
    options.flags = 'strip_profile';
    return options;
  }

  if (mimeType === AllowedMimeType.SVG) {
    return options;
  }

  const resourceType = getCloudinaryResourceType(mimeType);
  if (resourceType !== 'image') options.resource_type = resourceType;
  const extension = RAW_EXTENSIONS[mimeType as TAllowedMimeType];
  if (extension) options.public_id = `${randomUUID()}.${extension}`;
  return options;
}
