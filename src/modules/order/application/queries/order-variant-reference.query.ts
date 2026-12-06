import { Injectable } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { hasOrderVariantReferences } from '../../repositories/order-variant-reference.read';

/** Transaction-aware order reference check for catalog variant lifecycle. */
@Injectable()
export class OrderVariantReferenceQuery {
  hasReferences(variantId: string, tx: DrizzleTx): Promise<boolean> {
    return hasOrderVariantReferences(variantId, tx);
  }
}
