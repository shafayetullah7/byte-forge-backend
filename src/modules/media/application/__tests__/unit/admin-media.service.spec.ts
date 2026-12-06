import { AllowedMimeType } from '@/_db/drizzle/enum/mime.type.enum';
import { AdminMediaService } from '../../admin-media.service';

describe('AdminMediaService upload compensation', () => {
  it('deletes the uploaded video when the database transaction rejects', async () => {
    const cloudinary = {
      uploadFile: jest.fn().mockResolvedValue({
        public_id: 'fixture-video',
        secure_url: 'https://res.cloudinary.com/demo/video/upload/fixture.mp4',
      }),
      deleteFile: jest.fn().mockResolvedValue(undefined),
    };
    const db = {
      client: {
        transaction: jest.fn().mockRejectedValue(new Error('database failure')),
      },
    };
    const logger = { error: jest.fn() };
    const service = new AdminMediaService(
      cloudinary as never,
      {} as never,
      db as never,
      logger as never,
    );
    const file = {
      originalname: 'fixture.mp4',
      mimetype: AllowedMimeType.MP4,
      buffer: Buffer.from([1]),
      size: 1,
    } as Express.Multer.File;

    await expect(
      service.uploadFile(file, { admin: { id: 'admin' } } as never, {
        folder: 'admin/media',
        allowedMimeTypes: [AllowedMimeType.MP4],
      }),
    ).rejects.toThrow('Failed to save file record in database');
    expect(cloudinary.deleteFile).toHaveBeenCalledWith(
      'fixture-video',
      'video',
    );
  });
});
