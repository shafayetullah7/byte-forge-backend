import type { DrizzleTx } from '@/libs/db/types';
import type { CreatePlantDto } from '../../controllers/dto/create-plant.dto';
import {
  productsTable,
  productTranslationsTable,
  plantDetailsTable,
  plantDetailsTranslationsTable,
  plantDetailsTagsTable,
  plantCareInstructionsTable,
  plantCareTranslationsTable,
  productVariantsTable,
  plantVariantAttributesTable,
  productMediaTable,
  productVariantTranslationsTable,
  TNewProduct,
  TNewProductVariant,
  TNewPlantVariantAttributes,
  TNewProductMedia,
  TNewPlantDetailsTags,
  TNewProductVariantTranslation,
} from '@/_db/drizzle/schema';
import {
  mapCareInstructions,
  mapPlantDetails,
  mapPlantDetailsTranslation,
  mapProductTranslations,
  mapThumbnailMedia,
  mapVariantAttributes,
  mapVariantMedia,
  mapVariantTranslations,
} from '../utils/plant-write-payloads';
import { orderInsertedVariants } from './order-inserted-variants';

export async function createProductRecord(payload: TNewProduct, tx: DrizzleTx) {
  const [product] = await tx
    .insert(productsTable)
    .values(payload)
    .returning();
  return product;
}

export async function createProductTranslations(
  productId: string,
  translations: CreatePlantDto['translations'],
  tx: DrizzleTx,
) {
  const payloads = mapProductTranslations(productId, translations);

  await tx.insert(productTranslationsTable).values(payloads);
}

export async function createPlantDetails(
  productId: string,
  details: CreatePlantDto['plantDetails'],
  tx: DrizzleTx,
) {
  const payload = { productId, ...mapPlantDetails(details) };

  const [plantDetails] = await tx
    .insert(plantDetailsTable)
    .values(payload)
    .returning();
  return plantDetails;
}

export async function createPlantDetailsTranslations(
  plantDetailsId: string,
  bnDetails: CreatePlantDto['plantDetails']['translations']['bn'],
  tx: DrizzleTx,
) {
  const payload = mapPlantDetailsTranslation(plantDetailsId, bnDetails);

  await tx.insert(plantDetailsTranslationsTable).values(payload);
}

export async function createCareInstructions(
  productId: string,
  instructions: NonNullable<CreatePlantDto['careGuide']>['en'],
  tx: DrizzleTx,
) {
  const payload = { productId, ...mapCareInstructions(instructions) };

  const [care] = await tx
    .insert(plantCareInstructionsTable)
    .values(payload)
    .returning();
  return care;
}

export async function createCareTranslation(
  careId: string,
  bnCare: NonNullable<CreatePlantDto['careGuide']>['bn'],
  tx: DrizzleTx,
) {
  const payload = {
    careId,
    locale: 'bn' as const,
    ...mapCareInstructions(bnCare),
  };

  await tx.insert(plantCareTranslationsTable).values(payload);
}

export async function createVariants(
  productId: string,
  variants: CreatePlantDto['variants'],
  tx: DrizzleTx,
) {
  const variantPayloads: TNewProductVariant[] = variants.map((v, index) => ({
    productId,
    sku: v.sku || null,
    price: v.price.toString(),
    displayOrder: index,
    isBase: v.isBase ?? false,
    isActive: v.isActive ?? true,
  }));

  const insertedVariants = await tx
    .insert(productVariantsTable)
    .values(variantPayloads)
    .returning();
  const createdVariants = orderInsertedVariants(
    insertedVariants,
    variants.length,
  );

  const attrPayloads: TNewPlantVariantAttributes[] = [];

  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i];
    const createdVariant = createdVariants[i];

    if (variant.plantAttributes) {
      attrPayloads.push(
        mapVariantAttributes(createdVariant.id, variant.plantAttributes),
      );
    }
  }

  if (attrPayloads.length > 0) {
    await tx.insert(plantVariantAttributesTable).values(attrPayloads);
  }

  return createdVariants;
}

export async function createProductMedia(
  productId: string,
  variants: Awaited<ReturnType<typeof createVariants>>,
  dto: CreatePlantDto,
  tx: DrizzleTx,
) {
  const mediaPayloads: TNewProductMedia[] = [];

  mediaPayloads.push(mapThumbnailMedia(productId, dto.thumbnailId));

  variants.forEach((variant, variantIndex) => {
    const variantDto = dto.variants[variantIndex];
    mediaPayloads.push(
      ...mapVariantMedia(productId, variant.id, variantDto.mediaIds),
    );
  });

  if (mediaPayloads.length > 0) {
    await tx.insert(productMediaTable).values(mediaPayloads);
  }
}

export async function createVariantTranslations(
  variants: Awaited<ReturnType<typeof createVariants>>,
  dto: CreatePlantDto,
  tx: DrizzleTx,
) {
  const payloads: TNewProductVariantTranslation[] = [];

  for (let i = 0; i < variants.length; i++) {
    payloads.push(
      ...mapVariantTranslations(variants[i].id, dto.variants[i].translations),
    );
  }

  if (payloads.length > 0) {
    await tx.insert(productVariantTranslationsTable).values(payloads);
  }
}

export async function createPlantDetailTags(
  plantDetailsId: string,
  tagIds: string[],
  tx: DrizzleTx,
) {
  const payloads: TNewPlantDetailsTags[] = tagIds.map((tagId) => ({
    plantId: plantDetailsId,
    tagId,
  }));

  await tx.insert(plantDetailsTagsTable).values(payloads);
}
