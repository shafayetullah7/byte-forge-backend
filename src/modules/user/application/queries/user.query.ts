import { Injectable } from '@nestjs/common';
import {
  UserAddressRepository,
  UserRepository,
  UserSummary,
} from '../../repositories';

/**
 * Cross-module read facade for order, auth, and other callers.
 */
@Injectable()
export class UserQueryService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly userAddressRepository: UserAddressRepository,
  ) {}

  findAdminProfile(userId: string) {
    return this.userRepository.findAdminProfile(userId);
  }

  getUserSummaries(ids: string[]): Promise<UserSummary[]> {
    return this.userRepository.findSummariesByIds(ids);
  }

  findByUserName(
    userName: string,
    transaction?: Parameters<UserRepository['findOne']>[1],
  ) {
    return this.userRepository.findOne({ userName }, transaction);
  }

  findById(
    id: string,
    transaction?: Parameters<UserRepository['findById']>[1],
  ) {
    return this.userRepository.findById(id, transaction);
  }

  findByEmail(
    email: string,
    transaction?: Parameters<UserRepository['findByEmail']>[1],
  ) {
    return this.userRepository.findByEmail(email, transaction);
  }

  getAddressById(
    addressId: string,
    transaction?: Parameters<UserAddressRepository['findById']>[1],
  ) {
    return this.userAddressRepository.findById(addressId, transaction);
  }
}

export type { UserSummary };
