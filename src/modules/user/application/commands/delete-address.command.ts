import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { userAddressesTable } from '@/_db/drizzle/schema';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { UserAddressRepository } from '../../repositories/user-address.repository';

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
        and(
          eq(userAddressesTable.id, addressId),
          eq(userAddressesTable.userId, userId),
        )!,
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
