import {
  boolean,
  customType,
  inet,
  pgTable,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm/sql';
import {
  deviceInfoSchema,
  type DeviceInfo,
} from '@/libs/types/device-info.type';

export {
  deviceInfoSchema,
  type DeviceInfo,
} from '@/libs/types/device-info.type';

const deviceInfoJson = customType<{ data: DeviceInfo; driverData: unknown }>({
  dataType() {
    return 'jsonb';
  },
  toDriver(value: DeviceInfo): unknown {
    return deviceInfoSchema.parse(value);
  },
  fromDriver(value: unknown): DeviceInfo {
    return deviceInfoSchema.parse(value);
  },
});

export const sessionTable = pgTable('sessions', {
  id: uuid('id')
    .default(sql`gen_random_uuid()`)
    .primaryKey(),
  deviceInfo: deviceInfoJson('device_info').notNull(),
  ip: inet('ip'),
  revoked: boolean('revoked').notNull().default(false),
  logoutAt: timestamp('logout_at', {
    withTimezone: true,
    mode: 'date',
  }),
  expiresAt: timestamp('expires_at', {
    withTimezone: true,
    mode: 'date',
  }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export type TSession = typeof sessionTable.$inferSelect;
export type TNewSession = typeof sessionTable.$inferInsert;
