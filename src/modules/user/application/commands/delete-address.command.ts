import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { CustomException } from '@/libs/exceptions/custom.exception';
import {
  ownedAddressPredicate,
  UserAddressRepository,
} from '../../repositories/user-address.repository';

@Injectable()
export class DeleteAddressCommand {
  constructor(
    private readonly addressRepository: UserAddressRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(addressId: string, userId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.addressRepository.lockOwner(userId, tx);
      const deleted = await this.addressRepository.delete(
        ownedAddressPredicate(addressId, userId),
        tx,
      );

      if (!deleted) {
        throw CustomException.notFound({
          message: 'Address not found',
          details: 'No address found with the given ID for this user',
        });
      }
    });
  }
}
