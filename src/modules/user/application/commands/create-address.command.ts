import { Injectable, Logger } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { TUserAddress } from '@/_db/drizzle/schema';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { CreateAddressDto } from '../../controllers/dto/create-address.dto';
import { UserAddressRepository } from '../../repositories/user-address.repository';
import { validateAddressLocation } from './validate-address-location';

@Injectable()
export class CreateAddressCommand {
  private readonly logger = new Logger(CreateAddressCommand.name);

  constructor(
    private readonly addressRepository: UserAddressRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(userId: string, dto: CreateAddressDto): Promise<TUserAddress> {
    try {
      await validateAddressLocation(
        this.db.client,
        dto.districtId,
        dto.divisionId,
      );

      return await this.db.transaction(async (tx) => {
        await this.addressRepository.lockOwner(userId, tx);

        if (dto.isDefault) {
          await this.addressRepository.update(
            { isDefault: false },
            { userId, type: dto.type },
            tx,
          );
        }

        return this.addressRepository.create({ ...dto, userId }, tx);
      });
    } catch (error) {
      if (error instanceof CustomException) throw error;
      this.logger.error(`Failed to create address for user ${userId}`, error);
      throw error;
    }
  }
}
