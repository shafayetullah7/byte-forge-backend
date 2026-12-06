import { Inject, Injectable } from '@nestjs/common';
import { DrizzleClient, DrizzleTx } from './types';
import { DRIZZLE } from './types/drizzle.token';

@Injectable()
export class DrizzleService {
  constructor(
    @Inject(DRIZZLE)
    private readonly db: DrizzleClient,
  ) {}

  get client() {
    return this.db;
  }

  async transaction<T>(callback: (tx: DrizzleTx) => Promise<T>): Promise<T> {
    // Drizzle rolls back on rejection; the exception filter owns diagnostics.
    return this.db.transaction(callback);
  }

  getExecutor(tx?: DrizzleTx) {
    return tx ?? this.db;
  }
}
