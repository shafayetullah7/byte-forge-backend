import { MediaReferenceService } from '../../media-reference.service';

describe('MediaReferenceService', () => {
  it('forwards reference operations using the caller transaction', async () => {
    const existence = { valid: true, invalidIds: [] };
    const repository = {
      checkMediaExistence: jest.fn().mockResolvedValue(existence),
      verifyMediaOwnership: jest.fn().mockResolvedValue(true),
      incrementMediaUsage: jest.fn().mockResolvedValue(undefined),
      decrementMediaUsage: jest.fn().mockResolvedValue(undefined),
    };
    const service = new MediaReferenceService(repository as never);
    const ids = ['media'];
    const tx = {} as never;
    await expect(service.checkMediaExistence(ids, tx)).resolves.toBe(existence);
    await expect(service.verifyMediaOwnership(ids, 'user', tx)).resolves.toBe(
      true,
    );
    await service.incrementMediaUsage(ids, tx);
    await service.decrementMediaUsage(ids, tx);
    expect(repository.checkMediaExistence).toHaveBeenCalledWith(ids, tx);
    expect(repository.verifyMediaOwnership).toHaveBeenCalledWith(
      ids,
      'user',
      tx,
    );
    expect(repository.incrementMediaUsage).toHaveBeenCalledWith(ids, tx);
    expect(repository.decrementMediaUsage).toHaveBeenCalledWith(ids, tx);
  });

  it('returns only the user upload reference needed by consumers', async () => {
    const repository = {
      findMediaDetailsById: jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          userUploadMedia: { userId: 'user' },
          media: { url: 'url', mimeType: 'image/jpeg', size: 1024 },
        }),
    };
    const service = new MediaReferenceService(repository as never);
    await expect(service.findUserMediaReference('missing')).resolves.toBeNull();
    await expect(service.findUserMediaReference('media')).resolves.toEqual({
      userId: 'user',
      url: 'url',
      mimeType: 'image/jpeg',
      size: 1024,
    });
    expect(repository.findMediaDetailsById).toHaveBeenCalledWith('media');
  });
});
