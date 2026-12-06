import { Injectable, NotFoundException } from '@nestjs/common';
import { GetAdminOrderStatsQuery } from '@/modules/order/application/queries';
import { UserQueryService } from '@/modules/user/application/queries/user.query';

@Injectable()
export class GetAdminUserQuery {
  constructor(
    private readonly userQueryService: UserQueryService,
    private readonly getAdminOrderStatsQuery: GetAdminOrderStatsQuery,
  ) {}

  async execute(userId: string) {
    const user = await this.userQueryService.findAdminProfile(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const orderStats = await this.getAdminOrderStatsQuery.execute({ userId });

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      userName: user.userName,
      email: user.email,
      emailVerified: user.emailVerified,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      isActive: user.isActive,
      avatar: user.avatar,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      orderStats,
    };
  }
}
