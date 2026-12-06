import { SQL, and, count, eq } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  TNewUserAddress,
  TUserAddress,
  userAddressesTable,
  userTable,
} from '@/_db/drizzle/schema';
import { Injectable } from '@nestjs/common';
import type { DrizzleTx, TLockTransaction } from '@/libs/db/types';

export function ownedAddressPredicate(addressId: string, userId: string): SQL {
  return and(
    eq(userAddressesTable.id, addressId),
    eq(userAddressesTable.userId, userId),
  )!;
}

export interface UserAddressQuery {
  id?: string;
  userId?: string;
  type?: 'shipping' | 'billing' | 'both';
  isDefault?: boolean;
}

@Injectable()
export class UserAddressRepository {
  constructor(private readonly db: DrizzleService) {}

  // Serialize address mutations without blocking foreign-key KEY SHARE locks.
  // Checkout can hold an address lock while inserting rows referencing its user.
  async lockOwner(userId: string, tx: DrizzleTx): Promise<void> {
    await tx
      .select({ id: userTable.id })
      .from(userTable)
      .where(eq(userTable.id, userId))
      .for('no key update')
      .execute();
  }

  private buildWhere(options?: UserAddressQuery): SQL[] {
    if (!options) return [];

    const where: SQL[] = [];

    if (options.id) where.push(eq(userAddressesTable.id, options.id));
    if (options.userId)
      where.push(eq(userAddressesTable.userId, options.userId));
    if (options.type) where.push(eq(userAddressesTable.type, options.type));
    if (options.isDefault !== undefined)
      where.push(eq(userAddressesTable.isDefault, options.isDefault));

    return where;
  }

  async findOne(
    options?: UserAddressQuery,
    transaction?: TLockTransaction,
  ): Promise<TUserAddress | null> {
    const executor = this.db.getExecutor(transaction?.tx);
    const where = this.buildWhere(options);

    const baseQuery = executor
      .select()
      .from(userAddressesTable)
      .where(and(...where))
      .limit(1);

    const lockQuery = transaction?.lock ? baseQuery.for('update') : baseQuery;
    const [row] = await lockQuery.execute();

    return row ?? null;
  }

  async findById(
    id: string,
    transaction?: TLockTransaction,
  ): Promise<TUserAddress | null> {
    return this.findOne({ id }, transaction);
  }

  async findMany(options?: UserAddressQuery): Promise<TUserAddress[]> {
    const executor = this.db.getExecutor();
    const where = this.buildWhere(options);

    return executor
      .select()
      .from(userAddressesTable)
      .where(and(...where))
      .orderBy(userAddressesTable.createdAt)
      .execute();
  }

  findOwnedAddressWithLocation(addressId: string, userId: string) {
    return this.db.client.query.userAddressesTable.findFirst({
      where: and(
        eq(userAddressesTable.id, addressId),
        eq(userAddressesTable.userId, userId),
      ),
      with: {
        district: { with: { translations: true } },
        division: { with: { translations: true } },
      },
    });
  }

  async listOwnedAddressesWithLocation(
    userId: string,
    type?: UserAddressQuery['type'],
    pagination?: { page: number; limit: number },
  ) {
    const where = and(
      eq(userAddressesTable.userId, userId),
      type ? eq(userAddressesTable.type, type) : undefined,
    );
    const rows = this.db.client.query.userAddressesTable.findMany({
      where,
      orderBy: (table, { asc }) => [asc(table.createdAt), asc(table.id)],
      with: {
        district: { with: { translations: true } },
        division: { with: { translations: true } },
      },
      ...(pagination
        ? {
            limit: pagination.limit,
            offset: (pagination.page - 1) * pagination.limit,
          }
        : {}),
    });
    if (!pagination) {
      const addresses = await rows;
      return { addresses, total: addresses.length };
    }
    const [addresses, [total]] = await Promise.all([
      rows,
      this.db.client
        .select({ count: count() })
        .from(userAddressesTable)
        .where(where),
    ]);
    return { addresses, total: total?.count ?? 0 };
  }

  async findDefault(
    userId: string,
    type: 'shipping' | 'billing' | 'both',
  ): Promise<TUserAddress | null> {
    return this.findOne({ userId, type, isDefault: true });
  }

  async countByUserId(userId: string): Promise<number> {
    const executor = this.db.getExecutor();
    const [result] = await executor
      .select({ count: count(userAddressesTable.id) })
      .from(userAddressesTable)
      .where(eq(userAddressesTable.userId, userId));
    return Number(result?.count ?? 0);
  }

  async create(data: TNewUserAddress, tx?: DrizzleTx): Promise<TUserAddress> {
    const executor = this.db.getExecutor(tx);
    const [row] = await executor
      .insert(userAddressesTable)
      .values(data)
      .returning();
    return row;
  }

  async update(
    data: Partial<TNewUserAddress>,
    options: UserAddressQuery,
    tx?: DrizzleTx,
  ): Promise<TUserAddress[]> {
    const executor = this.db.getExecutor(tx);
    const where = this.buildWhere(options);

    return executor
      .update(userAddressesTable)
      .set(data)
      .where(and(...where))
      .returning()
      .execute();
  }

  async delete(where: SQL, tx?: DrizzleTx): Promise<boolean> {
    const executor = this.db.getExecutor(tx);
    const deleted = await executor
      .delete(userAddressesTable)
      .where(where)
      .returning({ id: userAddressesTable.id })
      .execute();
    return deleted.length > 0;
  }
}
