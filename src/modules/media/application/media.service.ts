import { getCloudinaryResourceType } from '@/libs/modules/cloudinary/cloudinary-upload.options';
import { validateMediaUpload } from './media-upload-validation.util';
import { CloudinaryService } from '@/libs/modules/cloudinary/cloudinary.service';
import { AppLoggerService } from '@/libs/modules/logger/app.logger.service';
import { TAuthenticUser } from '@/libs/types';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  cloudinaryMediaTable,
  mediaTable,
  TNewMedia,
  userUploadMediaTable,
} from '@/_db/drizzle/schema';
import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { UploadApiResponse } from 'cloudinary';
import { and, asc, eq, getTableColumns, gt, inArray, SQL } from 'drizzle-orm';
import { PgTransaction } from 'drizzle-orm/pg-core';
import { MediaRepository } from '../repositories/media.repository';
import {
  AllowedMimeType,
  TAllowedMimeType,
} from '@/_db/drizzle/enum/mime.type.enum';
import { DrizzleTx } from '@/_db/drizzle/types';
import { resolveSellerUploadFolder } from './media-upload-folder.util';

type QueryOptions = {
  userId?: string;
  used?: boolean;
  mediaIds?: string[];
  transactionInfo?: {
    transaction?: PgTransaction<any, any, any>;
    lock?: boolean;
  };
};

@Injectable()
export class MediaService {
  constructor(
    private readonly cloudinaryService: CloudinaryService,
    private readonly mediaRepository: MediaRepository,
    private readonly db: DrizzleService,
    private readonly logger: AppLoggerService,
  ) {}

  async saveFile(payload: {
    file: Express.Multer.File;
    authenticUser: TAuthenticUser;
    folder?: string;
  }) {
    const { file, authenticUser, folder } = payload;
    validateMediaUpload(file, Object.values(AllowedMimeType), 3 * 1024 * 1024);
    const uploadFolder = resolveSellerUploadFolder(
      authenticUser.user.id,
      folder,
    );

    let cloudinaryUpload: UploadApiResponse;
    try {
      cloudinaryUpload = await this.cloudinaryService.uploadFile(file, {
        folder: uploadFolder,
      });
    } catch (e) {
      this.logger.error(`could not upload Cloudinary file`, e);
      throw new InternalServerErrorException(
        'Failed to upload file to Cloudinary',
      );
    }

    try {
      const mediaData: TNewMedia = {
        fileName: file.originalname,
        mimeType: file.mimetype as TAllowedMimeType,
        size: file.size,
        url: cloudinaryUpload.secure_url,
      };
      const media = await this.db.client.transaction(async (tx) => {
        const createdMedia = await this.mediaRepository.createMedia(
          {
            media: mediaData,
            userId: authenticUser.user.id,
            cloudinary: {
              publicKey: cloudinaryUpload.public_id,
            },
          },
          tx,
        );
        return createdMedia;
      });

      return media;
    } catch (e) {
      this.logger.error(
        `could not upload Cloudinary file ${cloudinaryUpload.public_id}`,
        e,
      );
      try {
        await this.cloudinaryService.deleteFile(
          cloudinaryUpload.public_id,
          getCloudinaryResourceType(file.mimetype, cloudinaryUpload.secure_url),
        );
        this.logger.warn(
          `Rolled back Cloudinary file: ${cloudinaryUpload.public_id}`,
        );
      } catch (deleteError) {
        this.logger.error(
          `Rollback failed — could not delete Cloudinary file ${cloudinaryUpload.public_id}`,
          deleteError,
        );
      }

      throw new InternalServerErrorException(
        'Failed to save file record in database',
      );
    }
  }

  async deleteMedia(
    mediaId: string,
    authenticUser: TAuthenticUser,
  ): Promise<void> {
    try {
      await this.db.client.transaction(async (tx) => {
        const mediaRecord = await this.mediaRepository.findMediaDetailsById(
          mediaId,
          {
            tx,
            lock: true,
          },
        );

        if (
          !mediaRecord ||
          mediaRecord.userUploadMedia.userId !== authenticUser.user.id
        ) {
          throw new NotFoundException('Media not found');
        }
        if (mediaRecord.media.usesCount > 0) {
          throw new ForbiddenException('File is already in use');
        }
        const { media, cloudinaryMedia } = mediaRecord;
        await this.mediaRepository.deleteMedia(media.id, tx);

        if (cloudinaryMedia?.id) {
          await this.cloudinaryService.deleteFile(
            cloudinaryMedia.publicKey,
            getCloudinaryResourceType(media.mimeType, media.url),
          );
        }
      });
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      this.logger.error('Failed to delete media resource', error);
      throw new InternalServerErrorException('Failed to delete media resource');
    }
  }

  async getAllMedia(authenticUser: TAuthenticUser) {
    const mediaRecords = await this.db.client
      .select({
        media: getTableColumns(mediaTable),
        userUploadMedia: getTableColumns(userUploadMediaTable),
        cloudinaryMedia: getTableColumns(cloudinaryMediaTable),
      })
      .from(mediaTable)
      .innerJoin(
        userUploadMediaTable,
        eq(mediaTable.id, userUploadMediaTable.mediaId),
      )
      .leftJoin(
        cloudinaryMediaTable,
        eq(mediaTable.id, cloudinaryMediaTable.mediaId),
      )
      .where(eq(userUploadMediaTable.userId, authenticUser.user.id));

    return mediaRecords;
  }

  async getUserMedia(queryOptions: QueryOptions) {
    const { transactionInfo = {}, used, userId, mediaIds } = queryOptions;
    const { transaction, lock } = transactionInfo;
    if (mediaIds?.length === 0) return [];

    const executor = transaction || this.db.client;

    const conditions: SQL[] = [];

    if (mediaIds?.length) {
      conditions.push(inArray(mediaTable.id, mediaIds));
    }
    if (userId) {
      conditions.push(eq(userUploadMediaTable.userId, userId));
    }
    if (used !== undefined) {
      if (used) {
        conditions.push(gt(mediaTable.usesCount, 0));
      } else {
        conditions.push(eq(mediaTable.usesCount, 0));
      }
    }
    const query = executor
      .select({
        media: getTableColumns(mediaTable),
        userUploadMedia: getTableColumns(userUploadMediaTable),
      })
      .from(mediaTable)
      .innerJoin(
        userUploadMediaTable,
        eq(mediaTable.id, userUploadMediaTable.mediaId),
      )
      .where(and(...conditions));

    const mediaRecords = await (
      lock
        ? query.orderBy(asc(mediaTable.id)).for('update', { of: mediaTable })
        : query
    ).execute();
    return mediaRecords;
  }

  async useMedia(
    payload: {
      mediaIds: string[];
      userId: string;
      validMimeTypes: TAllowedMimeType[];
    },
    tx: DrizzleTx,
  ) {
    const { mediaIds, userId, validMimeTypes } = payload;
    if (mediaIds.length === 0) return;
    const mediaRecords = await this.getUserMedia({
      mediaIds,
      userId,
      transactionInfo: {
        transaction: tx,
        lock: true,
      },
    });

    const mediaRecordMap = mediaRecords.reduce<
      Record<string, (typeof mediaRecords)[number] | undefined>
    >((map, record) => {
      map[record.media.id] = record;
      return map;
    }, {});

    mediaIds.forEach((mediaId) => {
      if (!mediaRecordMap[mediaId]) {
        throw new NotFoundException(
          `Media record with id ${mediaId} not found`,
        );
      }
    });

    const plainMediaRecords = mediaRecords.map((record) => record.media);

    if (
      !this.mediaRepository.areValidMediaType(plainMediaRecords, validMimeTypes)
    ) {
      throw new ForbiddenException('File type is not allowed');
    }

    if (this.mediaRepository.areMediaUsed(plainMediaRecords)) {
      throw new ForbiddenException('File is already in use');
    }

    // Increment usage count instead of setting usedAt
    return this.mediaRepository.incrementMediaUsage(mediaIds, tx);
  }
}
