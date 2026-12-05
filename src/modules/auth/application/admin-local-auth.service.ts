import { HttpStatus, Injectable } from '@nestjs/common';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { DrizzleTx } from '@/libs/db/types';
import { AdminLocalAuthRepository } from '../repositories/admin-local-auth.repository';

@Injectable()
export class AdminLocalAuthService {
  constructor(private readonly repository: AdminLocalAuthRepository) {}

  async createAdminLocalAuth(
    payload: { adminId: string; email: string; password: string },
    tx?: DrizzleTx,
  ) {
    const existing = await this.repository.findOne(
      { email: payload.email },
      tx,
    );

    if (existing) {
      throw new CustomException({
        message: `User already exist with '${payload.email}'`,
        statusCode: HttpStatus.CONFLICT,
        errorCode: ErrorCode.DUPLICATE_ENTRY,
      });
    }

    return this.repository.create(payload, tx);
  }

  async getLocalAdmin(query: { id?: string; email?: string }) {
    return this.repository.findAdmins(query);
  }
}
