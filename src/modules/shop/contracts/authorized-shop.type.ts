import type { TShopStatus } from '@/_db/drizzle/enum/shop.status.enum';

/** Shop context carried by authenticated seller requests. */
export type AuthorizedShop = {
  id: string;
  ownerId: string;
  slug: string;
  status: TShopStatus;
  isVerified: boolean;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  logoId: string | null;
  bannerId: string | null;
  createdAt: Date;
  updatedAt: Date;
};
