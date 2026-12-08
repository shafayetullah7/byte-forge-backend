import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { documentGuardContracts } from './swagger-security-contract';

export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('ByteForge E-Commerce API')
    .setDescription(
      [
        'Multi-vendor plant marketplace API: shops, catalog, inventory, orders, payments, subscriptions and reviews.',
        'User sign-in uses OIDC; admin sign-in uses local credentials. Browser sessions use HTTP-only cookies. Protected mutations require the applicable CSRF token and origin checks.',
        'Request limits depend on the endpoint. Errors use the standard response envelope with success, message, error, statusCode and timestamp fields.',
      ].join('\n\n'),
    )
    .setVersion('1.0')
    // Paths already include /api/v1; use the current origin, not another API prefix.
    .addServer('/', 'Current API server')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description: 'Access token where supported by the endpoint',
        in: 'header',
      },
      'JWT-auth',
    )
    .addCookieAuth(
      'bfAccessToken',
      {
        type: 'apiKey',
        description:
          'OIDC access cookie. Unsafe methods require a matching x-xsrf-token header.',
      },
      'userAccessCookie',
    )
    .addCookieAuth(
      'bfRefreshToken',
      { type: 'apiKey', description: 'OIDC session refresh cookie.' },
      'userRefreshCookie',
    )
    .addCookieAuth(
      'guestToken',
      {
        type: 'apiKey',
        description:
          'Guest cart identifier; issued by middleware if absent. Cart mutations require CSRF.',
      },
      'guestCookie',
    )
    .addCookieAuth(
      'adminAccessToken',
      {
        type: 'apiKey',
        description:
          'Admin session access cookie; unsafe methods also require the x-xsrf-token header matching the xsrf-token cookie.',
      },
      'adminAccessCookie',
    )
    .addCookieAuth(
      'adminRefreshToken',
      {
        type: 'apiKey',
        description:
          'Admin session refresh cookie; unsafe methods also require the matching CSRF header.',
      },
      'adminRefreshCookie',
    )
    .addTag(
      '🚀 Getting Started',
      'API overview, authentication, and error handling',
    )
    .addTag('👤 User Auth', 'OIDC sign-in, session checks, refresh and logout')
    .addTag('👤 User Profile', 'Get and update user profile')
    .addTag(
      '🏪 Seller - Shop Setup',
      'Apply for seller, manage shop details and branding',
    )
    .addTag('🌱 Seller - Plant Catalog', 'Create, read, update, delete plants')
    .addTag('📁 Media', 'Upload, delete, and manage media files')
    .addTag('🔐 Admin Auth', 'Admin login, refresh token, logout')
    .addTag(
      '🏪 Admin - Shop Management',
      'Verify, suspend, deactivate, reactivate shops',
    )
    .addTag('🏷️ Admin - Taxonomy', 'Manage categories, tags, and tag groups')
    .addTag('🌍 Admin - Languages', 'Manage supported languages')
    .addTag('🏪 Public - Shops', 'Browse shops without authentication')
    .addTag('📂 Public - Categories', 'Browse category tree and details')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  documentGuardContracts(document);
  SwaggerModule.setup('swagger', app, document);
}
