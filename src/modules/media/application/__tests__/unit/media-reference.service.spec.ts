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

  it('projects locked batch references and preserves duplicate-id semantics', async () => {
    const record = {
      userUploadMedia: { userId: 'owner' },
      media: {
        id: 'media',
        url: 'url',
        fileName: 'image.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
      },
    };
    const repository = {
      findMediaDetailsByIds: jest.fn().mockResolvedValue([record]),
    };
    const service = new MediaReferenceService(repository as never);
    const transaction = { tx: {} as never, lock: true };
    const references = await service.findUserMediaReferences(
      ['media'],
      transaction,
    );
    expect(repository.findMediaDetailsByIds).toHaveBeenCalledWith(
      ['media'],
      transaction,
    );
    expect(references).toEqual([{ ...record.media, userId: 'owner' }]);
    expect(service.hasAllMediaReferences(['media'], references)).toBe(true);
    expect(service.hasAllMediaReferences(['missing'], references)).toBe(false);
    expect(service.hasAllMediaReferences(['media', 'media'], references)).toBe(
      false,
    );
  });
  it('validates locked admin image references using the same transaction', async () => {
    const media = { id: 'logo', mimeType: 'image/png' };
    const repository = {
      verifyAdminMediaOwnership: jest.fn().mockResolvedValue(true),
      findAdminMediaDetailsByIds: jest.fn().mockResolvedValue([{ media }]),
      areValidMediaType: jest.fn().mockReturnValue(true),
    };
    const service = new MediaReferenceService(repository as never);
    const tx = {} as never;
    await expect(
      service.verifyAdminMediaOwnership(['logo'], 'admin', tx),
    ).resolves.toBe(true);
    await expect(service.isLockedAdminImageReference('logo', tx)).resolves.toBe(
      true,
    );
    expect(repository.verifyAdminMediaOwnership).toHaveBeenCalledWith(
      ['logo'],
      'admin',
      tx,
    );
    expect(repository.findAdminMediaDetailsByIds).toHaveBeenCalledWith(
      ['logo'],
      { tx, lock: true },
    );
    repository.findAdminMediaDetailsByIds.mockResolvedValueOnce([]);
    await expect(service.isLockedAdminImageReference('missing', tx)).resolves.toBe(
      false,
    );
    expect(repository.areValidMediaType).toHaveBeenCalledTimes(1);
  });
});
