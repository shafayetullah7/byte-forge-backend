import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { CloudinaryProvider } from './cloudinary.provider';
import { UploadApiResponse } from 'cloudinary';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import {
  buildCloudinaryUploadOptions,
  type CloudinaryResourceType,
} from './cloudinary-upload.options';

const CLOUDINARY_TIMEOUT_MS = 30_000;

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private readonly cloudinaryProvider: CloudinaryProvider) {}

  /**
   * Upload a single file buffer or stream
   */
  async uploadFile(
    file: Express.Multer.File,
    options?: { folder?: string },
  ): Promise<UploadApiResponse> {
    try {
      const uploadOptions = buildCloudinaryUploadOptions(
        file.mimetype,
        options?.folder,
      );
      return await this.uploadToCloudinary(file.buffer, uploadOptions);
    } catch {
      this.logger.error('Cloudinary upload failed');
      throw CustomException.create({
        message: 'Failed to upload file to media server',
        errorCode: ErrorCode.SERVICE_UNAVAILABLE,
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      });
    }
  }

  /**
   * Upload multiple files
   */
  async uploadFiles(
    files: Express.Multer.File[],
    folder?: string,
  ): Promise<UploadApiResponse[]> {
    const uploads = files.map((file) => this.uploadFile(file, { folder }));
    return Promise.all(uploads);
  }

  /**
   * Delete a file by public_id
   */
  async deleteFile(
    publicId: string,
    resourceType: CloudinaryResourceType = 'image',
  ): Promise<void> {
    try {
      // The SDK accepts the network timeout in its runtime options, while
      // the destroy overload only declares its resource-specific fields.
      const options = {
        resource_type: resourceType,
        invalidate: true,
        timeout: CLOUDINARY_TIMEOUT_MS,
      };
      const response: unknown =
        await this.cloudinaryProvider.client.uploader.destroy(
          publicId,
          options,
        );
      if (
        !response ||
        typeof response !== 'object' ||
        !('result' in response) ||
        (response.result !== 'ok' && response.result !== 'not found')
      ) {
        throw new Error('Cloudinary did not confirm deletion');
      }
    } catch {
      this.logger.error('Cloudinary deletion failed');
      throw CustomException.create({
        message: 'Failed to delete media from media server',
        errorCode: ErrorCode.SERVICE_UNAVAILABLE,
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      });
    }
  }

  /**
   * Internal helper to upload buffer to Cloudinary
   */
  private uploadToCloudinary(
    buffer: Buffer,
    options: ReturnType<typeof buildCloudinaryUploadOptions>,
  ): Promise<UploadApiResponse> {
    return new Promise((resolve, reject) => {
      const cloudinaryClient = this.cloudinaryProvider.client;
      const uploadStream = cloudinaryClient.uploader.upload_stream(
        { ...options, timeout: CLOUDINARY_TIMEOUT_MS },
        (error: unknown, result) => {
          if (error) {
            // wrap unknown error safely
            return reject(
              new Error(
                error instanceof Error
                  ? error.message
                  : 'Unknown Cloudinary error',
              ),
            );
          }
          if (!result?.public_id || !result.secure_url) {
            return reject(new Error('Incomplete Cloudinary upload response'));
          }
          resolve(result);
        },
      );
      uploadStream.once('error', reject);
      uploadStream.end(buffer);
    });
  }
}
