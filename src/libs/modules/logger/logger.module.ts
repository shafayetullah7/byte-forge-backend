import { Global, Module } from '@nestjs/common';
import { AppConfigModule } from '@/libs/modules/app-config/app-config.module';
import { AppLoggerService } from './app.logger.service';

@Global()
@Module({
  imports: [AppConfigModule],
  providers: [AppLoggerService],
  exports: [AppLoggerService],
})
export class LoggerModule {}
