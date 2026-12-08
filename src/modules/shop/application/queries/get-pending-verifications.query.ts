import { readPendingVerifications } from '../../repositories/admin-shop.read';
import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { PaginationParams } from '@/libs/schemas/pagination.schema';
import { paginate } from '@/libs/utils/pagination.util';

@Injectable()
export class GetPendingVerificationsQuery {
  constructor(private readonly db: DrizzleService) {}

  async execute(query: Partial<PaginationParams>) {
    const { limit = 20, page = 1 } = query;
    const offset = (page - 1) * limit;

    const { data, total } = await readPendingVerifications(
      this.db,
      limit,
      offset,
    );

    return paginate(data, total, page, limit);
  }
}
