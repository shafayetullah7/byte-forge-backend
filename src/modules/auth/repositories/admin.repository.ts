import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { adminTable } from '@/_db/drizzle/schema/admin';
import type { DrizzleTx } from '@/libs/db/types';
import type { AdminProfile } from '../contracts/admin-session.type';

type CreateAdminInput = {
  userName: string;
  firstName: string;
  lastName: string;
};

@Injectable()
export class AdminRepository {
  constructor(private readonly db: DrizzleService) {}

  async findByUserName(
    userName: string,
    tx?: DrizzleTx,
  ): Promise<AdminProfile | undefined> {
    const [existing] = await this.db
      .getExecutor(tx)
      .select()
      .from(adminTable)
      .where(eq(adminTable.userName, userName));
    return existing;
  }

  async existsByUserName(userName: string): Promise<boolean> {
    const [existing] = await this.db.client
      .select({ id: adminTable.id })
      .from(adminTable)
      .where(eq(adminTable.userName, userName))
      .limit(1);
    return !!existing;
  }

  async create(payload: CreateAdminInput, tx?: DrizzleTx): Promise<AdminProfile> {
    const [created] = await this.db
      .getExecutor(tx)
      .insert(adminTable)
      .values(payload)
      .returning()
      .execute();
    return created;
  }
}
