import { Module } from '@nestjs/common';
import { DrizzleModule } from '@/_db/drizzle/drizzle.module';
import { CatalogStockProjectionCommand } from './application/commands/catalog-stock-projection.command';

/** Narrow catalog write API used by inventory within its existing transaction. */
@Module({
  imports: [DrizzleModule],
  providers: [CatalogStockProjectionCommand],
  exports: [CatalogStockProjectionCommand],
})
export class CatalogStockProjectionModule {}
