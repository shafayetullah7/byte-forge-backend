import { AdminShopIdParamDtoSchema } from '@/modules/shop/controllers/dto/admin-shop-id-param.dto';
import { AdminShopQueryDtoSchema } from '@/modules/shop/controllers/dto/admin-shop-query.dto';
import { AdminSuspendShopDtoSchema } from '@/modules/shop/controllers/dto/admin-suspend-shop.dto';
import { AdminDeactivateShopDtoSchema } from '@/modules/shop/controllers/dto/admin-deactivate-shop.dto';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AdminAuthGuard } from '@/libs/guards/admin-auth-guard/admin-auth.guard';
import { ApiAdminAuth } from '@/libs/decorators/swagger.decorators';
import {
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiNotFoundResponse,
} from '@/libs/decorators/api-error.decorator';
import { ApiPagination } from '@/libs/decorators/api-pagination.decorator';
import { ResponseService } from '@/libs/modules/response/response.service';
import {
  PendingVerificationsQuerySchema,
  type PendingVerificationsQuery,
} from './dto/pending-verifications-query.dto';
import {
  ApproveShopCommand,
  DeactivateShopCommand,
  ReactivateShopCommand,
  RejectShopCommand,
  SuspendShopCommand,
} from '../application/commands';
import {
  GetAdminShopByIdQuery,
  GetPendingVerificationsQuery,
  GetShopStatsQuery,
  GetShopVerificationDetailsQuery,
  ListAdminShopsQuery,
} from '../application/queries';
import { AdminDeactivateShopDto } from './dto/admin-deactivate-shop.dto';
import {
  AdminRejectShopDtoSchema,
  type AdminRejectShopDto,
} from './dto/admin-reject-shop.dto';
import { AdminShopIdParamDto } from './dto/admin-shop-id-param.dto';
import { AdminShopQueryDto } from './dto/admin-shop-query.dto';
import { AdminSuspendShopDto } from './dto/admin-suspend-shop.dto';

@ApiTags('🏪 Admin - Shop Management')
@Controller({ path: 'admin/shops', version: '1' })
export class AdminShopsController {
  constructor(
    private readonly getPendingVerificationsQuery: GetPendingVerificationsQuery,
    private readonly listAdminShopsQuery: ListAdminShopsQuery,
    private readonly getAdminShopByIdQuery: GetAdminShopByIdQuery,
    private readonly getShopStatsQuery: GetShopStatsQuery,
    private readonly getShopVerificationDetailsQuery: GetShopVerificationDetailsQuery,
    private readonly approveShopCommand: ApproveShopCommand,
    private readonly rejectShopCommand: RejectShopCommand,
    private readonly suspendShopCommand: SuspendShopCommand,
    private readonly deactivateShopCommand: DeactivateShopCommand,
    private readonly reactivateShopCommand: ReactivateShopCommand,
    private readonly responseService: ResponseService,
  ) {}

  @ApiAdminAuth()
  @ApiOperation({ summary: 'Get all pending shop verifications' })
  @ApiResponse({ status: 200, description: 'Pending verifications retrieved' })
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  @Get('pending-verifications')
  @UseGuards(AdminAuthGuard)
  async getPendingVerifications(
    @Query({ schema: PendingVerificationsQuerySchema })
    query: PendingVerificationsQuery,
  ) {
    const verifications =
      await this.getPendingVerificationsQuery.execute(query);
    return this.responseService.paginated({
      message: 'Pending verifications retrieved successfully',
      data: verifications.data,
      meta: verifications.meta,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({ summary: 'Approve a shop verification' })
  @ApiResponse({ status: 201, description: 'Shop approved' })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse('Shop')
  @Post(':id/approve')
  @UseGuards(AdminAuthGuard)
  async approveShop(
    @Param({ schema: AdminShopIdParamDtoSchema }) params: AdminShopIdParamDto,
  ) {
    const verification = await this.approveShopCommand.execute(params.id);
    return this.responseService.success({
      message: 'Shop approved successfully',
      data: verification,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({ summary: 'Reject a shop verification' })
  @ApiResponse({ status: 201, description: 'Shop rejected' })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse('Shop')
  @Post(':id/reject')
  @UseGuards(AdminAuthGuard)
  async rejectShop(
    @Param({ schema: AdminShopIdParamDtoSchema }) params: AdminShopIdParamDto,
    @Body({ schema: AdminRejectShopDtoSchema }) dto: AdminRejectShopDto,
  ) {
    const verification = await this.rejectShopCommand.execute(params.id, dto);
    return this.responseService.success({
      message: 'Shop rejected successfully',
      data: verification,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({
    summary: 'Get all shops with filtering',
    description: 'Lists all shops with optional filters.',
  })
  @ApiResponse({ status: 200, description: 'Shops retrieved' })
  @ApiPagination()
  @ApiUnauthorizedResponse()
  @Get()
  @UseGuards(AdminAuthGuard)
  async getAllShops(
    @Query({ schema: AdminShopQueryDtoSchema }) query: AdminShopQueryDto,
  ) {
    const result = await this.listAdminShopsQuery.execute(query);
    return this.responseService.paginated({
      message: 'Shops retrieved successfully',
      data: result.data,
      meta: result.meta,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({ summary: 'Get shop statistics' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved' })
  @ApiUnauthorizedResponse()
  @Get('stats')
  @UseGuards(AdminAuthGuard)
  async getShopStats() {
    const stats = await this.getShopStatsQuery.execute();
    return this.responseService.success({
      message: 'Statistics retrieved successfully',
      data: stats,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({ summary: 'Get a shop by ID' })
  @ApiResponse({ status: 200, description: 'Shop retrieved' })
  @ApiNotFoundResponse('Shop')
  @Get(':id')
  @UseGuards(AdminAuthGuard)
  async getShopById(
    @Param({ schema: AdminShopIdParamDtoSchema }) params: AdminShopIdParamDto,
  ) {
    const shop = await this.getAdminShopByIdQuery.execute(params.id);
    return this.responseService.success({
      message: 'Shop retrieved successfully',
      data: shop,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({
    summary: 'Get shop verification details',
    description:
      'Retrieves complete verification information including documents, admin notes, and history.',
  })
  @ApiResponse({ status: 200, description: 'Verification details retrieved' })
  @ApiNotFoundResponse('Shop verification')
  @Get(':id/verification')
  @UseGuards(AdminAuthGuard)
  async getShopVerification(
    @Param({ schema: AdminShopIdParamDtoSchema }) params: AdminShopIdParamDto,
  ) {
    const verification = await this.getShopVerificationDetailsQuery.execute(
      params.id,
    );
    return this.responseService.success({
      message: 'Verification details retrieved successfully',
      data: verification,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({ summary: 'Suspend an active shop' })
  @ApiResponse({ status: 201, description: 'Shop suspended' })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse('Shop')
  @Post(':id/suspend')
  @UseGuards(AdminAuthGuard)
  async suspendShop(
    @Param({ schema: AdminShopIdParamDtoSchema }) params: AdminShopIdParamDto,
    @Body({ schema: AdminSuspendShopDtoSchema }) dto: AdminSuspendShopDto,
  ) {
    const result = await this.suspendShopCommand.execute(params.id, dto);
    return this.responseService.success({
      message: 'Shop suspended successfully',
      data: result,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({
    summary: 'Deactivate a shop permanently',
    description: 'Deactivates a shop. This action is irreversible.',
  })
  @ApiResponse({ status: 201, description: 'Shop deactivated' })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse('Shop')
  @Post(':id/deactivate')
  @UseGuards(AdminAuthGuard)
  async deactivateShop(
    @Param({ schema: AdminShopIdParamDtoSchema }) params: AdminShopIdParamDto,
    @Body({ schema: AdminDeactivateShopDtoSchema }) dto: AdminDeactivateShopDto,
  ) {
    const result = await this.deactivateShopCommand.execute(params.id, dto);
    return this.responseService.success({
      message: 'Shop deactivated successfully',
      data: result,
    });
  }

  @ApiAdminAuth()
  @ApiOperation({ summary: 'Reactivate a suspended or deactivated shop' })
  @ApiResponse({ status: 201, description: 'Shop reactivated' })
  @ApiNotFoundResponse('Shop')
  @Post(':id/reactivate')
  @UseGuards(AdminAuthGuard)
  async reactivateShop(
    @Param({ schema: AdminShopIdParamDtoSchema }) params: AdminShopIdParamDto,
  ) {
    const result = await this.reactivateShopCommand.execute(params.id);
    return this.responseService.success({
      message: 'Shop reactivated successfully',
      data: result,
    });
  }
}
