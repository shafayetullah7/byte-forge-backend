import { Injectable, NotFoundException } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import { isUuid } from '@/libs/utils/is-uuid.util';
import { TagGroupAdminRepository } from '../../repositories/tag-group-admin.repository';

@Injectable()
export class GetAdminTagGroupByIdQuery {
  constructor(
    private readonly tagGroupAdminRepository: TagGroupAdminRepository,
  ) {}

  async execute(id: string, lang: string, tx?: DrizzleTx) {
    const group = await this.tagGroupAdminRepository.findByIdOrSlug(id, tx);
    if (!group) {
      throw new NotFoundException(
        `Tag Group with ${isUuid(id) ? 'ID' : 'slug'} '${id}' not found`,
      );
    }

    const translation = resolveTranslation(group.translations, lang);
    return {
      ...group,
      name: translation?.name ?? 'Unnamed Group',
    };
  }
}
