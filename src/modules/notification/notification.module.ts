import { Module } from '@nestjs/common';
import { EmailModule } from '@/libs/modules/email/email.module';
import { AppConfigModule } from '@/libs/modules/app-config/app-config.module';
import { ShopModule } from '@/modules/shop/shop.module';
import { UserModule } from '@/modules/user/user.module';
import { TransactionalEmailListener } from './application/listeners/transactional-email.listener';
import { NotificationRecipientService } from './application/services/notification-recipient.service';
import { TransactionalEmailService } from './application/services/transactional-email.service';

@Module({
  imports: [EmailModule, AppConfigModule, UserModule, ShopModule],
  providers: [
    TransactionalEmailListener,
    NotificationRecipientService,
    TransactionalEmailService,
  ],
})
export class NotificationModule {}
