import { Injectable, NotImplementedException } from '@nestjs/common';

/** Deletion requires order and inventory retention rules. */
@Injectable()
export class DeleteShopCommand {
  execute(_shopId: string, _lang: string): Promise<void> {
    throw new NotImplementedException('Shop deletion is not supported yet');
  }
}
