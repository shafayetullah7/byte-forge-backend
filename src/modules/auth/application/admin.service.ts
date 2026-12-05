import { HttpStatus, Injectable } from '@nestjs/common';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { DrizzleTx } from '@/libs/db/types';
import { AdminRepository } from '../repositories/admin.repository';

@Injectable()
export class AdminService {
  constructor(private readonly repository: AdminRepository) {}

  async createAdmin(
    payload: {
      userName: string;
      firstName: string;
      lastName: string;
    },
    tx?: DrizzleTx,
  ) {
    const { userName } = payload;
    const existingAdmin = await this.repository.findByUserName(userName, tx);

    if (existingAdmin) {
      throw new CustomException({
        message: `'${userName}' is already in use.`,
        statusCode: HttpStatus.CONFLICT,
        errorCode: ErrorCode.DUPLICATE_ENTRY,
      });
    }

    return this.repository.create(payload, tx);
  }

  existsByUserName(userName: string): Promise<boolean> {
    return this.repository.existsByUserName(userName);
  }
}
