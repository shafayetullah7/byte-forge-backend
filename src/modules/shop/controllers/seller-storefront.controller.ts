import { UpdateStorefrontProfileDtoSchema } from '@/modules/shop/controllers/dto/update-storefront-profile.dto';
import { ReplaceStorefrontListDtoSchema } from '@/modules/shop/controllers/dto/replace-storefront-list.dto';
import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { I18nLang, I18nService } from 'nestjs-i18n';
import { VerifiedUserAuthGuard } from '@/libs/guards/verified-user-auth-guard/verified-user-auth.guard';
import { SellerShopGuard } from '@/libs/guards/seller-shop-guard/seller-shop.guard';
import { AuthenticShop } from '@/libs/decorators/authentic-shop.decorator';
import { TAuthorizedShop } from '@/libs/types';
import { ResponseService } from '@/libs/modules/response/response.service';
import { ApiAuth } from '@/libs/decorators/swagger.decorators';
import {
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
} from '@/libs/decorators/api-error.decorator';
import {
  ReplaceValuePointsCommand,
  ReplaceWhyChooseUsCommand,
  UpdateStorefrontProfileCommand,
} from '../application/commands';
import { GetStorefrontQuery } from '../application/queries';
import { ReplaceStorefrontListDto } from './dto/replace-storefront-list.dto';
import { UpdateStorefrontProfileDto } from './dto/update-storefront-profile.dto';

@ApiTags('🏪 Seller - Storefront')
@Controller({ path: 'user/seller/storefront', version: '1' })
export class SellerStorefrontController {
  constructor(
    private readonly getStorefrontQuery: GetStorefrontQuery,
    private readonly updateStorefrontProfileCommand: UpdateStorefrontProfileCommand,
    private readonly replaceWhyChooseUsCommand: ReplaceWhyChooseUsCommand,
    private readonly replaceValuePointsCommand: ReplaceValuePointsCommand,
    private readonly responseService: ResponseService,
    private readonly i18n: I18nService,
  ) {}

  @ApiAuth()
  @ApiOperation({ summary: 'Get seller storefront content' })
  @ApiResponse({ status: 200, description: 'Storefront retrieved' })
  @ApiUnauthorizedResponse()
  @Get()
  @UseGuards(VerifiedUserAuthGuard, SellerShopGuard)
  async getStorefront(
    @AuthenticShop() shop: TAuthorizedShop,
    @I18nLang() lang: string,
  ) {
    const data = await this.getStorefrontQuery.execute(shop.id, lang);
    return this.responseService.success({
      message: this.i18n.t('message.success.storefrontRetrieved', {
        lang,
        defaultValue: 'Storefront retrieved successfully',
      }),
      data,
    });
  }

  @ApiAuth()
  @ApiOperation({ summary: 'Update storefront profile copy' })
  @ApiResponse({ status: 200, description: 'Storefront profile updated' })
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  @Put('profile')
  @UseGuards(VerifiedUserAuthGuard, SellerShopGuard)
  async updateProfile(
    @AuthenticShop() shop: TAuthorizedShop,
    @Body({ schema: UpdateStorefrontProfileDtoSchema })
    dto: UpdateStorefrontProfileDto,
    @I18nLang() lang: string,
  ) {
    const data = await this.updateStorefrontProfileCommand.execute(
      shop.id,
      dto,
      lang,
    );
    return this.responseService.success({
      message: this.i18n.t('message.success.storefrontProfileUpdated', {
        lang,
        defaultValue: 'Storefront profile updated successfully',
      }),
      data,
    });
  }

  @ApiAuth()
  @ApiOperation({ summary: 'Replace why choose us list' })
  @ApiResponse({ status: 200, description: 'Why choose us updated' })
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  @Put('why-choose-us')
  @UseGuards(VerifiedUserAuthGuard, SellerShopGuard)
  async replaceWhyChooseUs(
    @AuthenticShop() shop: TAuthorizedShop,
    @Body({ schema: ReplaceStorefrontListDtoSchema })
    dto: ReplaceStorefrontListDto,
    @I18nLang() lang: string,
  ) {
    const data = await this.replaceWhyChooseUsCommand.execute(
      shop.id,
      dto,
      lang,
    );
    return this.responseService.success({
      message: this.i18n.t('message.success.storefrontWhyChooseUsUpdated', {
        lang,
        defaultValue: 'Why choose us updated successfully',
      }),
      data,
    });
  }

  @ApiAuth()
  @ApiOperation({ summary: 'Replace value points list' })
  @ApiResponse({ status: 200, description: 'Value points updated' })
  @ApiBadRequestResponse()
  @ApiUnauthorizedResponse()
  @Put('value-points')
  @UseGuards(VerifiedUserAuthGuard, SellerShopGuard)
  async replaceValuePoints(
    @AuthenticShop() shop: TAuthorizedShop,
    @Body({ schema: ReplaceStorefrontListDtoSchema })
    dto: ReplaceStorefrontListDto,
    @I18nLang() lang: string,
  ) {
    const data = await this.replaceValuePointsCommand.execute(
      shop.id,
      dto,
      lang,
    );
    return this.responseService.success({
      message: this.i18n.t('message.success.storefrontValuePointsUpdated', {
        lang,
        defaultValue: 'Value points updated successfully',
      }),
      data,
    });
  }
}
