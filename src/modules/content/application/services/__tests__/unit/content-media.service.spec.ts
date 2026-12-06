import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { MediaReferenceService } from '@/modules/media/application/media-reference.service';
import { ContentMediaService } from '../../content-media.service';

describe('ContentMediaService', () => {
  const tx = {} as never;

  function setup(ownerId = 'owner') {
    const media = {
      findMediaDetailsByIds: jest
        .fn()
        .mockResolvedValue([
          { media: { id: 'new' }, userUploadMedia: { userId: ownerId } },
        ]),
      incrementMediaUsage: jest.fn(),
      decrementMediaUsage: jest.fn(),
    };
    const references = new MediaReferenceService(media as never);
    return { media, service: new ContentMediaService(references) };
  }

  it('leaves unchanged and omitted references alone', async () => {
    const { media, service } = setup();
    await service.replace('owner', 'old', undefined, tx);
    await service.replace('owner', 'old', 'old', tx);
    expect(media.findMediaDetailsByIds).not.toHaveBeenCalled();
    expect(media.incrementMediaUsage).not.toHaveBeenCalled();
    expect(media.decrementMediaUsage).not.toHaveBeenCalled();
  });

  it('validates ownership and updates both usage counts under the transaction', async () => {
    const { media, service } = setup();
    await service.replace('owner', 'old', 'new', tx);
    expect(media.findMediaDetailsByIds).toHaveBeenNthCalledWith(1, ['new'], {
      tx,
      lock: true,
    });
    expect(media.findMediaDetailsByIds).toHaveBeenNthCalledWith(2, ['old'], {
      tx,
      lock: true,
    });
    expect(media.incrementMediaUsage).toHaveBeenCalledWith(['new'], tx);
    expect(media.decrementMediaUsage).toHaveBeenCalledWith(['old'], tx);
  });

  it('rejects foreign media without changing usage', async () => {
    const { media, service } = setup('another-owner');
    await expect(
      service.replace('owner', 'old', 'new', tx),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(media.incrementMediaUsage).not.toHaveBeenCalled();
    expect(media.decrementMediaUsage).not.toHaveBeenCalled();
  });

  it('rejects missing media', async () => {
    const { media, service } = setup();
    media.findMediaDetailsByIds.mockResolvedValueOnce([]);
    await expect(
      service.replace('owner', null, 'missing', tx),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(media.incrementMediaUsage).not.toHaveBeenCalled();
    expect(media.decrementMediaUsage).not.toHaveBeenCalled();
  });
});
