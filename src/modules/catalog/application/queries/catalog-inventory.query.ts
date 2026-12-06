import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  findOwnedInventoryProduct,
  findOwnedInventoryVariant,
  listProductInventoryVariants,
} from '../../repositories/catalog-inventory.read';

/** Catalog-owned reads for inventory workflows without a full CatalogModule dependency. */
@Injectable()
export class CatalogInventoryQuery {
  constructor(private readonly db: DrizzleService) {}

  findOwnedProduct(shopId: string, productId: string) {
    return findOwnedInventoryProduct(this.db, shopId, productId);
  }

  findOwnedVariant(shopId: string, productId: string, variantId: string) {
    return findOwnedInventoryVariant(this.db, shopId, productId, variantId);
  }

  listProductVariants(productId: string) {
    return listProductInventoryVariants(this.db, productId);
  }
}
