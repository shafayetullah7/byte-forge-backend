import { RateLimit } from '@/libs/security/request-rate-limit.guard';
import {
  Controller,
  Get,
  MethodNotAllowedException,
  Post,
  Query,
  Req,
  Res,
  HttpException,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCartCsrf,
  ApiUserRefreshAuth,
  ApiSuccessSchema,
} from '@/libs/decorators/swagger.decorators';
import { z } from 'zod';
import { ApiErrorResponse } from '@/libs/decorators/api-error.decorator';
import { UserCsrfGuard } from '@/libs/security/user-csrf.guard';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ResponseService } from '@/libs/modules/response/response.service';
import { OidcAuthService } from '../application/oidc-auth.service';

@ApiTags('👤 User Auth')
@Controller({ path: 'user/auth/oidc', version: '1' })
export class UserOidcController {
  constructor(
    private readonly oidcAuthService: OidcAuthService,
    private readonly responseService: ResponseService,
  ) {}

  @ApiOperation({ summary: 'Start OIDC login (redirect to Aponika)' })
  @ApiResponse({ status: 302, description: 'Redirect to identity provider' })
  @Get('login')
  login(
    @Query('returnTo') returnTo: string | undefined,
    @Res() res: Response,
  ): void {
    const authorizeUrl = this.oidcAuthService.beginLogin(res, returnTo);
    res.redirect(authorizeUrl);
  }

  @ApiOperation({ summary: 'OIDC authorization callback' })
  @ApiResponse({ status: 302, description: 'Redirect to frontend after login' })
  @Get('callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Query('error_description') errorDescription: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const redirectUrl = await this.oidcAuthService.completeCallback(req, res, {
      code,
      state,
      error,
      error_description: errorDescription,
    });
    res.redirect(redirectUrl);
  }

  @ApiUserRefreshAuth()
  @ApiOperation({ summary: 'Refresh OIDC access token using refresh cookie' })
  @ApiSuccessSchema(201, z.null(), 'OIDC tokens refreshed')
  @ApiErrorResponse(401, 'Refresh grant rejected or missing')
  @ApiErrorResponse(403, 'Invalid CSRF token or origin')
  @ApiErrorResponse(503, 'Identity provider unavailable')
  @UseGuards(UserCsrfGuard)
  @RateLimit({
    name: 'oidc-refresh',
    perIp: 60,
    global: 300,
    windowMs: 60_000,
  })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    try {
      await this.oidcAuthService.refreshSession(req, res);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new ServiceUnavailableException('OIDC refresh unavailable');
    }

    return this.responseService.success({
      message: 'OIDC tokens refreshed',
      data: null,
    });
  }

  @ApiOperation({
    summary:
      'Federated logout (POST only — GET is rejected so <img> cannot trigger it)',
  })
  @ApiResponse({
    status: 200,
    description: 'HTML that auto-submits to the identity provider end_session',
    content: { 'text/html': { schema: { type: 'string' } } },
  })
  @ApiCartCsrf()
  @UseGuards(UserCsrfGuard)
  @Post('logout')
  async federatedLogout(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const html = await this.oidcAuthService.completeFederatedLogout(req, res);
    res.type('html').send(html);
  }

  @ApiErrorResponse(405, 'Federated logout requires POST')
  @Get('logout')
  federatedLogoutGet(): never {
    throw new MethodNotAllowedException('Federated logout requires POST');
  }
}
