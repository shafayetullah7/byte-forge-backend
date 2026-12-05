import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { DrizzleModule } from './_db/drizzle/drizzle.module';
import {
  AcceptLanguageResolver,
  HeaderResolver,
  I18nModule,
  QueryResolver,
} from 'nestjs-i18n';
import * as path from 'path';
import { ConfigModule } from '@nestjs/config';
import configuration from './_config/configuration';
import { envSchema } from './_config/env.schema';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { HashingModule } from './libs/modules/hashing/hashing.module';
import { CookieModule } from './libs/modules/cookie/cookie.module';
import { ResponseModule } from './libs/modules/response/response.module';

import { EmailModule } from './libs/modules/email/email.module';
import { AppConfigModule } from './libs/modules/app-config/app-config.module';
import { AllExceptionsFilter } from './libs/exception-filters/all.exception.filter';
import { ZodValidationPipe } from 'nestjs-zod';
import { createNativeSchemaPipe } from './libs/schemas/native-schema.pipe';
import { MediaModule } from './modules/media/media.module';
import { CloudinaryModule } from './libs/modules/cloudinary/cloudinary.module';
import { LoggerModule } from './libs/modules/logger/logger.module';
import { UserAuthGuardModule } from './libs/guards/user-auth-guard/user-auth-guard.module';
import { VerifiedUserAuthGuardModule } from './libs/guards/verified-user-auth-guard/verified-user-auth.guard.module';
import { AdminAuthGuardModule } from './libs/guards/admin-auth-guard/admin-auth-guard.module';
import { CartAccessGuardModule } from './libs/guards/cart-access-guard/cart-access-guard.module';
import { SellerShopGuardModule } from './libs/guards/seller-shop-guard/seller-shop.guard.module';
import { EventsModule } from './libs/modules/events/events.module';
import { NotificationModule } from './modules/notification/notification.module';

import { AppEnvModule } from './_config/app-env/app-env.module';
import { JwtModule } from '@nestjs/jwt';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import morgan = require('morgan');
import { GuestTokenMiddleware } from './libs/middleware/guest-token.middleware';
import { PlatformModule } from './modules/platform/platform.module';
import { OrderModule } from './modules/order/order.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CartModule } from './modules/cart/cart.module';
import { PaymentModule } from './modules/payment/payment.module';
import { SubscriptionModule } from './modules/subscription/subscription.module';
import { ShopModule } from './modules/shop/shop.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { ReviewModule } from './modules/review/review.module';
import { ContentModule } from './modules/content/content.module';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { LocationModule } from './modules/location/location.module';
import { SearchModule } from './modules/search/search.module';

@Module({
  imports: [
    JwtModule.register({ global: true }),
    DrizzleModule,
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: {
        path: path.join(__dirname, '/i18n/'),
        watch: true,
      },
      resolvers: [
        new HeaderResolver(['x-locale']), // Read x-locale header from frontend
        { use: QueryResolver, options: ['lang'] },
        AcceptLanguageResolver,
      ],
    }),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV || 'development'}`, '.env'],
      load: [configuration],
      validate: (config) => envSchema.parse(config),
      expandVariables: true,
    }),
    MediaModule,
    HashingModule,
    CookieModule,
    ResponseModule,
    EmailModule,
    AppConfigModule,
    CloudinaryModule,
    LoggerModule,
    UserAuthGuardModule,
    VerifiedUserAuthGuardModule,
    AdminAuthGuardModule,
    CartAccessGuardModule,
    SellerShopGuardModule,
    EventsModule,
    NotificationModule,
    AppEnvModule,
    PlatformModule,
    OrderModule,
    InventoryModule,
    CartModule,
    PaymentModule,
    SubscriptionModule,
    ShopModule,
    CatalogModule,
    ReviewModule,
    ContentModule,
    AuthModule,
    UserModule,
    LocationModule,
    SearchModule,
  ],
  controllers: [],
  providers: [
    GuestTokenMiddleware,
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    // {
    //   provide: APP_FILTER,
    //   useClass: HttpExceptionFilter,
    // },
    // {
    //   provide: APP_FILTER,
    //   useClass: ZodExceptionFilter,
    // },
    // {
    //   provide: APP_FILTER,
    //   useClass: DrizzleExceptionFilter,
    // },
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_PIPE,
      useFactory: createNativeSchemaPipe,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(GuestTokenMiddleware).forRoutes('*path');

    consumer
      .apply(
        morgan(
          ':date[iso] :method :url :status :response-time ms - :res[content-length]',
          {
            // Skip logging successful responses in production to reduce noise
            skip: (req, res) => {
              if (process.env.NODE_ENV === 'production') {
                return res.statusCode < 400; // Only log errors in production
              }
              return false; // Log everything in development
            },
          },
        ),
      )
      .forRoutes('*path');
  }
}
