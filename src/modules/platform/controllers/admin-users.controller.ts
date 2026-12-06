import { ApiAdminAuth } from '@/libs/decorators/swagger.decorators';
import { AdminUsersQueryDtoSchema } from '@/modules/user/controllers/dto/admin-users-query.dto';
import { AdminUserIdParamDtoSchema } from '@/modules/user/controllers/dto/admin-users-query.dto';
import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { I18nLang } from 'nestjs-i18n';
import { AdminAuthGuard } from '@/libs/guards/admin-auth-guard/admin-auth.guard';
import { ResponseService } from '@/libs/modules/response/response.service';
import { ListAdminOrdersQuery } from '@/modules/order/application/queries';
import { ListAdminUsersQuery } from '@/modules/user/application/queries';
import { GetAdminUserQuery } from '../application/queries/get-admin-user.query';
import {
  AdminUserIdParamDto,
  AdminUsersQueryDto,
} from '@/modules/user/controllers/dto/admin-users-query.dto';

@ApiTags('👤 Admin Users')
@Controller({ path: 'admin/users', version: '1' })
@ApiAdminAuth()
@UseGuards(AdminAuthGuard)
export class AdminUsersController {
  constructor(
    private readonly listAdminUsersQuery: ListAdminUsersQuery,
    private readonly getAdminUserQuery: GetAdminUserQuery,
    private readonly listAdminOrdersQuery: ListAdminOrdersQuery,
    private readonly responseService: ResponseService,
  ) {}

  @ApiOperation({ summary: 'Search marketplace users (buyers)' })
  @Get()
  async listUsers(
    @Query({ schema: AdminUsersQueryDtoSchema }) query: AdminUsersQueryDto,
  ) {
    const result = await this.listAdminUsersQuery.execute(query);
    return this.responseService.paginated({
      message: 'Users retrieved successfully',
      data: result.data,
      meta: result.meta,
    });
  }

  @ApiOperation({ summary: 'Get user profile for support' })
  @Get(':userId')
  async getUser(
    @Param({ schema: AdminUserIdParamDtoSchema }) params: AdminUserIdParamDto,
  ) {
    const data = await this.getAdminUserQuery.execute(params.userId);
    return this.responseService.success({
      message: 'User retrieved successfully',
      data,
    });
  }

  @ApiOperation({ summary: 'Get recent orders for a user' })
  @Get(':userId/orders')
  async getUserOrders(
    @Param({ schema: AdminUserIdParamDtoSchema }) params: AdminUserIdParamDto,
    @I18nLang() lang: string,
  ) {
    const result = await this.listAdminOrdersQuery.execute(
      {
        userId: params.userId,
        page: 1,
        limit: 20,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      },
      lang,
    );
    return this.responseService.paginated({
      message: 'User orders retrieved successfully',
      data: result.data,
      meta: result.meta,
    });
  }
}
