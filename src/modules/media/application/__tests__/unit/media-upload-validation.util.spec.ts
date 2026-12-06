import { AllowedMimeType } from '@/_db/drizzle/enum/mime.type.enum';
import { validateMediaUpload } from '../../media-upload-validation.util';

describe('validateMediaUpload', () => {
  const file = {
    originalname: 'fixture.png',
    mimetype: AllowedMimeType.PNG,
    size: 4,
    buffer: Buffer.from([1, 2, 3, 4]),
  } as Express.Multer.File;
  const allowed = [AllowedMimeType.PNG];

  it('accepts bounded uploads with matching metadata', () => {
    expect(() => validateMediaUpload(file, allowed, 4)).not.toThrow();
  });

  it('rejects unsupported types and invalid sizes', () => {
    expect(() => validateMediaUpload(file, [], 4)).toThrow('File type');
    expect(() => validateMediaUpload(file, allowed, 3)).toThrow(
      'Invalid file size',
    );
    expect(() =>
      validateMediaUpload({ ...file, size: 1 }, allowed, 4),
    ).toThrow('Invalid file size');
    expect(() =>
      validateMediaUpload(
        { ...file, size: 0, buffer: Buffer.alloc(0) },
        allowed,
        4,
      ),
    ).toThrow('Invalid file size');
  });

  it('rejects file names outside database limits', () => {
    expect(() =>
      validateMediaUpload({ ...file, originalname: 'x'.repeat(256) }, allowed, 4),
    ).toThrow('Invalid file name');
  });
});
