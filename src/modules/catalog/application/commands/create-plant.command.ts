import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import { assertPlantPublishEntitlement } from '../utils/assert-plant-publish-entitlement';
import { Injectable, HttpStatus } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { DrizzleTx } from '@/libs/db/types';
import { MediaRepository } from '@/modules/media/repositories/media.repository';
import { CategoryRepository } from '@/modules/catalog/repositories';
import { TagRepository } from '@/modules/catalog/repositories';
import { I18nService } from 'nestjs-i18n';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { CreatePlantDto } from '../../controllers/dto/create-plant.dto';
import { ProductStatusEnum, TProductStatus } from '@/_db/drizzle/enum';
import { InventoryCommandService } from '@/modules/inventory/application/commands/inventory.command';
import { productsTable } from '@/_db/drizzle/schema';
import { and, count, eq, like } from 'drizzle-orm';
import { ShopQueryService } from '@/modules/shop/application/queries';
import { PRE_VERIFICATION_DRAFT_CAP } from '../../catalog.constants';
import { PlantPublishValidator } from '../plant-publish.validator';
import {
  collectPlantMediaIds,
  validatePlantCategory,
  validatePlantMediaDuplicates,
  validatePlantMediaOwnership,
  validatePlantTags,
} from '../utils/plant-input-validation';
import {
  createProductRecord,
  createProductTranslations,
  createPlantDetails,
  createPlantDetailsTranslations,
  createCareInstructions,
  createCareTranslation,
  createVariants,
  createProductMedia,
  createVariantTranslations,
  createPlantDetailTags,
} from '../../repositories/plant-create.persistence';

@Injectable()
export class CreatePlantCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly mediaRepository: MediaRepository,
    private readonly categoryRepository: CategoryRepository,
    private readonly tagRepository: TagRepository,
    private readonly inventoryCommands: InventoryCommandService,
    private readonly shopQueryService: ShopQueryService,
    private readonly i18n: I18nService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
    private readonly plantPublishValidator: PlantPublishValidator,
  ) {}

  async execute(
    shopId: string,
    userId: string,
    dto: CreatePlantDto,
    lang: string,
  ) {
    const targetStatus = (dto.status ||
      ProductStatusEnum.DRAFT) as TProductStatus;

    return this.db.transaction(async (tx) => {
      const shop = await this.shopQueryService.getShopById(shopId, {
        tx,
        lock: true,
      });
      if (!shop || shop.ownerId !== userId) {
        throw new CustomException({
          message: this.i18n.t('message.error.shopNotFound', { lang }),
          statusCode: HttpStatus.NOT_FOUND,
          errorCode: ErrorCode.NOT_FOUND,
        });
      }
      if (targetStatus === ProductStatusEnum.ACTIVE) {
        await assertPlantPublishEntitlement(
          this.checkSellerSubscription,
          this.i18n,
          shopId,
          tx,
          lang,
        );
      }

      // === 1. Validate media duplicates FIRST (fail fast) ===
      validatePlantMediaDuplicates(
        collectPlantMediaIds(dto),
        this.i18n,
        lang,
        'create',
      );

      // === 2. Pre-verification draft cap (trust gate; independent of subscription) ===
      await this.assertPreVerificationDraftCap(
        shopId,
        shop.isVerified,
        targetStatus,
        tx,
        lang,
      );

      // === 3. Collect and validate ALL media IDs ===
      const allMediaIds = collectPlantMediaIds(dto);
      await validatePlantMediaOwnership(
        this.mediaRepository,
        this.i18n,
        allMediaIds,
        userId,
        tx,
        lang,
        'create',
      );

      // === 4. Validate variant SKUs ===
      this.validateVariantSkus(dto.variants, lang);

      // === 5. Run independent validations in parallel ===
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
              'create',
            )
          : Promise.resolve(),
      ]);

      // === 6. Resolve slug (validate or generate) ===
      const slug = dto.slug
        ? await this.validateAndReturnSlug(dto.slug, tx, lang)
        : await this.generateUniqueSlug(
            dto.translations.find((t) => t.locale === 'en')?.name || 'plant',
            tx,
          );

      // === 7. Create product ===
      const product = await createProductRecord(
        {
          shopId,
          productType: 'plant',
          slug,
          thumbnailId: dto.thumbnailId,
          status: targetStatus,
        },
        tx,
      );

      // === 8. Create product translations (BATCH) ===
      if (dto.translations && dto.translations.length > 0) {
        await createProductTranslations(product.id, dto.translations, tx);
      }

      // === 9. Create plant details (EN + Shared) ===
      const plantDetails = await createPlantDetails(
        product.id,
        dto.plantDetails,
        tx,
      );

      // === 10. Create plant details translations ===
      await createPlantDetailsTranslations(
        plantDetails.id,
        dto.plantDetails.translations.bn,
        tx,
      );

      // === 11. Create care instructions ===
      if (dto.careGuide?.en || dto.careGuide?.bn) {
        const care = await createCareInstructions(
          product.id,
          dto.careGuide.en ?? {},
          tx,
        );

        if (dto.careGuide.bn) {
          await createCareTranslation(care.id, dto.careGuide.bn, tx);
        }
      }

      // === 12. Create variants (BATCH) ===
      const variants = await createVariants(product.id, dto.variants, tx);

      // === 12.25. Seed inventory records for variants ===
      await this.seedInitialInventory(
        shopId,
        userId,
        variants,
        dto.variants,
        tx,
      );

      // === 12.5. Create variant translations (BATCH) ===
      await createVariantTranslations(variants, dto, tx);

      // === 13. Create product media (BATCH - single insert) ===
      await createProductMedia(product.id, variants, dto, tx);

      // === 14. Create plant detail tags (BATCH) ===
      if (dto.plantDetails.tagIds && dto.plantDetails.tagIds.length > 0) {
        await createPlantDetailTags(
          plantDetails.id,
          dto.plantDetails.tagIds,
          tx,
        );
      }

      // === 15. Increment media usage counts (BATCH - single update) ===
      await this.mediaRepository.incrementMediaUsage(allMediaIds, tx);

      // === 16. Increment category usage count ===
      await this.categoryRepository.incrementUsageCount(
        dto.plantDetails.categoryId,
        1,
        tx,
      );

      // === 17. Increment tag usage counts (BATCH) ===
      if (dto.plantDetails.tagIds && dto.plantDetails.tagIds.length > 0) {
        await this.tagRepository.incrementUsageCountBatch(
          dto.plantDetails.tagIds,
          1,
          tx,
        );
      }

      if (targetStatus === ProductStatusEnum.ACTIVE) {
        await this.plantPublishValidator.assertPublishReady(
          product.id,
          dto.thumbnailId,
          tx,
          lang,
        );
      }

      // === 18. Return product ID (controller can fetch complete data if needed) ===
      return { id: product.id };
    });
  }

  // === Validation Methods ===

  private async assertPreVerificationDraftCap(
    shopId: string,
    isVerified: boolean,
    targetStatus: TProductStatus,
    tx: DrizzleTx,
    lang: string,
  ) {
    if (targetStatus !== ProductStatusEnum.DRAFT) {
      return;
    }

    if (!isVerified) {
      const [{ total }] = await tx
        .select({ total: count() })
        .from(productsTable)
        .where(
          and(
            eq(productsTable.shopId, shopId),
            eq(productsTable.productType, 'plant'),
            eq(productsTable.status, ProductStatusEnum.DRAFT),
          ),
        );

      if (total >= PRE_VERIFICATION_DRAFT_CAP) {
        throw new CustomException({
          message: this.i18n.t('message.error.preVerificationDraftCapReached', {
            lang,
          }),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.QUOTA_EXCEEDED,
        });
      }
    }
  }

  private async validateAndReturnSlug(
    slug: string,
    tx: DrizzleTx,
    lang: string,
  ): Promise<string> {
    const existing = await tx.query.productsTable.findFirst({
      where: eq(productsTable.slug, slug),
    });

    if (existing) {
      throw new CustomException({
        message: this.i18n.t('message.error.slugTaken', { lang }),
        statusCode: HttpStatus.CONFLICT,
        errorCode: ErrorCode.DUPLICATE_ENTRY,
      });
    }

    return slug;
  }

  private validateVariantSkus(
    variants: CreatePlantDto['variants'],
    lang: string,
  ) {
    const skus = variants.map((v) => v.sku).filter(Boolean);
    const uniqueSkus = new Set(skus);

    if (skus.length !== uniqueSkus.size) {
      throw new CustomException({
        message: this.i18n.t('message.error.duplicateSkuInVariants', { lang }),
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: ErrorCode.VALIDATION_ERROR,
        validationErrors: [
          {
            field: 'variants.sku',
            message: this.i18n.t('message.error.duplicateSkuInVariants', {
              lang,
            }),
          },
        ],
      });
    }
  }

  private async generateUniqueSlug(
    baseName: string,
    tx: DrizzleTx,
  ): Promise<string> {
    const base = this.generateSlug(baseName);

    const existing = await tx.query.productsTable.findMany({
      where: like(productsTable.slug, `${base}%`),
      columns: { slug: true },
    });

    if (existing.length === 0) return base;

    const existingSlugs = new Set(existing.map((r) => r.slug));
    if (!existingSlugs.has(base)) return base;

    let counter = 2;
    while (existingSlugs.has(`${base}-${counter}`)) counter++;
    return `${base}-${counter}`;
  }

  private async seedInitialInventory(
    shopId: string,
    userId: string,
    createdVariants: Awaited<ReturnType<typeof createVariants>>,
    variantDtos: CreatePlantDto['variants'],
    tx: DrizzleTx,
  ) {
    for (let i = 0; i < createdVariants.length; i++) {
      const variant = createdVariants[i];
      const dto = variantDtos[i];

      await this.inventoryCommands.seedVariantStock(
        {
          variantId: variant.id,
          shopId,
          userId,
          quantity: dto.inventoryCount ?? 0,
          lowStockThreshold: dto.lowStockThreshold ?? 5,
          trackInventory: dto.trackInventory ?? true,
          referenceType: 'plant_create',
          referenceId: variant.id,
          reason: 'Initial stock on plant creation',
        },
        tx,
      );
    }
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
