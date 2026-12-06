import { Injectable } from '@nestjs/common';
import { CustomException } from '@/libs/exceptions/custom.exception';
import type { AddressResponseDto } from '../../controllers/response/address-response.dto';
import { mapAddressToResponse } from '../../mappers/address-response.mapper';
import { UserAddressRepository } from '../../repositories/user-address.repository';

@Injectable()
export class GetAddressByIdQuery {
  constructor(private readonly addressRepository: UserAddressRepository) {}

  async execute(
    addressId: string,
    userId: string,
    locale: string = 'en',
  ): Promise<AddressResponseDto> {
    const address = await this.addressRepository.findOwnedAddressWithLocation(
      addressId,
      userId,
    );
    if (!address) {
      throw CustomException.notFound({
        message: 'Address not found',
        details: 'No address found with the given ID for this user',
      });
    }
    return mapAddressToResponse(address, locale);
  }
}
