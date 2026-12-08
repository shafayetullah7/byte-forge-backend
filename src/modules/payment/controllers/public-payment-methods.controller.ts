import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { ApiSuccessSchema } from '@/libs/decorators/swagger.decorators';
import { PublicPaymentMethodSchema } from './dto/payment-method-response.schemas';
import { ResponseService } from '@/libs/modules/response/response.service';
import { ListActivePaymentMethodsQuery } from '../application/queries';

@ApiTags('💳 Public - Payment Methods')
@Controller({ path: 'payment-methods', version: '1' })
export class PublicPaymentMethodsController {
  constructor(
    private readonly listActivePaymentMethodsQuery: ListActivePaymentMethodsQuery,
    private readonly responseService: ResponseService,
  ) {}

  @ApiOperation({
    summary: 'List active payment methods',
    description:
      'Returns payment methods enabled for checkout. Inactive catalog entries are excluded.',
  })
  @ApiSuccessSchema(
    200,
    z.array(PublicPaymentMethodSchema),
    'Active payment methods retrieved',
  )
  @Get()
  async findActive() {
    const data = await this.listActivePaymentMethodsQuery.execute();
    return this.responseService.success({
      data,
      message: 'Active payment methods retrieved successfully',
    });
  }
}
