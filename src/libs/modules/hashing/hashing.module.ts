import { Global, Module } from '@nestjs/common';
import { AppConfigModule } from '@/libs/modules/app-config/app-config.module';
import { HashingService } from './hashing.service';

@Global()
@Module({
  imports: [AppConfigModule],
  providers: [HashingService],
  exports: [HashingService],
})
export class HashingModule {}
