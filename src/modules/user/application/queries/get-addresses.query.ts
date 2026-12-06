import { Injectable } from '@nestjs/common';
import type { PaginationParams } from '@/libs/schemas/pagination.schema';
import type { AddressResponseDto } from '../../controllers/response/address-response.dto';
import { mapAddressToResponse } from '../../mappers/address-response.mapper';
import { UserAddressRepository } from '../../repositories/user-address.repository';

@Injectable()
export class GetAddressesQuery {
  constructor(private readonly addressRepository: UserAddressRepository) {}

  async execute(
    userId: string,
    locale: string,
    pagination?: PaginationParams & { type?: 'shipping' | 'billing' | 'both' },
  ): Promise<{ addresses: AddressResponseDto[]; total: number }> {
    const type =
      pagination?.type && pagination.type !== 'both'
        ? pagination.type
        : undefined;
    const { addresses, total } =
      await this.addressRepository.listOwnedAddressesWithLocation(
        userId,
        type,
        pagination,
      );
    return {
      addresses: addresses.map((row) => mapAddressToResponse(row, locale)),
      total,
    };
  }
}
