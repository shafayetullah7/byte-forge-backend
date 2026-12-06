import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import {
  assertAdminCsrfToken,
  assertAllowedOrigin,
  isUnsafeMethod,
} from './csrf';

@Injectable()
export class AdminOriginGuard implements CanActivate {
  constructor(private readonly config: AppConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (isUnsafeMethod(request.method)) {
      assertAllowedOrigin(request, this.config.allowedOrigins);
    }
    return true;
  }
}

@Injectable()
export class AdminCsrfGuard implements CanActivate {
  constructor(private readonly config: AppConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    assertAdminCsrfToken(request, this.config.allowedOrigins);
    return true;
  }
}
