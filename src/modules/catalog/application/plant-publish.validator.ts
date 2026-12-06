import { HttpStatus, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import {
  findActiveProductVariants,
  findEnglishProductTranslation,
  findPlantDetails,
} from '../repositories/plant-record.persistence';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { DrizzleTx } from '@/libs/db/types';
import { CategoryRepository } from '../repositories/category.repository';

@Injectable()
export class PlantPublishValidator {
  constructor(
    private readonly categoryRepository: CategoryRepository,
    private readonly i18n: I18nService,
  ) {}

  async assertPublishReady(
    productId: string,
    thumbnailId: string | null,
    tx: DrizzleTx,
    lang: string,
  ) {
    const errors: Array<{ field: string; message: string }> = [];

    if (!thumbnailId) {
      errors.push({
        field: 'thumbnailId',
        message: 'Thumbnail is required to publish',
      });
    }

    const enTranslation = await findEnglishProductTranslation(productId, tx);

    if (!enTranslation?.name?.trim()) {
      errors.push({
        field: 'translations.en.name',
        message: 'English name is required to publish',
      });
    }

    const details = await findPlantDetails(productId, tx);

    if (!details?.categoryId) {
      errors.push({
        field: 'plantDetails.categoryId',
        message: 'Category is required to publish',
      });
    } else {
      const category = await this.categoryRepository.findOne(
        details.categoryId,
        {
          tx,
          lock: false,
        },
      );
      if (!category || !category.isActive) {
        errors.push({
          field: 'plantDetails.categoryId',
          message: 'An active category is required to publish',
        });
      }
    }

    const activeVariants = await findActiveProductVariants(productId, tx);

    const hasPricedVariant = activeVariants.some(
      (v) => parseFloat(v.price) > 0,
    );

    if (!hasPricedVariant) {
      errors.push({
        field: 'variants',
        message:
          'At least one active variant with price greater than 0 is required',
      });
    }

    if (errors.length > 0) {
      throw new CustomException({
        message: this.i18n.t('message.error.plantNotPublishable', { lang }),
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: ErrorCode.VALIDATION_ERROR,
        validationErrors: errors,
      });
    }
  }
}
