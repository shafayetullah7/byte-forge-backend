import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import * as bcrypt from 'bcrypt';

@Injectable()
export class HashingService {
  private readonly saltRounds: number;
  constructor(config: AppConfigService) {
    const saltRounds = config.saltRounds;
    if (!saltRounds) {
      throw new InternalServerErrorException('Salt round not provided');
    }
    this.saltRounds = saltRounds;
  }

  async hash(plainText: string): Promise<string> {
    return await bcrypt.hash(plainText, this.saltRounds);
  }

  async compare(plainText: string, hash: string): Promise<boolean> {
    return await bcrypt.compare(plainText, hash);
  }
}
