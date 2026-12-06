import { AllowedMimeType } from '@/_db/drizzle/enum/mime.type.enum';
import {
  buildCloudinaryUploadOptions,
  getCloudinaryResourceType,
} from '../../cloudinary-upload.options';

describe('buildCloudinaryUploadOptions', () => {
  it('applies raster image guardrails', () => {
    const options = buildCloudinaryUploadOptions(
      AllowedMimeType.JPEG,
      'sellers/user-1',
    );

    expect(options.folder).toBe('sellers/user-1');
    expect(options.transformation).toEqual([
      { width: 2048, height: 2048, crop: 'limit' },
    ]);
    expect(options.quality).toBe('auto:good');
    expect(options.flags).toBe('strip_profile');
  });

  it('strips EXIF for GIF without resizing', () => {
    const options = buildCloudinaryUploadOptions(
      AllowedMimeType.GIF,
      'sellers/u1',
    );

    expect(options.transformation).toBeUndefined();
    expect(options.quality).toBeUndefined();
    expect(options.flags).toBe('strip_profile');
  });

  it('keeps SVG folder-only', () => {
    const options = buildCloudinaryUploadOptions(
      AllowedMimeType.SVG,
      'sellers/u1',
    );

    expect(options.folder).toBe('sellers/u1');
    expect(options.transformation).toBeUndefined();
    expect(options.flags).toBeUndefined();
  });

  it('selects the video resource type for video and audio', () => {
    expect(
      buildCloudinaryUploadOptions(AllowedMimeType.MP4).resource_type,
    ).toBe('video');
    expect(
      buildCloudinaryUploadOptions(AllowedMimeType.MP3).resource_type,
    ).toBe('video');
  });

  it('uses a unique public ID with an extension for raw documents', () => {
    const first = buildCloudinaryUploadOptions(AllowedMimeType.XLS);
    const second = buildCloudinaryUploadOptions(AllowedMimeType.XLS);
    expect(first.resource_type).toBe('raw');
    expect(first.public_id).toMatch(/^[a-f0-9-]+\.xls$/);
    expect(first.public_id).not.toBe(second.public_id);
  });

  it('uses the actual delivery type for legacy asset deletion', () => {
    expect(
      getCloudinaryResourceType(
        AllowedMimeType.MP4,
        'https://res.cloudinary.com/demo/image/upload/legacy.mp4',
      ),
    ).toBe('image');
    expect(getCloudinaryResourceType(AllowedMimeType.PDF)).toBe('image');
  });

  it('keeps PDF folder-only', () => {
    const options = buildCloudinaryUploadOptions(
      AllowedMimeType.PDF,
      'admin/media',
    );

    expect(options.folder).toBe('admin/media');
    expect(options.transformation).toBeUndefined();
    expect(options.quality).toBeUndefined();
  });
});
