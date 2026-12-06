import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';

export function isEditableContentStatus(status: string): boolean {
  return (
    status === ShopContentModerationStatusEnum.DRAFT ||
    status === ShopContentModerationStatusEnum.REJECTED
  );
}

export function isDeletableContentStatus(status: string): boolean {
  return status !== ShopContentModerationStatusEnum.APPROVED;
}
