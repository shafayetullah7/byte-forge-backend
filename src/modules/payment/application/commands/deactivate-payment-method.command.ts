import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  toPaymentMethodResponse,
  type PaymentMethodResponse,
} from '../../mappers/payment-method.mapper';
import { PaymentMethodRepository } from '../../repositories/payment-method.repository';

@Injectable()
export class DeactivatePaymentMethodCommand {
  constructor(
    private readonly repository: PaymentMethodRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(id: string): Promise<PaymentMethodResponse> {
    return this.db.transaction(async (tx) => {
      await this.repository.lockCatalog(tx);
      const existing = await this.repository.findById(id, tx);

      if (!existing) {
        throw new NotFoundException(`Payment method '${id}' not found`);
      }

      if (existing.status === 'INACTIVE') {
        return toPaymentMethodResponse(existing);
      }

      const activeCount = await this.repository.countActive(tx);

      if (activeCount <= 1) {
        throw new BadRequestException(
          'Cannot deactivate the only active payment method. At least one method must remain active for checkout.',
        );
      }

      const updated = await this.repository.setStatus(id, 'INACTIVE', tx);

      if (!updated) {
        throw new NotFoundException(`Payment method '${id}' not found`);
      }

      return toPaymentMethodResponse(updated);
    });
  }
}
