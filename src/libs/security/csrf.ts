import { ForbiddenException } from '@nestjs/common';
import { Request } from 'express';

export const USER_XSRF_COOKIE = 'bf-xsrf-token';
export const USER_XSRF_HEADER = 'x-xsrf-token';

export function isUnsafeMethod(method: string): boolean {
  return !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
}

const CSRF_EXEMPT_PATH_PREFIXES = ['/health'];

export function isCsrfExemptPath(path: string): boolean {
  return CSRF_EXEMPT_PATH_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

function normalizeOrigin(value: string, allowPath = false): string {
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      (!allowPath && (url.pathname !== '/' || url.search || url.hash))
    ) {
      throw new Error('Invalid origin');
    }
    return url.origin;
  } catch {
    throw new ForbiddenException('Invalid request origin');
  }
}

export function assertAllowedOrigin(
  request: Request,
  allowedOrigins: string[],
): void {
  const origin = request.headers.origin;
  const referer = request.headers.referer;

  if (!origin && !referer) {
    if (request.headers['sec-fetch-site'] === 'cross-site') {
      throw new ForbiddenException('Invalid request origin');
    }
    return;
  }

  const normalizedAllowed = allowedOrigins.map((value) =>
    normalizeOrigin(value),
  );

  if (origin) {
    const normalizedOrigin = normalizeOrigin(origin);
    if (!normalizedAllowed.includes(normalizedOrigin)) {
      throw new ForbiddenException('Invalid request origin');
    }
    return;
  }

  if (referer) {
    const refererOrigin = normalizeOrigin(referer, true);
    if (!normalizedAllowed.includes(refererOrigin)) {
      throw new ForbiddenException('Invalid request origin');
    }
  }
}

export function assertUserCsrfToken(
  request: Request,
  allowedOrigins: string[] = [],
  allowForm = true,
): void {
  if (!isUnsafeMethod(request.method)) {
    return;
  }

  const path = request.path;
  if (isCsrfExemptPath(path)) {
    return;
  }

  if (allowedOrigins.length > 0) {
    assertAllowedOrigin(request, allowedOrigins);
  }

  const xsrfCookie: unknown = request.cookies?.[USER_XSRF_COOKIE];
  const xsrfSubmitted = allowForm
    ? readSubmittedCsrfToken(request)
    : request.headers[USER_XSRF_HEADER];

  if (
    typeof xsrfCookie !== 'string' ||
    !xsrfCookie ||
    typeof xsrfSubmitted !== 'string' ||
    xsrfCookie !== xsrfSubmitted
  ) {
    throw new ForbiddenException('Invalid CSRF token');
  }
}

/** Header (fetch) or form field (top-level POST, e.g. federated logout). */
function readSubmittedCsrfToken(request: Request): string | undefined {
  const header = request.headers[USER_XSRF_HEADER];
  if (typeof header === 'string' && header) {
    return header;
  }

  const body = request.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    return undefined;
  }

  const fromBody = body.xsrf ?? body._csrf;
  return typeof fromBody === 'string' && fromBody ? fromBody : undefined;
}

/** Admin mutations use the admin cookie and header, never a form token. */
export function assertAdminCsrfToken(
  request: Request,
  allowedOrigins: string[],
): void {
  if (!isUnsafeMethod(request.method)) return;
  assertAllowedOrigin(request, allowedOrigins);
  const cookie: unknown = request.cookies?.['xsrf-token'];
  const header = request.headers[USER_XSRF_HEADER];
  if (typeof cookie !== 'string' || !cookie || cookie !== header) {
    throw new ForbiddenException('Invalid CSRF token');
  }
}
