import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { readShopStats } from '../../repositories/shop-stats.read';

@Injectable()
export class GetShopStatsQuery {
  constructor(private readonly db: DrizzleService) {}

  execute() {
    return readShopStats(this.db);
  }
}
