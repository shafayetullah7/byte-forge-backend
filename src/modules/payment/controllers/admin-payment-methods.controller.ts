import { ListPaymentMethodsQueryDtoSchema } from '@/modules/payment/controllers/dto/list-payment-methods-query.dto';
import { PaymentMethodIdParamDtoSchema } from '@/modules/payment/controllers/dto/payment-method-id-param.dto';
import { CreatePaymentMethodDtoSchema } from '@/modules/payment/controllers/dto/create-payment-method.dto';
import { UpdatePaymentMethodDtoSchema } from '@/modules/payment/controllers/dto/update-payment-method.dto';
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminAuthGuard } from '@/libs/guards/admin-auth-guard/admin-auth.guard';
import { z } from 'zod';
import { PaymentMethodSchema } from './dto/payment-method-response.schemas';
import {
  ApiAdminAuth,
  ApiSuccessSchema,
} from '@/libs/decorators/swagger.decorators';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
} from '@/libs/decorators/api-error.decorator';
import { ResponseService } from '@/libs/modules/response/response.service';
import { AuthenticAdminUser } from '@/libs/decorators/authentic-admin.decorator';
import { AuthenticAdmin } from '@/libs/types';
import {
  ActivatePaymentMethodCommand,
  CreatePaymentMethodCommand,
  DeactivatePaymentMethodCommand,
  UpdatePaymentMethodCommand,
} from '../application/commands';
import {
  GetPaymentMethodQuery,
  ListPaymentMethodsQuery,
} from '../application/queries';
import { CreatePaymentMethodDto } from './dto/create-payment-method.dto';
import { UpdatePaymentMethodDto } from './dto/update-payment-method.dto';
import { ListPaymentMethodsQueryDto } from './dto/list-payment-methods-query.dto';
import { PaymentMethodIdParamDto } from './dto/payment-method-id-param.dto';

@ApiTags('💳 Admin - Payment Methods')
@UseGuards(AdminAuthGuard)
@ApiAdminAuth()
@Controller('admin/payment-methods')
export class AdminPaymentMethodsController {
  constructor(
    private readonly listPaymentMethodsQuery: ListPaymentMethodsQuery,
    private readonly getPaymentMethodQuery: GetPaymentMethodQuery,
    private readonly createPaymentMethodCommand: CreatePaymentMethodCommand,
    private readonly updatePaymentMethodCommand: UpdatePaymentMethodCommand,
    private readonly activatePaymentMethodCommand: ActivatePaymentMethodCommand,
    private readonly deactivatePaymentMethodCommand: DeactivatePaymentMethodCommand,
    private readonly responseService: ResponseService,
  ) {}

  @ApiOperation({ summary: 'List platform payment methods' })
  @ApiSuccessSchema(
    200,
    z.array(PaymentMethodSchema),
    'Payment methods retrieved',
  )
  @Get()
  async findAll(
    @Query({ schema: ListPaymentMethodsQueryDtoSchema })
    query: ListPaymentMethodsQueryDto,
  ) {
    const data = await this.listPaymentMethodsQuery.execute(query);
    return this.responseService.success({
      data,
      message: 'Payment methods retrieved successfully',
    });
  }

  @ApiOperation({ summary: 'Get payment method by ID' })
  @ApiSuccessSchema(200, PaymentMethodSchema, 'Payment method retrieved')
  @ApiNotFoundResponse('Payment method')
  @Get(':id')
  async findOne(
    @Param({ schema: PaymentMethodIdParamDtoSchema })
    param: PaymentMethodIdParamDto,
  ) {
    const data = await this.getPaymentMethodQuery.execute(param.id);
    return this.responseService.success({
      data,
      message: 'Payment method retrieved successfully',
    });
  }

  @ApiOperation({ summary: 'Register a platform payment method' })
  @ApiSuccessSchema(201, PaymentMethodSchema, 'Payment method created')
  @ApiBadRequestResponse()
  @Post()
  async create(
    @Body({ schema: CreatePaymentMethodDtoSchema }) dto: CreatePaymentMethodDto,
    @AuthenticAdminUser() admin: AuthenticAdmin,
  ) {
    const data = await this.createPaymentMethodCommand.execute(
      dto,
      admin.admin.id,
    );
    return this.responseService.success({
      data,
      message: 'Payment method created successfully',
    });
  }

  @ApiOperation({ summary: 'Update payment method display fields' })
  @ApiSuccessSchema(200, PaymentMethodSchema, 'Payment method updated')
  @ApiBadRequestResponse()
  @ApiNotFoundResponse('Payment method')
  @Patch(':id')
  async update(
    @Param({ schema: PaymentMethodIdParamDtoSchema })
    param: PaymentMethodIdParamDto,
    @Body({ schema: UpdatePaymentMethodDtoSchema }) dto: UpdatePaymentMethodDto,
    @AuthenticAdminUser() admin: AuthenticAdmin,
  ) {
    const data = await this.updatePaymentMethodCommand.execute(
      param.id,
      dto,
      admin.admin.id,
    );
    return this.responseService.success({
      data,
      message: 'Payment method updated successfully',
    });
  }

  @ApiOperation({ summary: 'Activate payment method for checkout' })
  @ApiSuccessSchema(200, PaymentMethodSchema, 'Payment method activated')
  @ApiNotFoundResponse('Payment method')
  @Patch(':id/activate')
  async activate(
    @Param({ schema: PaymentMethodIdParamDtoSchema })
    param: PaymentMethodIdParamDto,
  ) {
    const data = await this.activatePaymentMethodCommand.execute(param.id);
    return this.responseService.success({
      data,
      message: 'Payment method activated successfully',
    });
  }

  @ApiOperation({ summary: 'Deactivate payment method' })
  @ApiSuccessSchema(200, PaymentMethodSchema, 'Payment method deactivated')
  @ApiBadRequestResponse()
  @ApiNotFoundResponse('Payment method')
  @Patch(':id/deactivate')
  async deactivate(
    @Param({ schema: PaymentMethodIdParamDtoSchema })
    param: PaymentMethodIdParamDto,
  ) {
    const data = await this.deactivatePaymentMethodCommand.execute(param.id);
    return this.responseService.success({
      data,
      message: 'Payment method deactivated successfully',
    });
  }
}
