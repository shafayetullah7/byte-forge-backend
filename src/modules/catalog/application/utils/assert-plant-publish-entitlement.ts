import { HttpStatus } from '@nestjs/common';
import type { I18nService } from 'nestjs-i18n';
import type { DrizzleTx } from '@/libs/db/types';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';

export async function assertPlantPublishEntitlement(
  query: CheckSellerSubscriptionQuery,
  i18n: I18nService,
  shopId: string,
  tx: DrizzleTx,
  lang: string,
): Promise<void> {
  const entitlement = await query.execute(shopId, new Date(), tx);
  if (!entitlement.active) {
    throw new CustomException({
      message: i18n.t('message.error.subscriptionRequiredToPublish', { lang }),
      statusCode: HttpStatus.FORBIDDEN,
      errorCode: ErrorCode.SUBSCRIPTION_REQUIRED,
    });
  }
}
