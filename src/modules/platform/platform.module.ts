import { Module } from '@nestjs/common';
import { DrizzleModule } from '@/_db/drizzle/drizzle.module';
import { ContentModule } from '@/modules/content/content.module';
import { ShopModule } from '@/modules/shop/shop.module';
import { UserModule } from '@/modules/user/user.module';
import { OrderModule } from '@/modules/order/order.module';
import { GetAdminUserQuery } from './application/queries/get-admin-user.query';
import { AdminUsersController } from './controllers/admin-users.controller';
import {
  CreateLanguageCommand,
  UpdateLanguageCommand,
} from './application/commands';
import {
  GetSellerAnalyticsOverviewQuery,
  ListLanguagesQuery,
} from './application/queries';
import {
  AdminLanguagesController,
  HealthController,
  SellerAnalyticsController,
} from './controllers';
import { LanguageRepository, SellerAnalyticsRepository } from './repositories';

@Module({
  imports: [DrizzleModule, ShopModule, ContentModule, UserModule, OrderModule],
  controllers: [
    AdminUsersController,
    HealthController,
    AdminLanguagesController,
    SellerAnalyticsController,
  ],
  providers: [
    GetAdminUserQuery,
    LanguageRepository,
    SellerAnalyticsRepository,
    ListLanguagesQuery,
    CreateLanguageCommand,
    UpdateLanguageCommand,
    GetSellerAnalyticsOverviewQuery,
  ],
})
export class PlatformModule {}
