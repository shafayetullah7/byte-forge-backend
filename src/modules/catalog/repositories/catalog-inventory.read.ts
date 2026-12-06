import { and, eq } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { productVariantsTable, productsTable } from '@/_db/drizzle/schema';

export async function findOwnedInventoryProduct(
  db: DrizzleService,
  shopId: string,
  productId: string,
) {
  const [product] = await db.client
    .select({
      id: productsTable.id,
      slug: productsTable.slug,
    })
    .from(productsTable)
    .where(
      and(
        eq(productsTable.shopId, shopId),
        eq(productsTable.id, productId),
      ),
    )
    .limit(1)
    .execute();
  return product;
}

export async function findOwnedInventoryVariant(
  db: DrizzleService,
  shopId: string,
  productId: string,
  variantId: string,
) {
  const [variantRecord] = await db.client
    .select({
      variantId: productVariantsTable.id,
      variantSku: productVariantsTable.sku,
      productId: productsTable.id,
      shopId: productsTable.shopId,
    })
    .from(productVariantsTable)
    .innerJoin(
      productsTable,
      eq(productVariantsTable.productId, productsTable.id),
    )
    .where(
      and(
        eq(productsTable.shopId, shopId),
        eq(productsTable.id, productId),
        eq(productVariantsTable.id, variantId),
      ),
    )
    .limit(1)
    .execute();
  return variantRecord;
}

export async function listProductInventoryVariants(
  db: DrizzleService,
  productId: string,
) {
  const variants = await db.client
    .select()
    .from(productVariantsTable)
    .where(eq(productVariantsTable.productId, productId))
    .orderBy(productVariantsTable.displayOrder)
    .execute();
  return variants;
}
