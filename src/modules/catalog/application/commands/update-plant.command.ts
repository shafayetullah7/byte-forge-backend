import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import { assertPlantPublishEntitlement } from '../utils/assert-plant-publish-entitlement';
import { Injectable, HttpStatus } from '@nestjs/common';
import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { DrizzleTx } from '@/libs/db/types';
import { MediaRepository } from '@/modules/media/repositories/media.repository';
import { CategoryRepository } from '@/modules/catalog/repositories';
import { TagRepository } from '@/modules/catalog/repositories';
import { InventoryCommandService } from '@/modules/inventory/application/commands/inventory.command';
import { I18nService } from 'nestjs-i18n';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { UpdatePlantDto } from '../../controllers/dto/update-plant.dto';
import { ProductStatusEnum, TProductStatus } from '@/_db/drizzle/enum';
import {
  productsTable,
  plantDetailsTable,
  plantDetailsTagsTable,
  productVariantsTable,
  plantVariantAttributesTable,
  productMediaTable,
  productVariantTranslationsTable,
  orderItemsTable,
  TNewPlantDetailsTags,
} from '@/_db/drizzle/schema';
import { PlantPublishValidator } from '../plant-publish.validator';
import {
  collectPlantMediaIds,
  validatePlantCategory,
  validatePlantMediaDuplicates,
  validatePlantMediaOwnership,
  validatePlantTags,
} from '../utils/plant-input-validation';
import {
  mapVariantAttributes,
  mapVariantMedia,
  mapVariantTranslations,
} from '../../repositories/plant-write-payloads';
import {
  updateExistingVariant,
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
    private readonly mediaRepository: MediaRepository,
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
      await tx
        .select({ id: productsTable.id })
        .from(productsTable)
        .where(
          and(eq(productsTable.id, plantId), eq(productsTable.shopId, shopId)),
        )
        .for('update');
      const product = await tx.query.productsTable.findFirst({
        where: and(
          eq(productsTable.id, plantId),
          eq(productsTable.shopId, shopId),
          eq(productsTable.productType, 'plant'),
        ),
      });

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
        this.mediaRepository,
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
      const plantDetailsRow = await tx.query.plantDetailsTable.findFirst({
        where: eq(plantDetailsTable.productId, plantId),
      });
      const previousCategoryId = plantDetailsRow?.categoryId ?? null;
      const previousTagIds = plantDetailsRow
        ? (
            await tx.query.plantDetailsTagsTable.findMany({
              where: eq(plantDetailsTagsTable.plantId, plantDetailsRow.id),
            })
          ).map((t) => t.tagId)
        : [];

      await tx
        .update(productsTable)
        .set({
          slug: resolvedSlug,
          thumbnailId: resolvedThumbnailId,
          status: nextStatus,
        })
        .where(eq(productsTable.id, plantId));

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
    const existingVariants = await tx.query.productVariantsTable.findMany({
      where: eq(productVariantsTable.productId, productId),
    });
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
        await tx
          .update(productVariantsTable)
          .set({ isActive: false })
          .where(eq(productVariantsTable.id, existing.id));
      } else {
        await tx
          .delete(productVariantsTable)
          .where(eq(productVariantsTable.id, existing.id));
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
    const [created] = await tx
      .insert(productVariantsTable)
      .values({
        productId,
        sku: variantDto.sku || null,
        price: variantDto.price.toString(),
        displayOrder,
        isBase: variantDto.isBase ?? false,
        isActive: variantDto.isActive ?? true,
      })
      .returning();

    if (variantDto.plantAttributes) {
      await tx
        .insert(plantVariantAttributesTable)
        .values(mapVariantAttributes(created.id, variantDto.plantAttributes));
    }

    const translationPayloads = mapVariantTranslations(
      created.id,
      variantDto.translations,
    );
    if (translationPayloads.length > 0) {
      await tx
        .insert(productVariantTranslationsTable)
        .values(translationPayloads);
    }

    if (variantDto.mediaIds && variantDto.mediaIds.length > 0) {
      await tx
        .insert(productMediaTable)
        .values(mapVariantMedia(productId, created.id, variantDto.mediaIds));
    }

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
      await this.mediaRepository.decrementMediaUsage(toDecrement, tx);
    }
    if (toIncrement.length > 0) {
      await this.mediaRepository.incrementMediaUsage(toIncrement, tx);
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
      await tx
        .delete(plantDetailsTagsTable)
        .where(
          and(
            eq(plantDetailsTagsTable.plantId, plantDetailsId),
            inArray(plantDetailsTagsTable.tagId, toRemove),
          ),
        );
      for (const tagId of toRemove) {
        await this.tagRepository.decrementUsageCount(tagId, 1, tx);
      }
    }

    if (toAdd.length > 0) {
      const payloads: TNewPlantDetailsTags[] = toAdd.map((tagId) => ({
        plantId: plantDetailsId,
        tagId,
      }));
      await tx.insert(plantDetailsTagsTable).values(payloads);
      await this.tagRepository.incrementUsageCountBatch(toAdd, 1, tx);
    }
  }

  private async validateSlugGlobally(
    slug: string,
    productId: string,
    tx: DrizzleTx,
    lang: string,
  ) {
    const existing = await tx.query.productsTable.findFirst({
      where: and(eq(productsTable.slug, slug), ne(productsTable.id, productId)),
    });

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

      const conditions = [eq(productVariantsTable.sku, variant.sku)];
      if (this.isServerVariantId(variant.id)) {
        conditions.push(ne(productVariantsTable.id, variant.id));
      }

      const existing = await tx.query.productVariantsTable.findFirst({
        where: and(...conditions),
      });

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
