import { Injectable, NotFoundException } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { isUuid } from '@/libs/utils/is-uuid.util';
import { TagAdminRepository } from '../../repositories/tag-admin.repository';

@Injectable()
export class GetAdminTagByIdQuery {
  constructor(private readonly tagAdminRepository: TagAdminRepository) {}

  async execute(id: string, tx?: DrizzleTx) {
    const tag = await this.tagAdminRepository.findByIdOrSlug(id, tx);
    if (!tag) {
      throw new NotFoundException(
        `Tag with ${isUuid(id) ? 'ID' : 'slug'} '${id}' not found`,
      );
    }
    return tag;
  }
}
