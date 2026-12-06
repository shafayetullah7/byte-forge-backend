import { and, eq, type SQL } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  adminLocalAuthTable,
  adminSessionTable,
  adminTable,
  sessionTable,
} from '@/_db/drizzle/schema';
import type { DrizzleClient, DrizzleTx } from '@/libs/db/types';

export async function findLocalAdminAuth(
  db: DrizzleClient | DrizzleTx,
  email: string,
) {
  const [existingLocalAuth] = await db
    .select()
    .from(adminLocalAuthTable)
    .where(eq(adminLocalAuthTable.email, email))
    .execute();

  return existingLocalAuth;
}

export async function insertLocalAdminAuth(
  db: DrizzleClient | DrizzleTx,
  payload: { adminId: string; email: string; password: string },
) {
  const [adminLocalAuth] = await db
    .insert(adminLocalAuthTable)
    .values(payload)
    .returning()
    .execute();

  return adminLocalAuth;
}

export async function readLocalAdmins(
  drizzle: DrizzleService,
  query: { id?: string; email?: string },
) {
  const conditions: SQL[] = [];

  if (query.id) {
    conditions.push(eq(adminLocalAuthTable.adminId, query.id));
  }
  if (query.email) {
    conditions.push(eq(adminLocalAuthTable.email, query.email));
  }

  const admins = await drizzle.client
    .select({
      admin: adminTable,
      adminLocalAuth: adminLocalAuthTable,
    })
    .from(adminTable)
    .innerJoin(
      adminLocalAuthTable,
      eq(adminTable.id, adminLocalAuthTable.adminId),
    )
    .where(and(...conditions))
    .execute();

  return admins;
}

export async function findAdminByUserName(
  db: DrizzleClient | DrizzleTx,
  userName: string,
) {
  const [existingAdmin] = await db
    .select()
    .from(adminTable)
    .where(eq(adminTable.userName, userName));

  return existingAdmin;
}

export async function findAdminIdByUserName(
  drizzle: DrizzleService,
  userName: string,
) {
  const [existingAdmin] = await drizzle.client
    .select({ id: adminTable.id })
    .from(adminTable)
    .where(eq(adminTable.userName, userName))
    .limit(1);

  return existingAdmin;
}

export async function insertAdmin(
  db: DrizzleClient | DrizzleTx,
  payload: { userName: string; firstName: string; lastName: string },
) {
  const [newAdmin] = await db
    .insert(adminTable)
    .values(payload)
    .returning()
    .execute();

  return newAdmin;
}

export async function insertAdminSession(
  tx: DrizzleTx,
  adminId: string,
  sessionId: string,
) {
  await tx.insert(adminSessionTable).values({ adminId, sessionId }).execute();
}

export async function readAdminSession(
  drizzle: DrizzleService,
  sessionId: string,
) {
  const [adminSession] = await drizzle.client
    .select({
      admin: adminTable,
      session: sessionTable,
    })
    .from(adminTable)
    .innerJoin(
      adminSessionTable,
      eq(adminTable.id, adminSessionTable.adminId),
    )
    .innerJoin(sessionTable, eq(sessionTable.id, adminSessionTable.sessionId))
    .where(eq(sessionTable.id, sessionId))
    .execute();

  return adminSession ?? null;
}
