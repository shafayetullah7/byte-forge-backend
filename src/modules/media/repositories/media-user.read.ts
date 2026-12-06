import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  cloudinaryMediaTable,
  mediaTable,
  userUploadMediaTable,
} from '@/_db/drizzle/schema';
import {
  and,
  asc,
  eq,
  getTableColumns,
  gt,
  inArray,
  type SQL,
} from 'drizzle-orm';
import type { PgTransaction } from 'drizzle-orm/pg-core';

export type UserMediaReadOptions = {
  userId?: string;
  used?: boolean;
  mediaIds?: string[];
  transactionInfo?: {
    transaction?: PgTransaction<any, any, any>;
    lock?: boolean;
  };
};

export async function readAllUserMedia(
  drizzle: DrizzleService,
  userId: string,
) {
  const mediaRecords = await drizzle.client
    .select({
      media: getTableColumns(mediaTable),
      userUploadMedia: getTableColumns(userUploadMediaTable),
      cloudinaryMedia: getTableColumns(cloudinaryMediaTable),
    })
    .from(mediaTable)
    .innerJoin(
      userUploadMediaTable,
      eq(mediaTable.id, userUploadMediaTable.mediaId),
    )
    .leftJoin(
      cloudinaryMediaTable,
      eq(mediaTable.id, cloudinaryMediaTable.mediaId),
    )
    .where(eq(userUploadMediaTable.userId, userId));

  return mediaRecords;
}

export async function readUserMedia(
  drizzle: DrizzleService,
  queryOptions: UserMediaReadOptions,
) {
  const { transactionInfo = {}, used, userId, mediaIds } = queryOptions;
  const { transaction, lock } = transactionInfo;
  if (mediaIds?.length === 0) return [];

  const executor = transaction || drizzle.client;

  const conditions: SQL[] = [];

  if (mediaIds?.length) {
    conditions.push(inArray(mediaTable.id, mediaIds));
  }
  if (userId) {
    conditions.push(eq(userUploadMediaTable.userId, userId));
  }
  if (used !== undefined) {
    if (used) {
      conditions.push(gt(mediaTable.usesCount, 0));
    } else {
      conditions.push(eq(mediaTable.usesCount, 0));
    }
  }
  const query = executor
    .select({
      media: getTableColumns(mediaTable),
      userUploadMedia: getTableColumns(userUploadMediaTable),
    })
    .from(mediaTable)
    .innerJoin(
      userUploadMediaTable,
      eq(mediaTable.id, userUploadMediaTable.mediaId),
    )
    .where(and(...conditions));

  const mediaRecords = await (
    lock
      ? query.orderBy(asc(mediaTable.id)).for('update', { of: mediaTable })
      : query
  ).execute();
  return mediaRecords;
}
