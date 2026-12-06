import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createHttpSecurityMiddleware } from './libs/security/http-security.middleware';
import { AppModule } from './app.module';
import { AppLoggerService } from './libs/modules/logger/app.logger.service';
import { VersioningType } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import cookieParser = require('cookie-parser');
import { AppConfigService } from './libs/modules/app-config/app-config.service';
import { setupSwagger } from './_config/swagger';

function logOidcContract(
  logger: AppLoggerService,
  appConfig: AppConfigService,
): void {
  const cookieDomain = appConfig.cookieDomain?.trim() || '(unset)';
  logger.log(
    [
      'OIDC contract:',
      `issuer=${appConfig.oidcIssuer}`,
      `internalIssuer=${appConfig.oidcInternalIssuer}`,
      `clientId=${appConfig.oidcClientId}`,
      `redirectUri=${appConfig.oidcRedirectUri}`,
      `resource=${appConfig.oidcDefaultResource}`,
      `postLogoutRedirectUri=${appConfig.oidcPostLogoutRedirectUri}`,
      `frontendUrl=${appConfig.frontendUrl}`,
      `cookieDomain=${cookieDomain}`,
      `allowedOrigins=${appConfig.allowedOrigins.join(',')}`,
    ].join(' '),
  );

  if (appConfig.nodeEnv === 'development' && !appConfig.cookieDomain?.trim()) {
    logger.warn(
      'COOKIE_DOMAIN is empty — bfAccessToken / bf-xsrf-token will be host-only on :3005; storefront SSR and federated logout CSRF will break across :3000 ↔ :3005. Set COOKIE_DOMAIN=localhost for local OIDC.',
    );
  }
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
    rawBody: true,
  });
  const logger = app.get(AppLoggerService);
  app.useLogger(logger);
  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.setGlobalPrefix('api', { exclude: ['health', 'health/ready'] });

  const appConfig = app.get(AppConfigService);
  const trustedProxies = appConfig.trustedProxies;
  app.set('trust proxy', trustedProxies.length ? trustedProxies : false);
  app.set('x-powered-by', false);
  app.use(cookieParser());
  app.use(createHttpSecurityMiddleware(appConfig.nodeEnv === 'production'));
  if (appConfig.nodeEnv !== 'production') logOidcContract(logger, appConfig);

  process.on('unhandledRejection', () => {
    logger.error('Unhandled promise rejection');
  });

  process.on('uncaughtException', () => {
    logger.error('Uncaught application exception');
    process.exit(1);
  });

  app.enableCors({
    origin: appConfig.allowedOrigins,
    credentials: true,
  });

  setupSwagger(app);

  await app.listen(appConfig.port, '0.0.0.0');
}
bootstrap()
  .then(() => {
    console.log('Application started');
  })
  .catch(() => {
    console.error('Application failed to start');
    process.exit(1);
  });
