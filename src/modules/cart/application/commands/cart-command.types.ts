import type { CartContext } from '@/libs/types/cart-context.type';
import type {
  CartItemResult,
  CartResult,
} from '../queries/get-cart.query.types';

export type AddToCartParams = {
  cartId: string;
  owner?: CartContext;
  variantId: string;
  quantity: number;
  locale?: string;
};

export type UpdateCartItemParams = {
  cartId: string;
  owner?: CartContext;
  itemId: string;
  quantity: number;
  locale?: string;
};

export type BulkUpdateCartItemInput = {
  itemId: string;
  quantity: number;
};

export type BulkUpdateCartParams = {
  cartId: string;
  owner?: CartContext;
  items: BulkUpdateCartItemInput[];
  locale?: string;
};

export type BulkUpdateCartItemResult = CartItemResult;

export type BulkUpdateCartResult = {
  updated: BulkUpdateCartItemResult[];
  removed: { itemId: string; variantId: string }[];
  errors: { itemId: string; error: string }[];
};

export type BulkRemoveCartParams = {
  cartId: string;
  owner?: CartContext;
  itemIds: string[];
};

export type BulkRemoveCartResult = {
  removedCount: number;
  notFound: string[];
};

export type MergeCartGuestItem = {
  variantId: string;
  quantity: number;
};

export type MergeCartParams = {
  cartId: string;
  owner?: CartContext;
  guestItems: MergeCartGuestItem[];
  locale?: string;
};

export type MergeCartResult = {
  mergedCount: number;
  failedItems: { variantId: string; reason: string }[];
  cart: CartResult;
};

export type { CartItemResult as AddToCartResult };
export type { CartItemResult as UpdateCartItemResult };
