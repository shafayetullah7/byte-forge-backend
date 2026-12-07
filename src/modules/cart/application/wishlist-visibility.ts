import { ProductStatusEnum, ShopStatusEnum } from '@/_db/drizzle/enum';

export function isVisibleWishlistVariant(
  variant:
    | {
        isActive: boolean;
        product?: {
          status: string;
          shop?: { status: string } | null;
        } | null;
      }
    | null
    | undefined,
): boolean {
  return (
    variant?.isActive === true &&
    variant.product?.status === ProductStatusEnum.ACTIVE &&
    variant.product.shop?.status === ShopStatusEnum.ACTIVE
  );
}
