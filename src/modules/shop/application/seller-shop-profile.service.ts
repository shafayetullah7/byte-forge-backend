import { HttpStatus, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { UpdateVerificationDto } from '../controllers/dto/update-verification.dto';
import { UpdateVerificationDocumentsCommand } from './commands/update-verification-documents.command';
import { GetMyShopQuery } from './queries/get-my-shop.query';
import { GetMyShopVerificationQuery } from './queries/get-my-shop-verification.query';
import { GetShopStatusQuery } from './queries/get-shop-status.query';

/** Required seller profile results; nullable queries remain reusable internally. */
@Injectable()
export class SellerShopProfileService {
  constructor(
    private readonly getShopStatusQuery: GetShopStatusQuery,
    private readonly getMyShopQuery: GetMyShopQuery,
    private readonly getMyShopVerificationQuery: GetMyShopVerificationQuery,
    private readonly updateVerificationDocumentsCommand: UpdateVerificationDocumentsCommand,
    private readonly i18n: I18nService,
  ) {}

  async getStatus(userId: string) {
    return this.requireResult(
      await this.getShopStatusQuery.execute(userId),
      'message.error.shopNotFound',
      'en',
    );
  }

  async getDetails(userId: string, lang: string) {
    return this.requireResult(
      await this.getMyShopQuery.execute(userId, lang),
      'message.error.shopNotFound',
      lang,
    );
  }

  async getVerification(userId: string) {
    return this.requireResult(
      await this.getMyShopVerificationQuery.execute(userId),
      'message.error.shopNotFound',
      'en',
    );
  }

  async updateVerification(
    shopId: string,
    dto: UpdateVerificationDto,
    lang: string,
  ) {
    return this.requireResult(
      await this.updateVerificationDocumentsCommand.execute(shopId, dto, lang),
      'message.error.verificationNotFound',
      lang,
    );
  }

  private requireResult<T>(
    result: T | null,
    messageKey: string,
    lang: string,
  ): T {
    if (!result) {
      throw new CustomException({
        message: this.i18n.t(messageKey, { lang }),
        statusCode: HttpStatus.NOT_FOUND,
        errorCode: ErrorCode.NOT_FOUND,
      });
    }
    return result;
  }
}
