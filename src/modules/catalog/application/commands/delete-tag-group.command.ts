import { BadRequestException, Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { TagGroupAdminRepository } from '../../repositories/tag-group-admin.repository';
import { TagGroupRepository } from '../../repositories/tag-group.repository';
import { GetAdminTagGroupByIdQuery } from '../queries/get-admin-tag-group-by-id.query';

@Injectable()
export class DeleteTagGroupCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly tagGroupRepository: TagGroupRepository,
    private readonly tagGroupAdminRepository: TagGroupAdminRepository,
    private readonly getAdminTagGroupByIdQuery: GetAdminTagGroupByIdQuery,
  ) {}

  async execute(id: string, lang: string) {
    await this.db.transaction(async (tx) => {
      await this.tagGroupRepository.lockTaxonomy(tx);
      const group = await this.getAdminTagGroupByIdQuery.execute(id, lang, tx);

      const hasTags = await this.tagGroupAdminRepository.hasActiveTags(
        group.id,
        tx,
      );
      if (hasTags) {
        throw new BadRequestException(
          'Cannot delete Tag Group. It currently contains active tags.',
        );
      }

      await this.tagGroupRepository.softDelete(group.id, tx);
    });
  }
}
