import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { AppConfigModule } from '@/libs/modules/app-config/app-config.module';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import { DrizzleService } from './drizzle.service';
import { DRIZZLE } from './types/drizzle.token';

const DRIZZLE_POOL = Symbol('DRIZZLE_POOL');

@Global()
@Module({
  imports: [AppConfigModule],
  providers: [
    {
      provide: DRIZZLE_POOL,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => {
        const pool = new Pool({
          host: config.dbHost,
          port: config.dbPort,
          user: config.dbUser,
          password: config.dbPassword,
          database: config.dbName,
          ssl: config.dbSsl,
          max: 20,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 2000,
        });
        pool.on('error', () => {
          console.error('PostgreSQL idle connection error');
        });
        return pool;
      },
    },
    {
      provide: DRIZZLE,
      inject: [DRIZZLE_POOL],
      useFactory: (pool: Pool) => drizzle(pool, { schema }),
    },
    DrizzleService,
  ],
  exports: [DRIZZLE, DrizzleService],
})
export class DrizzleModule implements OnApplicationShutdown {
  constructor(@Inject(DRIZZLE_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
