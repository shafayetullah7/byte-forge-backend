import { Injectable, LoggerService } from '@nestjs/common';
import * as winston from 'winston';

function safeLogLine(value: string): string {
  return value.replace(/[\r\n\t]/g, ' ').slice(0, 4096);
}

interface LogInfo {
  level: string;
  message: unknown;
  context?: string;
  stack?: string;
  [key: string]: unknown;
}

@Injectable()
export class AppLoggerService implements LoggerService {
  private logger: winston.Logger;

  constructor() {
    this.logger = winston.createLogger({
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.colorize(),
        winston.format.printf((info: LogInfo) => {
          const timestamp = new Date().toISOString();
          const level = info.level;
          const context = info.context;
          const msg =
            info.message instanceof Error
              ? info.message.message
              : String(info.message);
          const safeContext = context ? safeLogLine(context) : '';
          return `${timestamp} [${level}] ${safeContext ? `[${safeContext}] ` : ''}${safeLogLine(msg)}`;
        }),
      ),
      transports: [new winston.transports.Console()],
    });
  }

  log(message: unknown, ...optionalParams: unknown[]) {
    const { context } = this.extractContext(optionalParams);
    // Suppress internal NestJS logs that are too verbose during startup
    const internalContexts = [
      'RoutesResolver',
      'RouterExplorer',
      'InstanceLoader',
      'NestFactory',
    ];
    if (context && internalContexts.includes(context)) {
      return;
    }
    this.logger.info(
      typeof message === 'string' ? message : 'Application event',
      { context },
    );
  }

  error(message: unknown, ...optionalParams: unknown[]) {
    const { context } = this.extractContext(optionalParams);

    this.logger.error(
      typeof message === 'string' ? message : 'Application error',
      { context },
    );
  }

  warn(message: unknown, ...optionalParams: unknown[]) {
    const { context } = this.extractContext(optionalParams);
    this.logger.warn(
      typeof message === 'string' ? message : 'Application event',
      { context },
    );
  }

  debug?(message: unknown, ...optionalParams: unknown[]) {
    const { context } = this.extractContext(optionalParams);
    this.logger.debug(
      typeof message === 'string' ? message : 'Application event',
      { context },
    );
  }

  verbose?(message: unknown, ...optionalParams: unknown[]) {
    const { context } = this.extractContext(optionalParams);
    this.logger.verbose(
      typeof message === 'string' ? message : 'Application event',
      { context },
    );
  }

  private extractContext(params: unknown[]): {
    context: string | undefined;
    messages: unknown[];
  } {
    if (params.length === 0) {
      return { context: undefined, messages: [] };
    }

    const last = params[params.length - 1];
    if (typeof last === 'string') {
      return {
        context: last,
        messages: params.slice(0, params.length - 1),
      };
    }

    return { context: undefined, messages: params };
  }
}
