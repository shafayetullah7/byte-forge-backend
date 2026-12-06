import { Injectable, Logger } from '@nestjs/common';
import { IEmailProvider } from '../interfaces/email-provider.interface';

@Injectable()
export class ConsoleProvider implements IEmailProvider {
  private readonly logger = new Logger(ConsoleProvider.name);

  // eslint-disable-next-line @typescript-eslint/require-await
  async sendEmail(_options: {
    to: string;
    subject: string;
    text?: string;
    html?: string;
  }): Promise<void> {
    void _options;
    this.logger.log('Email suppressed by console provider (no delivery)');
  }
}
