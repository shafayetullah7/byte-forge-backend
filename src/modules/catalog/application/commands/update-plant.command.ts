import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import { assertPlantPublishEntitlement } from '../utils/assert-plant-publish-entitlement';
import { Injectable, HttpStatus } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { DrizzleTx } from '@/libs/db/types';
import { MediaReferenceService } from '@/modules/media/application/media-reference.service';
import { CategoryRepository } from '@/modules/catalog/repositories';
import { TagRepository } from '@/modules/catalog/repositories';
import { InventoryCommandService } from '@/modules/inventory/application/commands/inventory.command';
import { I18nService } from 'nestjs-i18n';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { UpdatePlantDto } from '../../controllers/dto/update-plant.dto';
import { ProductStatusEnum, TProductStatus } from '@/_db/drizzle/enum';
import { orderItemsTable } from '@/_db/drizzle/schema/order';
import { PlantPublishValidator } from '../plant-publish.validator';
import {
  collectPlantMediaIds,
  validatePlantCategory,
  validatePlantMediaDuplicates,
  validatePlantMediaOwnership,
  validatePlantTags,
} from '../utils/plant-input-validation';
import {
  findPlantForShop,
  findPlantDetails,
  lockPlantRecord,
  updatePlantRecord,
  findPlantVariants,
  findConflictingPlantSlug,
  findConflictingVariantSku,
  deactivatePlantVariant,
  deletePlantVariant,
  findPlantTagIds,
  deletePlantTags,
  insertPlantTags,
} from '../../repositories/plant-record.persistence';
import {
  updateExistingVariant,
  insertPlantVariant,
  syncThumbnailMedia,
  getProductMediaIds,
  replaceProductTranslations,
  updatePlantDetails,
  upsertCareGuide,
} from '../../repositories/plant-update.persistence';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class UpdatePlantCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly mediaReferences: MediaReferenceService,
    private readonly categoryRepository: CategoryRepository,
    private readonly tagRepository: TagRepository,
    private readonly inventoryCommands: InventoryCommandService,
    private readonly plantPublishValidator: PlantPublishValidator,
    private readonly i18n: I18nService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
  ) {}

  async execute(
    shopId: string,
    userId: string,
    plantId: string,
    dto: UpdatePlantDto,
    lang: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await lockPlantRecord(plantId, shopId, tx);
      const product = await findPlantForShop(plantId, shopId, tx);

      if (!product) {
        throw new CustomException({
          message: this.i18n.t('message.error.plantNotFound', { lang }),
          statusCode: HttpStatus.NOT_FOUND,
          errorCode: ErrorCode.NOT_FOUND,
        });
      }

      const nextStatus = (dto.status ?? product.status) as TProductStatus;
      if (
        nextStatus === ProductStatusEnum.ACTIVE &&
        product.status !== ProductStatusEnum.ACTIVE
      ) {
        await assertPlantPublishEntitlement(
          this.checkSellerSubscription,
          this.i18n,
          shopId,
          tx,
          lang,
        );
      }

      validatePlantMediaDuplicates(
        collectPlantMediaIds(dto),
        this.i18n,
        lang,
        'update',
      );
      const allMediaIds = collectPlantMediaIds(dto);
      await validatePlantMediaOwnership(
        this.mediaReferences,
        this.i18n,
        allMediaIds,
        userId,
        tx,
        lang,
        'update',
      );

      await Promise.all([
        validatePlantCategory(
          this.categoryRepository,
          this.i18n,
          dto.plantDetails.categoryId,
          tx,
          lang,
        ),
        dto.plantDetails.tagIds && dto.plantDetails.tagIds.length > 0
          ? validatePlantTags(
              this.tagRepository,
              this.i18n,
              dto.plantDetails.tagIds,
              tx,
              lang,
              'update',
            )
          : Promise.resolve(),
      ]);

      const resolvedSlug = dto.slug ?? product.slug;
      const resolvedThumbnailId = dto.thumbnailId ?? product.thumbnailId;

      await this.validateSlugGlobally(resolvedSlug, plantId, tx, lang);
      this.validateVariantSkusInPayload(dto.variants, lang);
      await this.validateSkusGlobally(dto.variants, tx, lang);

      const previousMediaIds = await getProductMediaIds(plantId, tx);
      const plantDetailsRow = await findPlantDetails(plantId, tx);
      const previousCategoryId = plantDetailsRow?.categoryId ?? null;
      const previousTagIds = plantDetailsRow
        ? await findPlantTagIds(plantDetailsRow.id, tx)
        : [];

      await updatePlantRecord(
        plantId,
        {
          slug: resolvedSlug,
          thumbnailId: resolvedThumbnailId,
          status: nextStatus,
        },
        tx,
      );

      await replaceProductTranslations(plantId, dto.translations, tx);
      const detailsId = await updatePlantDetails(
        plantId,
        plantDetailsRow?.id,
        dto.plantDetails,
        tx,
      );
      await upsertCareGuide(plantId, dto.careGuide, tx);
      await this.syncTags(
        detailsId,
        previousTagIds,
        dto.plantDetails.tagIds ?? [],
        tx,
      );

      if (
        previousCategoryId &&
        previousCategoryId !== dto.plantDetails.categoryId
      ) {
        await this.categoryRepository.decrementUsageCount(
          previousCategoryId,
          1,
          tx,
        );
        await this.categoryRepository.incrementUsageCount(
          dto.plantDetails.categoryId,
          1,
          tx,
        );
      } else if (!previousCategoryId) {
        await this.categoryRepository.incrementUsageCount(
          dto.plantDetails.categoryId,
          1,
          tx,
        );
      }

      await this.syncVariants(shopId, plantId, dto, userId, tx, lang);
      if (resolvedThumbnailId) {
        await syncThumbnailMedia(plantId, resolvedThumbnailId, tx);
      }
      const nextMediaIds = await getProductMediaIds(plantId, tx);
      await this.syncMediaUsage(previousMediaIds, nextMediaIds, tx);

      if (
        nextStatus === ProductStatusEnum.ACTIVE &&
        product.status !== ProductStatusEnum.ACTIVE
      ) {
        await this.plantPublishValidator.assertPublishReady(
          plantId,
          resolvedThumbnailId,
          tx,
          lang,
        );
      }
    });
  }

  private isServerVariantId(id?: string): id is string {
    return !!id && UUID_REGEX.test(id);
  }

  private async syncVariants(
    shopId: string,
    productId: string,
    dto: UpdatePlantDto,
    userId: string,
    tx: DrizzleTx,
    lang: string,
  ) {
    const existingVariants = await findPlantVariants(productId, tx);
    const existingById = new Map(existingVariants.map((v) => [v.id, v]));
    const payloadServerIds = new Set(
      dto.variants
        .map((v) => v.id)
        .filter((id): id is string => this.isServerVariantId(id)),
    );

    for (let index = 0; index < dto.variants.length; index++) {
      const variantDto = dto.variants[index];
      if (this.isServerVariantId(variantDto.id)) {
        const existing = existingById.get(variantDto.id);
        if (!existing) {
          throw new CustomException({
            message: this.i18n.t('message.error.variantNotFound', { lang }),
            statusCode: HttpStatus.BAD_REQUEST,
            errorCode: ErrorCode.VALIDATION_ERROR,
          });
        }
        await updateExistingVariant(
          productId,
          variantDto.id,
          variantDto,
          index,
          tx,
        );
      } else {
        await this.insertNewVariant(
          shopId,
          productId,
          variantDto,
          index,
          userId,
          tx,
        );
      }
    }

    for (const existing of existingVariants) {
      if (payloadServerIds.has(existing.id)) continue;

      const [orderRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(orderItemsTable)
        .where(eq(orderItemsTable.variantId, existing.id));

      if ((orderRow?.count ?? 0) > 0) {
        await deactivatePlantVariant(existing.id, tx);
      } else {
        await deletePlantVariant(existing.id, tx);
      }
    }
  }

  private async insertNewVariant(
    shopId: string,
    productId: string,
    variantDto: UpdatePlantDto['variants'][number],
    displayOrder: number,
    userId: string,
    tx: DrizzleTx,
  ) {
    const created = await insertPlantVariant(
      productId,
      variantDto,
      displayOrder,
      tx,
    );

    await this.inventoryCommands.seedVariantStock(
      {
        variantId: created.id,
        shopId,
        userId,
        quantity: 0,
        referenceType: 'plant_update',
        referenceId: created.id,
        reason: 'New variant on plant update',
      },
      tx,
    );
  }

  private async syncMediaUsage(
    previousIds: string[],
    nextIds: string[],
    tx: DrizzleTx,
  ) {
    const prevSet = new Set(previousIds);
    const nextSet = new Set(nextIds);
    const toDecrement = [...prevSet].filter((id) => !nextSet.has(id));
    const toIncrement = [...nextSet].filter((id) => !prevSet.has(id));

    if (toDecrement.length > 0) {
      await this.mediaReferences.decrementMediaUsage(toDecrement, tx);
    }
    if (toIncrement.length > 0) {
      await this.mediaReferences.incrementMediaUsage(toIncrement, tx);
    }
  }

  private async syncTags(
    plantDetailsId: string,
    previousTagIds: string[],
    nextTagIds: string[],
    tx: DrizzleTx,
  ) {
    const prevSet = new Set(previousTagIds);
    const nextSet = new Set(nextTagIds);
    const toRemove = previousTagIds.filter((id) => !nextSet.has(id));
    const toAdd = nextTagIds.filter((id) => !prevSet.has(id));

    if (toRemove.length > 0) {
      await deletePlantTags(plantDetailsId, toRemove, tx);
      for (const tagId of toRemove) {
        await this.tagRepository.decrementUsageCount(tagId, 1, tx);
      }
    }

    if (toAdd.length > 0) {
      await insertPlantTags(plantDetailsId, toAdd, tx);
      await this.tagRepository.incrementUsageCountBatch(toAdd, 1, tx);
    }
  }

  private async validateSlugGlobally(
    slug: string,
    productId: string,
    tx: DrizzleTx,
    lang: string,
  ) {
    const existing = await findConflictingPlantSlug(slug, productId, tx);

    if (existing) {
      throw new CustomException({
        message: this.i18n.t('message.error.slugTaken', { lang }),
        statusCode: HttpStatus.CONFLICT,
        errorCode: ErrorCode.DUPLICATE_ENTRY,
      });
    }
  }

  private validateVariantSkusInPayload(
    variants: UpdatePlantDto['variants'],
    lang: string,
  ) {
    const skus = variants.map((v) => v.sku).filter(Boolean);
    const uniqueSkus = new Set(skus);
    if (skus.length !== uniqueSkus.size) {
      throw new CustomException({
        message: this.i18n.t('message.error.duplicateSkuInVariants', { lang }),
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: ErrorCode.VALIDATION_ERROR,
      });
    }
  }

  private async validateSkusGlobally(
    variants: UpdatePlantDto['variants'],
    tx: DrizzleTx,
    lang: string,
  ) {
    for (const variant of variants) {
      if (!variant.sku) continue;

      const existing = await findConflictingVariantSku(
        variant.sku,
        this.isServerVariantId(variant.id) ? variant.id : undefined,
        tx,
      );

      if (existing) {
        throw new CustomException({
          message: this.i18n.t('message.error.skuTaken', { lang }),
          statusCode: HttpStatus.CONFLICT,
          errorCode: ErrorCode.DUPLICATE_ENTRY,
        });
      }
    }
  }
}
