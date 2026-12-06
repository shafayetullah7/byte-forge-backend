import { ForbiddenException } from '@nestjs/common';
import { Request } from 'express';
import {
  assertUserCsrfToken,
  assertAdminCsrfToken,
  isCsrfExemptPath,
  USER_XSRF_COOKIE,
  USER_XSRF_HEADER,
} from '../../csrf';

function mockRequest(
  overrides: Partial<Request> & {
    cookies?: Record<string, string>;
    headers?: Record<string, string>;
  } = {},
): Request {
  return {
    method: 'POST',
    path: '/api/v1/user/auth/logout',
    cookies: {},
    headers: {},
    ...overrides,
  } as Request;
}

describe('isCsrfExemptPath', () => {
  it('exempts health checks only', () => {
    expect(isCsrfExemptPath('/health')).toBe(true);
    expect(isCsrfExemptPath('/api/v1/user/auth/logout')).toBe(false);
  });
});

describe('assertUserCsrfToken', () => {
  const allowedOrigins = ['http://localhost:3000'];

  it('allows GET without CSRF token', () => {
    expect(() =>
      assertUserCsrfToken(
        mockRequest({ method: 'GET', path: '/api/v1/user/auth/oidc-check' }),
        allowedOrigins,
      ),
    ).not.toThrow();
  });

  it('passes when cookie and header match', () => {
    expect(() =>
      assertUserCsrfToken(
        mockRequest({
          cookies: { [USER_XSRF_COOKIE]: 'token-123' },
          headers: { [USER_XSRF_HEADER]: 'token-123' },
        }),
        allowedOrigins,
      ),
    ).not.toThrow();
  });

  it('throws when cookie is missing', () => {
    expect(() =>
      assertUserCsrfToken(
        mockRequest({
          cookies: {},
          headers: { [USER_XSRF_HEADER]: 'token-123' },
        }),
        allowedOrigins,
      ),
    ).toThrow(ForbiddenException);
  });

  it('throws when header is missing', () => {
    expect(() =>
      assertUserCsrfToken(
        mockRequest({
          cookies: { [USER_XSRF_COOKIE]: 'token-123' },
          headers: {},
        }),
        allowedOrigins,
      ),
    ).toThrow(ForbiddenException);
  });

  it('throws when cookie and header mismatch', () => {
    expect(() =>
      assertUserCsrfToken(
        mockRequest({
          cookies: { [USER_XSRF_COOKIE]: 'token-a' },
          headers: { [USER_XSRF_HEADER]: 'token-b' },
        }),
        allowedOrigins,
      ),
    ).toThrow(ForbiddenException);
  });

  it('passes when cookie matches form body xsrf', () => {
    expect(() =>
      assertUserCsrfToken(
        mockRequest({
          cookies: { [USER_XSRF_COOKIE]: 'token-123' },
          headers: {},
          body: { xsrf: 'token-123' },
        }),
        allowedOrigins,
      ),
    ).not.toThrow();
  });
});

describe('browser and admin CSRF boundaries', () => {
  const allowed = ['https://admin.example.com'];
  const adminRequest = (headers: Record<string, string> = {}) =>
    mockRequest({
      cookies: { 'xsrf-token': 'admin-token' },
      headers,
    });

  it('accepts the admin header only for an allowed origin', () => {
    expect(() =>
      assertAdminCsrfToken(
        adminRequest({
          origin: allowed[0],
          'x-xsrf-token': 'admin-token',
        }),
        allowed,
      ),
    ).not.toThrow();
    expect(() =>
      assertAdminCsrfToken(
        adminRequest({
          origin: 'https://other.example.com',
          'x-xsrf-token': 'admin-token',
        }),
        allowed,
      ),
    ).toThrow(ForbiddenException);
    expect(() =>
      assertAdminCsrfToken(adminRequest({ origin: allowed[0] }), allowed),
    ).toThrow(ForbiddenException);
  });

  it.each(['null', 'file:///tmp', 'https://admin.example.com/path'])(
    'rejects invalid browser origin %s',
    (origin) => {
      expect(() =>
        assertAdminCsrfToken(
          adminRequest({ origin, 'x-xsrf-token': 'admin-token' }),
          allowed,
        ),
      ).toThrow(ForbiddenException);
    },
  );

  it('requires a header when form fallback is disabled', () => {
    expect(() =>
      assertUserCsrfToken(
        mockRequest({
          cookies: { [USER_XSRF_COOKIE]: 'token' },
          body: { xsrf: 'token' },
        }),
        allowed,
        false,
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects origin-less cross-site requests', () => {
    expect(() =>
      assertAdminCsrfToken(
        adminRequest({
          'sec-fetch-site': 'cross-site',
          'x-xsrf-token': 'admin-token',
        }),
        allowed,
      ),
    ).toThrow(ForbiddenException);
  });
});
