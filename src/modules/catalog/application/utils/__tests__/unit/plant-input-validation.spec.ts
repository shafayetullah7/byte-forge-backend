import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import {
  collectPlantMediaIds,
  validatePlantCategory,
  validatePlantMediaDuplicates,
  validatePlantMediaOwnership,
  validatePlantTags,
} from '../../plant-input-validation';

describe('shared plant input validation', () => {
  const i18n = { t: (key: string) => key } as never;
  const tx = {} as never;
  const lang = 'en';

  it('collects thumbnail and variant media in payload order', () => {
    expect(
      collectPlantMediaIds({
        thumbnailId: 'thumbnail',
        variants: [{ mediaIds: ['a', 'b'] }, {}, { mediaIds: ['a'] }],
      }),
    ).toEqual(['thumbnail', 'a', 'b', 'a']);
    expect(collectPlantMediaIds({ variants: [{}] })).toEqual([]);
  });

  it.each(['create', 'update'] as const)(
    'preserves duplicate media error details for %s',
    (mode) => {
      try {
        validatePlantMediaDuplicates(['a', 'a'], i18n, lang, mode);
        throw new Error('Expected duplicate rejection');
      } catch (error) {
        expect(error).toMatchObject({
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.VALIDATION_ERROR,
          validationErrors:
            mode === 'create'
              ? [
                  {
                    field: 'mediaIds',
                    message: 'message.error.duplicateMediaIds',
                  },
                ]
              : undefined,
        });
      }
    },
  );

  it('preserves category transaction and unlocked lookup', async () => {
    const repository = {
      findOne: jest.fn().mockResolvedValue({ isActive: false }),
    };
    await expect(
      validatePlantCategory(repository as never, i18n, 'category', tx, lang),
    ).rejects.toMatchObject({
      message: 'message.error.categoryInactive',
      statusCode: HttpStatus.BAD_REQUEST,
    });
    expect(repository.findOne).toHaveBeenCalledWith('category', {
      tx,
      lock: false,
    });
    repository.findOne.mockResolvedValueOnce({ isActive: true });
    await expect(
      validatePlantCategory(repository as never, i18n, 'category', tx, lang),
    ).resolves.toBeUndefined();
  });

  it.each(['create', 'update'] as const)(
    'preserves missing tag errors and locking for %s',
    async (mode) => {
      const repository = { findByIds: jest.fn().mockResolvedValue([]) };
      await expect(
        validatePlantTags(
          repository as never,
          i18n,
          ['missing'],
          tx,
          lang,
          mode,
        ),
      ).rejects.toMatchObject({
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: ErrorCode.VALIDATION_ERROR,
        validationErrors:
          mode === 'create'
            ? [{ field: 'tagIds', message: 'Tag missing does not exist' }]
            : undefined,
      });
      expect(repository.findByIds).toHaveBeenCalledWith(['missing'], {
        tx,
        lock: true,
      });
    },
  );

  it.each(['create', 'update'] as const)(
    'preserves media existence before ownership for %s',
    async (mode) => {
      const repository = {
        checkMediaExistence: jest.fn().mockResolvedValue({
          valid: false,
          invalidIds: ['missing'],
        }),
        verifyMediaOwnership: jest.fn().mockResolvedValue(false),
      };
      const validate = (ids: string[]) =>
        validatePlantMediaOwnership(
          repository as never,
          i18n,
          ids,
          'user',
          tx,
          lang,
          mode,
        );
      await expect(validate([])).resolves.toBeUndefined();
      expect(repository.checkMediaExistence).not.toHaveBeenCalled();
      await expect(validate(['missing'])).rejects.toMatchObject({
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: ErrorCode.VALIDATION_ERROR,
        validationErrors:
          mode === 'create'
            ? [{ field: 'mediaIds', message: 'Media missing does not exist' }]
            : undefined,
      });
      expect(repository.verifyMediaOwnership).not.toHaveBeenCalled();
      repository.checkMediaExistence.mockResolvedValue({ valid: true });
      await expect(validate(['media'])).rejects.toMatchObject({
        statusCode: HttpStatus.FORBIDDEN,
        errorCode: ErrorCode.FORBIDDEN,
      });
      expect(repository.verifyMediaOwnership).toHaveBeenCalledWith(
        ['media'],
        'user',
        tx,
      );
    },
  );
});
