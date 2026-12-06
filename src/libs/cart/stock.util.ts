import { formatMoney, lineTotalMinor } from './money.util';
import { MAX_CART_ITEM_QUANTITY } from './quantity.util';
import {
  StockStatusEnum,
  type TStockStatus,
} from '@/_db/drizzle/enum/stock-status.enum';

export type StockStatus = TStockStatus;

/** Only the stock fields required for availability and projection calculations. */
export type InventoryStockSnapshot = {
  quantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
  trackInventory: boolean;
};

/** Matches cart max when inventory tracking is disabled. */
export const UNTRACKED_AVAILABLE_QUANTITY = MAX_CART_ITEM_QUANTITY;

export function computeStockStatus(
  inventory: InventoryStockSnapshot | null | undefined,
): {
  stockStatus: StockStatus;
  availableQuantity: number | null;
  maxQuantity: number;
} {
  if (!inventory || !inventory.trackInventory) {
    return {
      stockStatus: StockStatusEnum.IN_STOCK,
      availableQuantity: null,
      maxQuantity: UNTRACKED_AVAILABLE_QUANTITY,
    };
  }
  const available = inventory.quantity - inventory.reservedQuantity;
  const stockStatus: StockStatus =
    available <= 0
      ? StockStatusEnum.OUT_OF_STOCK
      : available <= inventory.lowStockThreshold
        ? StockStatusEnum.LOW_STOCK
        : StockStatusEnum.IN_STOCK;
  return {
    stockStatus,
    availableQuantity: available,
    maxQuantity: Math.max(0, available),
  };
}

/** Maps inventory truth to variant read projection columns. */
export function toVariantStockProjection(inventory: InventoryStockSnapshot): {
  availableQuantity: number;
  stockStatus: StockStatus;
} {
  if (!inventory.trackInventory) {
    return {
      availableQuantity: UNTRACKED_AVAILABLE_QUANTITY,
      stockStatus: StockStatusEnum.IN_STOCK,
    };
  }
  const { stockStatus, availableQuantity } = computeStockStatus(inventory);
  return {
    availableQuantity: Math.max(0, availableQuantity ?? 0),
    stockStatus,
  };
}

export function computeLineTotal(price: string, quantity: number): string {
  return formatMoney(lineTotalMinor(price, quantity));
}
