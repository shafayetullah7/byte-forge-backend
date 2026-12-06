import { Module } from '@nestjs/common';
import { DrizzleModule } from '@/_db/drizzle/drizzle.module';
import { CatalogStockProjectionCommand } from './application/commands/catalog-stock-projection.command';

import { CatalogInventoryQuery } from './application/queries/catalog-inventory.query';

/** Narrow catalog API for inventory reads and transactional stock projections. */
@Module({
  imports: [DrizzleModule],
  providers: [CatalogStockProjectionCommand, CatalogInventoryQuery],
  exports: [CatalogStockProjectionCommand, CatalogInventoryQuery],
})
export class CatalogStockProjectionModule {}
