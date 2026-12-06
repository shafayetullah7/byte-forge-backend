import { Module } from '@nestjs/common';
import { OrderVariantReferenceQuery } from './application/queries/order-variant-reference.query';

/** Narrow order read API; does not depend on the full OrderModule. */
@Module({
  providers: [OrderVariantReferenceQuery],
  exports: [OrderVariantReferenceQuery],
})
export class OrderVariantReferenceModule {}
