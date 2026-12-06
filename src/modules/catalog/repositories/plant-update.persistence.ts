import type { DrizzleTx } from '@/libs/db/types';
import type { UpdatePlantDto } from '../controllers/dto/update-plant.dto';
import { and, eq, isNull } from 'drizzle-orm';
import {
  productTranslationsTable,
  plantDetailsTable,
  plantDetailsTranslationsTable,
  plantCareInstructionsTable,
  plantCareTranslationsTable,
  productVariantsTable,
  plantVariantAttributesTable,
  productMediaTable,
  productVariantTranslationsTable,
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
} from './plant-write-payloads';

export async function updateExistingVariant(
  productId: string,
  variantId: string,
  variantDto: UpdatePlantDto['variants'][number],
  displayOrder: number,
  tx: DrizzleTx,
) {
  await tx
    .update(productVariantsTable)
    .set({
      sku: variantDto.sku || null,
      price: variantDto.price.toString(),
      displayOrder,
      isBase: variantDto.isBase ?? false,
      isActive: variantDto.isActive ?? true,
    })
    .where(
      and(
        eq(productVariantsTable.id, variantId),
        eq(productVariantsTable.productId, productId),
      ),
    );

  const attrs = variantDto.plantAttributes;
  const existingAttrs = await tx.query.plantVariantAttributesTable.findFirst({
    where: eq(plantVariantAttributesTable.variantId, variantId),
  });

  const attrPayload = mapVariantAttributes(variantId, attrs);

  if (existingAttrs) {
    await tx
      .update(plantVariantAttributesTable)
      .set(attrPayload)
      .where(eq(plantVariantAttributesTable.variantId, variantId));
  } else if (attrs) {
    await tx.insert(plantVariantAttributesTable).values(attrPayload);
  }

  await tx
    .delete(productVariantTranslationsTable)
    .where(eq(productVariantTranslationsTable.variantId, variantId));

  const translationPayloads = mapVariantTranslations(
    variantId,
    variantDto.translations,
  );
  if (translationPayloads.length > 0) {
    await tx
      .insert(productVariantTranslationsTable)
      .values(translationPayloads);
  }

  await tx
    .delete(productMediaTable)
    .where(
      and(
        eq(productMediaTable.productId, productId),
        eq(productMediaTable.variantId, variantId),
      ),
    );

  if (variantDto.mediaIds && variantDto.mediaIds.length > 0) {
    const mediaPayloads = mapVariantMedia(
      productId,
      variantId,
      variantDto.mediaIds,
    );
    await tx.insert(productMediaTable).values(mediaPayloads);
  }
}

export async function syncThumbnailMedia(
  productId: string,
  thumbnailId: string,
  tx: DrizzleTx,
) {
  const existingThumb = await tx.query.productMediaTable.findFirst({
    where: and(
      eq(productMediaTable.productId, productId),
      isNull(productMediaTable.variantId),
      eq(productMediaTable.displayOrder, -1),
    ),
  });

  if (existingThumb?.mediaId === thumbnailId) return;

  if (existingThumb) {
    await tx
      .delete(productMediaTable)
      .where(eq(productMediaTable.id, existingThumb.id));
  }

  await tx
    .insert(productMediaTable)
    .values(mapThumbnailMedia(productId, thumbnailId));
}

export async function getProductMediaIds(
  productId: string,
  tx: DrizzleTx,
): Promise<string[]> {
  const rows = await tx.query.productMediaTable.findMany({
    where: eq(productMediaTable.productId, productId),
    columns: { mediaId: true },
  });
  return rows.map((r) => r.mediaId);
}

export async function replaceProductTranslations(
  productId: string,
  translations: UpdatePlantDto['translations'],
  tx: DrizzleTx,
) {
  await tx
    .delete(productTranslationsTable)
    .where(eq(productTranslationsTable.productId, productId));

  const payloads = mapProductTranslations(productId, translations);

  await tx.insert(productTranslationsTable).values(payloads);
}

export async function updatePlantDetails(
  productId: string,
  plantDetailsId: string | undefined,
  details: UpdatePlantDto['plantDetails'],
  tx: DrizzleTx,
): Promise<string> {
  const payload = mapPlantDetails(details);

  let resolvedId = plantDetailsId;
  if (plantDetailsId) {
    await tx
      .update(plantDetailsTable)
      .set(payload)
      .where(eq(plantDetailsTable.id, plantDetailsId));
  } else {
    const [created] = await tx
      .insert(plantDetailsTable)
      .values({ productId, ...payload })
      .returning({ id: plantDetailsTable.id });
    resolvedId = created.id;
  }

  await tx
    .delete(plantDetailsTranslationsTable)
    .where(
      and(
        eq(plantDetailsTranslationsTable.plantId, resolvedId!),
        eq(plantDetailsTranslationsTable.locale, 'bn'),
      ),
    );

  const bnPayload = mapPlantDetailsTranslation(
    resolvedId!,
    details.translations.bn,
  );
  await tx.insert(plantDetailsTranslationsTable).values(bnPayload);

  return resolvedId!;
}

export async function upsertCareGuide(
  productId: string,
  careGuide: UpdatePlantDto['careGuide'],
  tx: DrizzleTx,
) {
  if (!careGuide) return;

  let care = await tx.query.plantCareInstructionsTable.findFirst({
    where: eq(plantCareInstructionsTable.productId, productId),
  });

  const en = careGuide.en;
  if (en) {
    const carePayload = mapCareInstructions(en);

    if (care) {
      await tx
        .update(plantCareInstructionsTable)
        .set(carePayload)
        .where(eq(plantCareInstructionsTable.id, care.id));
    } else {
      const [created] = await tx
        .insert(plantCareInstructionsTable)
        .values({ productId, ...carePayload })
        .returning();
      care = created;
    }
  }

  if (!care) return;

  const bn = careGuide.bn;
  if (bn) {
    await tx
      .delete(plantCareTranslationsTable)
      .where(
        and(
          eq(plantCareTranslationsTable.careId, care.id),
          eq(plantCareTranslationsTable.locale, 'bn'),
        ),
      );

    const bnPayload = {
      careId: care.id,
      locale: 'bn' as const,
      ...mapCareInstructions(bn),
    };
    await tx.insert(plantCareTranslationsTable).values(bnPayload);
  }
}

export async function insertPlantVariant(
  productId: string,
  variantDto: UpdatePlantDto['variants'][number],
  displayOrder: number,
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

  return created;
}
