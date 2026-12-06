import { and, count, eq, inArray, like, ne } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ProductStatusEnum, type TProductStatus } from '@/_db/drizzle/enum';
import type { TStockStatus } from '@/_db/drizzle/enum/stock-status.enum';
import {
  plantDetailsTable,
  plantDetailsTagsTable,
  productsTable,
  productTranslationsTable,
  productVariantsTable,
} from '@/_db/drizzle/schema';
import type { DrizzleTx } from '@/libs/db/types';

export async function countPlantDrafts(shopId: string, tx: DrizzleTx) {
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
  return total;
}

export function findProductBySlug(slug: string, tx: DrizzleTx) {
  return tx.query.productsTable.findFirst({
    where: eq(productsTable.slug, slug),
  });
}

export function findProductSlugsByPrefix(base: string, tx: DrizzleTx) {
  return tx.query.productsTable.findMany({
    where: like(productsTable.slug, `${base}%`),
    columns: { slug: true },
  });
}

export function findPlantForShop(
  plantId: string,
  shopId: string,
  tx: DrizzleTx,
) {
  return tx.query.productsTable.findFirst({
    where: and(
      eq(productsTable.id, plantId),
      eq(productsTable.shopId, shopId),
      eq(productsTable.productType, 'plant'),
    ),
  });
}

export async function archivePlant(plantId: string, tx: DrizzleTx) {
  const [updated] = await tx
    .update(productsTable)
    .set({ status: ProductStatusEnum.ARCHIVED })
    .where(eq(productsTable.id, plantId))
    .returning({ id: productsTable.id, status: productsTable.status });
  return updated;
}

export async function setPlantStatus(
  plantId: string,
  status: TProductStatus,
  tx: DrizzleTx,
): Promise<void> {
  await tx
    .update(productsTable)
    .set({ status })
    .where(eq(productsTable.id, plantId));
}

export function findEnglishProductTranslation(
  productId: string,
  tx: DrizzleTx,
) {
  return tx.query.productTranslationsTable.findFirst({
    where: and(
      eq(productTranslationsTable.productId, productId),
      eq(productTranslationsTable.locale, 'en'),
    ),
  });
}

export function findPlantDetails(productId: string, tx: DrizzleTx) {
  return tx.query.plantDetailsTable.findFirst({
    where: eq(plantDetailsTable.productId, productId),
  });
}

export function findActiveProductVariants(productId: string, tx: DrizzleTx) {
  return tx.query.productVariantsTable.findMany({
    where: and(
      eq(productVariantsTable.productId, productId),
      eq(productVariantsTable.isActive, true),
    ),
  });
}

export async function updateVariantStockProjection(
  db: DrizzleService,
  variantId: string,
  snapshot: { availableQuantity: number; stockStatus: TStockStatus },
  tx: DrizzleTx,
): Promise<void> {
  const executor = db.getExecutor(tx);
  await executor
    .update(productVariantsTable)
    .set({
      availableQuantity: snapshot.availableQuantity,
      stockStatus: snapshot.stockStatus,
      updatedAt: new Date(),
    })
    .where(eq(productVariantsTable.id, variantId))
    .execute();
}

export async function lockPlantRecord(
  plantId: string,
  shopId: string,
  tx: DrizzleTx,
): Promise<void> {
  await tx
    .select({ id: productsTable.id })
    .from(productsTable)
    .where(
      and(eq(productsTable.id, plantId), eq(productsTable.shopId, shopId)),
    )
    .for('update');
}

export async function updatePlantRecord(
  plantId: string,
  payload: { slug: string; thumbnailId: string | null; status: TProductStatus },
  tx: DrizzleTx,
): Promise<void> {
  await tx
    .update(productsTable)
    .set(payload)
    .where(eq(productsTable.id, plantId));
}

export function findPlantVariants(productId: string, tx: DrizzleTx) {
  return tx.query.productVariantsTable.findMany({
    where: eq(productVariantsTable.productId, productId),
  });
}

export async function deactivatePlantVariant(variantId: string, tx: DrizzleTx) {
  await tx
    .update(productVariantsTable)
    .set({ isActive: false })
    .where(eq(productVariantsTable.id, variantId));
}

export async function deletePlantVariant(variantId: string, tx: DrizzleTx) {
  await tx
    .delete(productVariantsTable)
    .where(eq(productVariantsTable.id, variantId));
}

export async function findPlantTagIds(plantDetailsId: string, tx: DrizzleTx) {
  const rows = await tx.query.plantDetailsTagsTable.findMany({
    where: eq(plantDetailsTagsTable.plantId, plantDetailsId),
  });
  return rows.map((row) => row.tagId);
}

export async function deletePlantTags(
  plantDetailsId: string,
  tagIds: string[],
  tx: DrizzleTx,
) {
  await tx
    .delete(plantDetailsTagsTable)
    .where(
      and(
        eq(plantDetailsTagsTable.plantId, plantDetailsId),
        inArray(plantDetailsTagsTable.tagId, tagIds),
      ),
    );
}

export async function insertPlantTags(
  plantDetailsId: string,
  tagIds: string[],
  tx: DrizzleTx,
) {
  await tx.insert(plantDetailsTagsTable).values(
    tagIds.map((tagId) => ({ plantId: plantDetailsId, tagId })),
  );
}

export function findConflictingPlantSlug(
  slug: string,
  productId: string,
  tx: DrizzleTx,
) {
  return tx.query.productsTable.findFirst({
    where: and(eq(productsTable.slug, slug), ne(productsTable.id, productId)),
  });
}

export function findConflictingVariantSku(
  sku: string,
  variantId: string | undefined,
  tx: DrizzleTx,
) {
  const conditions = [eq(productVariantsTable.sku, sku)];
  if (variantId) conditions.push(ne(productVariantsTable.id, variantId));
  return tx.query.productVariantsTable.findFirst({
    where: and(...conditions),
  });
}
