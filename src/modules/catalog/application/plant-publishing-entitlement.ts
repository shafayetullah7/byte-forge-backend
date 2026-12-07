import { HttpStatus } from '@nestjs/common';
import { ProductStatusEnum, type TProductStatus } from '@/_db/drizzle/enum';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import type { I18nService } from 'nestjs-i18n';

/** Only transitions into ACTIVE require an entitlement; draft work and archival remain available. */
export async function assertPlantPublishingEntitlement(
  subscription: CheckSellerSubscriptionQuery,
  i18n: I18nService,
  shopId: string,
  previousStatus: TProductStatus | undefined,
  targetStatus: TProductStatus,
  lang: string,
): Promise<void> {
  if (
    targetStatus !== ProductStatusEnum.ACTIVE ||
    previousStatus === ProductStatusEnum.ACTIVE
  ) {
    return;
  }

  const entitlement = await subscription.execute(shopId);
  if (!entitlement.active) {
    throw new CustomException({
      message: i18n.t('message.error.subscriptionRequiredToPublish', { lang }),
      statusCode: HttpStatus.FORBIDDEN,
      errorCode: ErrorCode.SUBSCRIPTION_REQUIRED,
    });
  }
}
