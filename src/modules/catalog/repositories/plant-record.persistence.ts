import { and, count, eq, like } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ProductStatusEnum, type TProductStatus } from '@/_db/drizzle/enum';
import type { TStockStatus } from '@/_db/drizzle/enum/stock-status.enum';
import {
  plantDetailsTable,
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
