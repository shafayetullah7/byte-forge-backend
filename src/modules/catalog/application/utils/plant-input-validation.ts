import { HttpStatus } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { MediaReferenceService } from '@/modules/media/application/media-reference.service';
import type {
  CategoryRepository,
  TagRepository,
} from '@/modules/catalog/repositories';
import type { I18nService } from 'nestjs-i18n';

type PlantMediaInput = {
  thumbnailId?: string;
  variants: { mediaIds?: string[] }[];
};

/** Creation includes field-level errors; update retains its existing envelope. */
type ValidationMode = 'create' | 'update';

export function collectPlantMediaIds(dto: PlantMediaInput): string[] {
  return [
    dto.thumbnailId,
    ...dto.variants.flatMap((variant) => variant.mediaIds ?? []),
  ].filter((id): id is string => Boolean(id));
}

export function validatePlantMediaDuplicates(
  mediaIds: string[],
  i18n: I18nService,
  lang: string,
  mode: ValidationMode,
): void {
  if (mediaIds.length === new Set(mediaIds).size) return;

  throw new CustomException({
    message: i18n.t('message.error.duplicateMediaIds', { lang }),
    statusCode: HttpStatus.BAD_REQUEST,
    errorCode: ErrorCode.VALIDATION_ERROR,
    ...(mode === 'create'
      ? {
          validationErrors: [
            {
              field: 'mediaIds',
              message: i18n.t('message.error.duplicateMediaIds', { lang }),
            },
          ],
        }
      : {}),
  });
}

export async function validatePlantCategory(
  categoryRepository: CategoryRepository,
  i18n: I18nService,
  categoryId: string,
  tx: DrizzleTx,
  lang: string,
): Promise<void> {
  const category = await categoryRepository.findOne(categoryId, {
    tx,
    lock: false,
  });

  if (!category) {
    throw new CustomException({
      message: i18n.t('message.error.invalidCategory', { lang }),
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.VALIDATION_ERROR,
    });
  }

  if (!category.isActive) {
    throw new CustomException({
      message: i18n.t('message.error.categoryInactive', { lang }),
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.VALIDATION_ERROR,
    });
  }
}

export async function validatePlantTags(
  tagRepository: TagRepository,
  i18n: I18nService,
  tagIds: string[],
  tx: DrizzleTx,
  lang: string,
  mode: ValidationMode,
): Promise<void> {
  const tags = await tagRepository.findByIds(tagIds, { tx, lock: true });

  if (tags.length !== tagIds.length) {
    const foundIds = new Set(tags.map((tag) => tag.id));
    const invalidIds = tagIds.filter((id) => !foundIds.has(id));
    throw new CustomException({
      message: i18n.t('message.error.invalidTags', { lang }),
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.VALIDATION_ERROR,
      ...(mode === 'create'
        ? {
            validationErrors: invalidIds.map((id) => ({
              field: 'tagIds',
              message: `Tag ${id} does not exist`,
            })),
          }
        : {}),
    });
  }

  if (tags.some((tag) => !tag.isActive)) {
    throw new CustomException({
      message: i18n.t('message.error.inactiveTags', { lang }),
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.VALIDATION_ERROR,
    });
  }
}

export async function validatePlantMediaOwnership(
  mediaReferences: MediaReferenceService,
  i18n: I18nService,
  mediaIds: string[],
  userId: string,
  tx: DrizzleTx,
  lang: string,
  mode: ValidationMode,
): Promise<void> {
  if (mediaIds.length === 0) return;

  const existenceCheck = await mediaReferences.checkMediaExistence(
    mediaIds,
    tx,
  );
  if (!existenceCheck.valid) {
    throw new CustomException({
      message: i18n.t('message.error.mediaNotFound', { lang }),
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.VALIDATION_ERROR,
      ...(mode === 'create'
        ? {
            validationErrors: existenceCheck.invalidIds.map((id) => ({
              field: 'mediaIds',
              message: `Media ${id} does not exist`,
            })),
          }
        : {}),
    });
  }

  const isOwner = await mediaReferences.verifyMediaOwnership(
    mediaIds,
    userId,
    tx,
  );
  if (!isOwner) {
    throw new CustomException({
      message: i18n.t('message.error.mediaNotOwned', { lang }),
      statusCode: HttpStatus.FORBIDDEN,
      errorCode: ErrorCode.FORBIDDEN,
    });
  }
}
