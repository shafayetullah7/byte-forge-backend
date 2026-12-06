import { Injectable, Logger } from '@nestjs/common';
import { IEmailProvider } from '../interfaces/email-provider.interface';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';

@Injectable()
export class GmailProvider implements IEmailProvider {
  private transporter: Transporter;
  private readonly logger = new Logger(GmailProvider.name);
  private readonly fromName: string;
  private readonly fromEmail: string;

  constructor(private readonly appConfig: AppConfigService) {
    const host = this.appConfig.mailHost;
    const port = this.appConfig.mailPort;
    const secure = this.appConfig.mailSecure === 'true';
    const user = this.appConfig.mailUser;
    const password = this.appConfig.mailPassword;

    this.fromName = this.appConfig.mailFromName;
    this.fromEmail = this.appConfig.mailFromEmail;

    if (!user || !password) {
      this.logger.warn(
        'Email credentials not configured. Emails will not be sent.',
      );
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 60_000,
      auth: {
        user,
        pass: password,
      },
    });
  }

  async sendEmail(options: {
    to: string;
    subject: string;
    text?: string;
    html?: string;
  }): Promise<void> {
    try {
      const result: unknown = await this.transporter.sendMail({
        from: { name: this.fromName, address: this.fromEmail },
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      if (
        !result ||
        typeof result !== 'object' ||
        !('accepted' in result) ||
        !Array.isArray(result.accepted) ||
        result.accepted.length === 0 ||
        ('rejected' in result &&
          Array.isArray(result.rejected) &&
          result.rejected.length > 0)
      ) {
        throw new Error('SMTP server did not accept all recipients');
      }
      this.logger.log('Email accepted by SMTP server');
    } catch (error) {
      this.logger.error('SMTP email delivery failed');
      throw error;
    }
  }
}
