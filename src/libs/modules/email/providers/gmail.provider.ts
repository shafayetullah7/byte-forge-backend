import { Injectable, Logger } from '@nestjs/common';
import { IEmailProvider } from '../interfaces/email-provider.interface';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { AppEnvService } from '@/_config/app-env/app-env.service';

@Injectable()
export class GmailProvider implements IEmailProvider {
  private transporter: Transporter;
  private readonly logger = new Logger(GmailProvider.name);
  private readonly fromName: string;
  private readonly fromEmail: string;

  constructor(private readonly appEnv: AppEnvService) {
    const host = this.appEnv.MAIL_HOST;
    const port = this.appEnv.MAIL_PORT;
    const secure = this.appEnv.MAIL_SECURE === 'true';
    const user = this.appEnv.MAIL_USER;
    const password = this.appEnv.MAIL_PASSWORD;

    this.fromName = this.appEnv.MAIL_FROM_NAME;
    this.fromEmail = this.appEnv.MAIL_FROM_EMAIL;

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
