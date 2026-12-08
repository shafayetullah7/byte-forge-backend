import { and, count, eq, inArray, gte, lte, desc } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  inventoryMovementsTable,
  inventoryTable,
  productVariantsTable,
} from '@/_db/drizzle/schema';
import type { MovementFilterParams } from './inventory.repository.types';

export async function readInventoryForVariants(
  db: DrizzleService,
  shopId: string,
  variantIds: string[],
) {
  if (variantIds.length === 0) return [];
  return db.client
    .select()
    .from(inventoryTable)
    .where(
      and(
        eq(inventoryTable.shopId, shopId),
        inArray(inventoryTable.variantId, variantIds),
      ),
    )
    .execute();
}

/** Existing set-based inventory/catalog read model; foreign join tracked in Phase 6. */
export async function readProductInventoryRecords(
  db: DrizzleService,
  shopId: string,
  productId: string,
  variantId?: string,
) {
  const inventoryRecords = await db.client
    .select()
    .from(inventoryTable)
    .innerJoin(
      productVariantsTable,
      eq(inventoryTable.variantId, productVariantsTable.id),
    )
    .where(
      and(
        eq(productVariantsTable.productId, productId),
        eq(inventoryTable.shopId, shopId),
        variantId ? eq(productVariantsTable.id, variantId) : undefined,
      ),
    )
    .execute();
  return inventoryRecords;
}

export async function readInventoryMovementPage(
  db: DrizzleService,
  shopId: string,
  inventoryIds: string[],
  filters: MovementFilterParams,
  page: number,
  limit: number,
) {
  if (inventoryIds.length === 0) return { total: 0, movements: [] };

  // Build where conditions
  const conditions = [
    eq(inventoryMovementsTable.shopId, shopId),
    inArray(inventoryMovementsTable.inventoryId, inventoryIds),
  ];

  if (filters.movementType) {
    conditions.push(
      eq(inventoryMovementsTable.movementType, filters.movementType),
    );
  }

  if (filters.startDate) {
    conditions.push(
      gte(inventoryMovementsTable.createdAt, new Date(filters.startDate)),
    );
  }

  if (filters.endDate) {
    conditions.push(
      lte(inventoryMovementsTable.createdAt, new Date(filters.endDate)),
    );
  }

  const whereClause = and(...conditions);

  // Get total count
  const countResult = await db.client
    .select({ count: count() })
    .from(inventoryMovementsTable)
    .where(whereClause)
    .execute();

  const total = countResult[0]?.count ?? 0;

  // Get paginated movements
  const movements = await db.client
    .select()
    .from(inventoryMovementsTable)
    .where(whereClause)
    .orderBy(
      desc(inventoryMovementsTable.createdAt),
      desc(inventoryMovementsTable.id),
    )
    .limit(limit)
    .offset((page - 1) * limit)
    .execute();
  return { total, movements };
}
