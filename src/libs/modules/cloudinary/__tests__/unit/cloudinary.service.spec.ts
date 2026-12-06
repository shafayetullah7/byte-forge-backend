import { CloudinaryService } from '../../cloudinary.service';

describe('CloudinaryService deletion', () => {
  it('requests the correct resource type and accepts an already absent asset', async () => {
    const destroy = jest.fn().mockResolvedValue({ result: 'not found' });
    const service = new CloudinaryService({
      client: { uploader: { destroy } },
    } as never);

    await service.deleteFile('fixture', 'raw');
    expect(destroy).toHaveBeenCalledWith('fixture', {
      resource_type: 'raw',
      invalidate: true,
      timeout: 30_000,
    });
  });

  it('rejects a response that does not confirm deletion', async () => {
    const destroy = jest.fn().mockResolvedValue({ result: 'error' });
    const service = new CloudinaryService({
      client: { uploader: { destroy } },
    } as never);

    await expect(service.deleteFile('fixture')).rejects.toBeDefined();
  });
});

describe('CloudinaryService upload', () => {
  it('sets an SDK timeout and propagates incomplete responses', async () => {
    const end = jest.fn();
    const uploadStream = jest.fn(
      (
        _options: unknown,
        callback: (error: unknown, result: object) => void,
      ) => {
        end.mockImplementationOnce(() => callback(null, {}));
        return { end, once: jest.fn() };
      },
    );
    const service = new CloudinaryService({
      client: { uploader: { upload_stream: uploadStream } },
    } as never);

    await expect(
      service.uploadFile({
        mimetype: 'image/png',
        buffer: Buffer.from('fixture'),
      } as Express.Multer.File),
    ).rejects.toMatchObject({ statusCode: 503 });
    expect(uploadStream).toHaveBeenCalledWith(
      expect.objectContaining({ timeout: 30_000 }),
      expect.any(Function),
    );
  });
});
