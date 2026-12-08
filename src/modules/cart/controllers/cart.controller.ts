import { AddToCartDtoSchema } from '@/modules/cart/controllers/dto/add-to-cart.dto';
import { CartItemIdParamsDtoSchema } from '@/modules/cart/controllers/dto/cart-item-id.params.dto';
import { UpdateCartItemDtoSchema } from '@/modules/cart/controllers/dto/update-cart-item.dto';
import { BulkUpdateCartItemsDtoSchema } from '@/modules/cart/controllers/dto/bulk-update-items.dto';
import { BulkRemoveCartItemsDtoSchema } from '@/modules/cart/controllers/dto/bulk-remove-items.dto';
import { MergeCartDtoSchema } from '@/modules/cart/controllers/dto/merge-cart.dto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { I18nLang, I18nService } from 'nestjs-i18n';
import { CartAccessGuard } from '@/libs/guards/cart-access-guard/cart-access.guard';
import { CartContextParam } from '@/libs/decorators/cart-context.decorator';
import { CartContext as CartContextType } from '@/libs/types/cart-context.type';
import { ResponseService } from '@/libs/modules/response/response.service';
import {
  ApiCartAuth,
  ApiCartCsrf,
  ApiSuccessSchema,
} from '@/libs/decorators/swagger.decorators';
import {
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
} from '@/libs/decorators/api-error.decorator';
import { CartFacade } from '../application/cart.facade';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { CartItemIdParamsDto } from './dto/cart-item-id.params.dto';
import { BulkUpdateCartItemsDto } from './dto/bulk-update-items.dto';
import { BulkRemoveCartItemsDto } from './dto/bulk-remove-items.dto';
import { MergeCartDto } from './dto/merge-cart.dto';
import { z } from 'zod';
import {
  BulkRemoveCartSchema,
  BulkUpdateCartSchema,
  CartCountSchema,
  CartItemSchema,
  CartSchema,
  CartValidationSchema,
  MergeCartSchema,
} from './dto/cart-response.schemas';

@ApiTags('🛒 Cart Management')
@Controller({ path: 'user/buyer/cart', version: '1' })
export class CartController {
  constructor(
    private readonly cartFacade: CartFacade,
    private readonly responseService: ResponseService,
    private readonly i18n: I18nService,
  ) {}

  @ApiCartAuth()
  @ApiOperation({
    summary: 'Get current cart',
    description:
      "Returns the authenticated user's cart with all items, totals, stock status, and variant attributes",
  })
  @ApiSuccessSchema(200, CartSchema.nullable(), 'Cart retrieved successfully')
  @ApiUnauthorizedResponse()
  @Get()
  @UseGuards(CartAccessGuard)
  async getCart(
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const cart = await this.cartFacade.getCart(cartContext, lang);

    if (!cart) {
      return this.responseService.success({
        message: this.i18n.t('message.success.cartRetrieved', { lang }),
        data: null,
      });
    }

    return this.responseService.success({
      message: this.i18n.t('message.success.cartRetrieved', { lang }),
      data: cart,
    });
  }

  @ApiCartAuth()
  @ApiOperation({
    summary: 'Get cart count',
    description:
      'Returns a lightweight cart summary with item count and total quantity. Used for navbar badge display.',
  })
  @ApiSuccessSchema(200, CartCountSchema, 'Cart count retrieved successfully')
  @ApiUnauthorizedResponse()
  @Get('count')
  @UseGuards(CartAccessGuard)
  async getCartCount(
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const count = await this.cartFacade.getCartCount(cartContext);

    return this.responseService.success({
      message: this.i18n.t('message.success.cartRetrieved', { lang }),
      data: count,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Add item to cart',
    description:
      "Adds a product variant to the user's cart. If the variant already exists in the cart, the quantity is incremented.",
  })
  @ApiSuccessSchema(201, CartItemSchema, 'Item added to cart successfully')
  @ApiBadRequestResponse(
    'Validation failed / Insufficient stock / Product unavailable',
  )
  @ApiUnauthorizedResponse()
  @ApiNotFoundResponse('Product variant not found')
  @Post('items')
  @UseGuards(CartAccessGuard)
  async addToCart(
    @Body({ schema: AddToCartDtoSchema }) dto: AddToCartDto,
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const item = await this.cartFacade.addToCart(cartContext, dto, lang);

    return this.responseService.success({
      message: this.i18n.t('message.success.itemAddedToCart', { lang }),
      data: item,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Bulk update cart items',
    description:
      'Updates quantities of multiple cart items in a single request. Set quantity to 0 to remove an item.',
  })
  @ApiSuccessSchema(
    200,
    BulkUpdateCartSchema,
    'Cart items updated successfully',
  )
  @ApiUnauthorizedResponse()
  @ApiBadRequestResponse('Validation failed')
  @Patch('items/bulk')
  @UseGuards(CartAccessGuard)
  async bulkUpdateCartItems(
    @Body({ schema: BulkUpdateCartItemsDtoSchema }) dto: BulkUpdateCartItemsDto,
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const result = await this.cartFacade.bulkUpdateCartItems(
      cartContext,
      dto,
      lang,
    );

    return this.responseService.success({
      message: this.i18n.t('message.success.cartItemsBulkUpdated', { lang }),
      data: result,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Bulk remove cart items',
    description: 'Removes multiple items from the cart in a single request',
  })
  @ApiSuccessSchema(
    200,
    BulkRemoveCartSchema,
    'Cart items removed successfully',
  )
  @ApiUnauthorizedResponse()
  @ApiBadRequestResponse('Validation failed')
  @Delete('items/bulk')
  @UseGuards(CartAccessGuard)
  async bulkRemoveCartItems(
    @Body({ schema: BulkRemoveCartItemsDtoSchema }) dto: BulkRemoveCartItemsDto,
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const result = await this.cartFacade.bulkRemoveCartItems(cartContext, dto);

    return this.responseService.success({
      message: this.i18n.t('message.success.cartItemsBulkRemoved', { lang }),
      data: result,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Update cart item quantity',
    description: 'Updates the quantity of an existing cart item',
  })
  @ApiSuccessSchema(200, CartItemSchema, 'Cart item updated successfully')
  @ApiBadRequestResponse(
    'Validation failed / Insufficient stock / Product unavailable',
  )
  @ApiUnauthorizedResponse()
  @ApiNotFoundResponse('Cart item not found')
  @ApiForbiddenResponse('Permission denied')
  @Patch('items/:itemId')
  @UseGuards(CartAccessGuard)
  async updateCartItem(
    @Param({ schema: CartItemIdParamsDtoSchema }) params: CartItemIdParamsDto,
    @Body({ schema: UpdateCartItemDtoSchema }) dto: UpdateCartItemDto,
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const item = await this.cartFacade.updateCartItem(
      cartContext,
      params.itemId,
      dto,
      lang,
    );

    return this.responseService.success({
      message: this.i18n.t('message.success.cartItemUpdated', { lang }),
      data: item,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Remove item from cart',
    description: "Removes a specific item from the user's cart",
  })
  @ApiSuccessSchema(200, z.null(), 'Item removed from cart successfully')
  @ApiUnauthorizedResponse()
  @ApiNotFoundResponse('Cart item not found')
  @ApiForbiddenResponse('Permission denied')
  @Delete('items/:itemId')
  @UseGuards(CartAccessGuard)
  async removeCartItem(
    @Param({ schema: CartItemIdParamsDtoSchema }) params: CartItemIdParamsDto,
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    await this.cartFacade.removeCartItem(cartContext, params.itemId);

    return this.responseService.success({
      message: this.i18n.t('message.success.cartItemRemoved', { lang }),
      data: null,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Clear entire cart',
    description: "Removes all items from the user's cart",
  })
  @ApiSuccessSchema(200, z.null(), 'Cart cleared successfully')
  @ApiUnauthorizedResponse()
  @ApiNotFoundResponse('Cart not found')
  @Delete()
  @UseGuards(CartAccessGuard)
  async clearCart(
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    await this.cartFacade.clearCart(cartContext);

    return this.responseService.success({
      message: this.i18n.t('message.success.cartCleared', { lang }),
      data: null,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Validate cart',
    description:
      'Checks if all items in the cart are still available and purchasable. Useful before checkout.',
  })
  @ApiSuccessSchema(201, CartValidationSchema, 'Cart validated successfully')
  @ApiUnauthorizedResponse()
  @Post('validate')
  @UseGuards(CartAccessGuard)
  async validateCart(
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const result = await this.cartFacade.validateCart(cartContext, lang);

    return this.responseService.success({
      message: this.i18n.t('message.success.cartValidated', { lang }),
      data: result,
    });
  }

  @ApiCartAuth()
  @ApiCartCsrf()
  @ApiOperation({
    summary: 'Merge guest cart items',
    description:
      'Merges locally stored items into the resolved guest or signed-in cart.',
  })
  @ApiSuccessSchema(201, MergeCartSchema, 'Cart merged successfully')
  @ApiUnauthorizedResponse()
  @ApiBadRequestResponse('Validation failed')
  @Post('merge')
  @UseGuards(CartAccessGuard)
  async mergeCart(
    @Body({ schema: MergeCartDtoSchema }) dto: MergeCartDto,
    @CartContextParam() cartContext: CartContextType,
    @I18nLang() lang: string,
  ) {
    const result = await this.cartFacade.mergeCart(cartContext, dto, lang);

    return this.responseService.success({
      message: this.i18n.t('message.success.cartMerged', { lang }),
      data: result,
    });
  }
}
