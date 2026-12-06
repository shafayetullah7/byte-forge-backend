import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { MediaReferenceService } from '@/modules/media/application/media-reference.service';

@Injectable()
export class ContentMediaService {
  constructor(private readonly media: MediaReferenceService) {}

  async replace(
    ownerId: string,
    previous: string | null,
    next: string | null | undefined,
    tx: DrizzleTx,
  ): Promise<void> {
    if (next === undefined || previous === next) return;

    // Acquire locks consistently even when two shops swap image references.
    const ids = [
      ...new Set([previous, next].filter((id): id is string => Boolean(id))),
    ].sort();
    for (const id of ids) {
      const records = await this.media.findUserMediaReferences([id], {
        tx,
        lock: true,
      });
      if (id !== next) continue;
      if (!this.media.hasAllMediaReferences([id], records)) {
        throw new NotFoundException('Cover image not found');
      }
      if (records.some((record) => record.userId !== ownerId)) {
        throw new ForbiddenException(
          'Cover image does not belong to shop owner',
        );
      }
    }
    if (next) await this.media.incrementMediaUsage([next], tx);
    if (previous) await this.media.decrementMediaUsage([previous], tx);
  }
}
