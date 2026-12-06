import { Injectable } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { MediaRepository } from '../repositories/media.repository';

/** Media-owned operations for attaching user uploads to other domains. */
@Injectable()
export class MediaReferenceService {
  constructor(private readonly mediaRepository: MediaRepository) {}

  checkMediaExistence(mediaIds: string[], tx: DrizzleTx) {
    return this.mediaRepository.checkMediaExistence(mediaIds, tx);
  }

  verifyMediaOwnership(mediaIds: string[], userId: string, tx: DrizzleTx) {
    return this.mediaRepository.verifyMediaOwnership(mediaIds, userId, tx);
  }

  incrementMediaUsage(mediaIds: string[], tx: DrizzleTx) {
    return this.mediaRepository.incrementMediaUsage(mediaIds, tx);
  }

  decrementMediaUsage(mediaIds: string[], tx: DrizzleTx) {
    return this.mediaRepository.decrementMediaUsage(mediaIds, tx);
  }

  async findUserMediaReference(mediaId: string) {
    const record = await this.mediaRepository.findMediaDetailsById(mediaId);
    if (!record) return null;
    return {
      userId: record.userUploadMedia.userId,
      url: record.media.url,
      mimeType: record.media.mimeType,
      size: record.media.size,
    };
  }

  async findUserMediaReferences(
    mediaIds: string[],
    transaction?: { tx: DrizzleTx; lock: boolean },
  ) {
    const records = await this.mediaRepository.findMediaDetailsByIds(
      mediaIds,
      transaction,
    );
    return records.map(({ media, userUploadMedia }) => ({
      id: media.id,
      userId: userUploadMedia.userId,
      url: media.url,
      fileName: media.fileName,
      mimeType: media.mimeType,
      size: media.size,
    }));
  }

  hasAllMediaReferences(requestedIds: string[], records: { id: string }[]) {
    if (requestedIds.length !== records.length) return false;
    const foundIds = new Set(records.map((record) => record.id));
    return requestedIds.every((id) => foundIds.has(id));
  }
}
