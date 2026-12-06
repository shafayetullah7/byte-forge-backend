import { HttpStatus, Injectable } from '@nestjs/common';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  findLocalAdminAuth,
  insertLocalAdminAuth,
  readLocalAdmins,
} from '../repositories/admin-auth.persistence';
import { DrizzlePgTransaction } from '@/_db/drizzle/types';

@Injectable()
export class AdminLocalAuthService {
  constructor(private readonly drizzle: DrizzleService) {}

  async createAdminLocalAuth(
    payload: { adminId: string; email: string; password: string },
    tx?: DrizzlePgTransaction,
  ) {
    const db = tx || this.drizzle.client;

    const existingLocalAuth = await findLocalAdminAuth(db, payload.email);

    if (existingLocalAuth) {
      throw new CustomException({
        message: `User already exist with '${payload.email}'`,
        statusCode: HttpStatus.CONFLICT,
        errorCode: ErrorCode.DUPLICATE_ENTRY,
      });
    }

    return insertLocalAdminAuth(db, payload);
  }

  async getLocalAdmin(query: { id?: string; email?: string }) {
    return readLocalAdmins(this.drizzle, query);
  }
}
