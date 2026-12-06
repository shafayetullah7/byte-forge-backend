import { AllowedMimeType } from '@/_db/drizzle/enum/mime.type.enum';
import { validateMediaUpload } from '../../media-upload-validation.util';

describe('validateMediaUpload', () => {
  const file = {
    originalname: 'fixture.png',
    mimetype: AllowedMimeType.PNG,
    size: 8,
    buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  } as Express.Multer.File;
  const allowed = [AllowedMimeType.PNG];

  it('accepts bounded uploads with matching metadata', () => {
    expect(() => validateMediaUpload(file, allowed, 8)).not.toThrow();
  });

  it('rejects unsupported types and invalid sizes', () => {
    expect(() => validateMediaUpload(file, [], 8)).toThrow('File type');
    expect(() => validateMediaUpload(file, allowed, 3)).toThrow(
      'Invalid file size',
    );
    expect(() => validateMediaUpload({ ...file, size: 1 }, allowed, 8)).toThrow(
      'Invalid file size',
    );
    expect(() =>
      validateMediaUpload(
        { ...file, size: 0, buffer: Buffer.alloc(0) },
        allowed,
        8,
      ),
    ).toThrow('Invalid file size');
  });

  it('rejects a PNG declaration with a mismatched signature', () => {
    expect(() =>
      validateMediaUpload({ ...file, buffer: Buffer.alloc(8) }, allowed, 8),
    ).toThrow('File content does not match its declared type');
  });

  it('rejects file names outside database limits', () => {
    expect(() =>
      validateMediaUpload(
        { ...file, originalname: 'x'.repeat(256) },
        allowed,
        8,
      ),
    ).toThrow('Invalid file name');
  });
});
