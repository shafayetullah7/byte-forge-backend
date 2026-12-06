import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { wishlistItemsTable, wishlistsTable } from '@/_db/drizzle/schema/cart';
import { productVariantsTable } from '@/_db/drizzle/schema';
import { ProductStatusEnum } from '@/_db/drizzle/enum';
import type { DrizzleTx } from '@/libs/db/types';

@Injectable()
export class WishlistRepository {
  constructor(private readonly db: DrizzleService) {}

  private async findWishlist(userId: string, tx?: DrizzleTx) {
    const executor = this.db.getExecutor(tx);
    const query = executor
      .select()
      .from(wishlistsTable)
      .where(eq(wishlistsTable.userId, userId));
    const [wishlist] = await (tx ? query.for('update') : query);
    return wishlist;
  }

  private async getOrCreateWishlist(userId: string, tx: DrizzleTx) {
    const existing = await this.findWishlist(userId, tx);
    if (existing) return existing;

    const [created] = await tx
      .insert(wishlistsTable)
      .values({ userId })
      .onConflictDoNothing({ target: wishlistsTable.userId })
      .returning();

    return created ?? (await this.findWishlist(userId, tx));
  }

  async listItems(userId: string) {
    return this.db.client.query.wishlistItemsTable.findMany({
      where: inArray(wishlistItemsTable.wishlistId, this.ownedWishlist(userId)),
      orderBy: [
        desc(wishlistItemsTable.createdAt),
        desc(wishlistItemsTable.id),
      ],
      with: {
        variant: {
          with: {
            product: {
              with: {
                translations: true,
                thumbnail: true,
                shop: { with: { translations: true, logo: true } },
              },
            },
          },
        },
      },
    });
  }

  async addItem(userId: string, variantId: string) {
    return this.db.transaction(async (tx) => {
      const variantRow = await tx.query.productVariantsTable.findFirst({
        where: eq(productVariantsTable.id, variantId),
        with: { product: true },
      });

      if (!variantRow) {
        throw new NotFoundException('Variant not found');
      }

      if (
        !variantRow.product ||
        variantRow.product.status === ProductStatusEnum.ARCHIVED
      ) {
        throw new ConflictException('Product is not available');
      }

      const wishlist = await this.getOrCreateWishlist(userId, tx);
      if (!wishlist) throw new ConflictException('Wishlist unavailable');

      const [item] = await tx
        .insert(wishlistItemsTable)
        .values({ wishlistId: wishlist.id, variantId })
        .onConflictDoNothing({
          target: [wishlistItemsTable.wishlistId, wishlistItemsTable.variantId],
        })
        .returning();

      if (item) return item;

      const existing = await tx.query.wishlistItemsTable.findFirst({
        where: and(
          eq(wishlistItemsTable.wishlistId, wishlist.id),
          eq(wishlistItemsTable.variantId, variantId),
        ),
      });
      if (!existing) throw new ConflictException('Wishlist item unavailable');
      return existing;
    });
  }

  async removeItem(userId: string, variantId: string) {
    return this.db.transaction(async (tx) => {
      const wishlist = await this.findWishlist(userId, tx);
      if (!wishlist) return [];

      return tx
        .delete(wishlistItemsTable)
        .where(
          and(
            eq(wishlistItemsTable.wishlistId, wishlist.id),
            eq(wishlistItemsTable.variantId, variantId),
          ),
        )
        .returning();
    });
  }

  private ownedWishlist(userId: string) {
    return this.db.client
      .select({ id: wishlistsTable.id })
      .from(wishlistsTable)
      .where(eq(wishlistsTable.userId, userId));
  }

  async hasItem(userId: string, variantId: string) {
    const row = await this.db.client.query.wishlistItemsTable.findFirst({
      where: and(
        inArray(wishlistItemsTable.wishlistId, this.ownedWishlist(userId)),
        eq(wishlistItemsTable.variantId, variantId),
      ),
      columns: { id: true },
    });
    return Boolean(row);
  }
}
