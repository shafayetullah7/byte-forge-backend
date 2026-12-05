import type { TLockTransaction } from '@/libs/db/types';
import { Injectable } from '@nestjs/common';
import { UserQueryService } from '@/modules/user/application/queries/user.query';

@Injectable()
export class OrderUserAddressIntegration {
  constructor(private readonly userQueryService: UserQueryService) {}

  findById(addressId: string, transaction?: TLockTransaction) {
    return this.userQueryService.getAddressById(addressId, transaction);
  }
}
