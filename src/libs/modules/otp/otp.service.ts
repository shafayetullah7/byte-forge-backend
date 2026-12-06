import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';

@Injectable()
export class OtpService {
  /**
   * Generate a 6-digit numeric OTP (used by admin registration approval flow).
   */
  generateOtp(): string {
    return randomInt(100_000, 1_000_000).toString();
  }
}
