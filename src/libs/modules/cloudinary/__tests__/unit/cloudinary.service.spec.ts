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
