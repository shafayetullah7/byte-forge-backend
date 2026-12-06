import { Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { GmailProvider } from './providers/gmail.provider';
import { ConsoleProvider } from './providers/console.provider';
import { AppConfigModule } from '@/libs/modules/app-config/app-config.module';
import { EmailDispatchListener } from './listeners/email-dispatch.listener';
import { EmailCopyService } from './services/email-copy.service';
import { EmailTemplateService } from './services/email-template.service';

@Module({
  imports: [AppConfigModule],
  providers: [
    EmailService,
    GmailProvider,
    ConsoleProvider,
    EmailDispatchListener,
    EmailCopyService,
    EmailTemplateService,
  ],
  exports: [EmailService, EmailTemplateService],
})
export class EmailModule {}
