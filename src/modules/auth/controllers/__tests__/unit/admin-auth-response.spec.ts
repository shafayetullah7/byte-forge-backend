import type { Request, Response } from 'express';
import { AdminAuthController } from '../../admin-auth.controller';

describe('admin cookie-only token delivery', () => {
  function setup() {
    const tokens = {
      accessToken: 'fixture-access',
      refreshToken: 'fixture-refresh',
    };
    const admin = { id: 'fixture-admin' };
    const auth = {
      login: jest.fn().mockResolvedValue({ tokens, admin }),
      refreshTokens: jest.fn().mockResolvedValue({ tokens, admin }),
    };
    const cookies = {
      setAdminAccessToken: jest.fn(),
      setAdminRefreshToken: jest.fn(),
      setXsrfToken: jest.fn(),
    };
    const controller = new AdminAuthController(
      auth as never,
      {} as never,
      cookies as never,
      {} as never,
      { success: (value: unknown) => value } as never,
    );
    const req = {
      headers: {},
      socket: { remoteAddress: '192.0.2.1' },
      cookies: { adminRefreshToken: tokens.refreshToken },
    } as unknown as Request;
    const res = {} as Response;
    return { controller, cookies, req, res, tokens, admin };
  }

  it('sets login cookies but omits tokens from JSON', async () => {
    const { controller, cookies, req, res, tokens, admin } = setup();
    const result = await controller.login(
      { email: 'fixture@example.com', password: 'fixture-password' },
      req,
      res,
    );
    expect(result).toEqual({
      message: 'Admin logged in successfully',
      data: { admin },
    });
    expect(cookies.setAdminAccessToken).toHaveBeenCalledWith(
      res,
      tokens.accessToken,
    );
    expect(cookies.setAdminRefreshToken).toHaveBeenCalledWith(
      res,
      tokens.refreshToken,
    );
  });

  it('omits tokens from the refresh JSON response', async () => {
    const { controller, cookies, req, res, tokens, admin } = setup();
    expect(await controller.refresh(req, res)).toEqual({
      message: 'Tokens refreshed successfully',
      data: { admin },
    });
    expect(cookies.setAdminAccessToken).toHaveBeenCalledWith(
      res,
      tokens.accessToken,
    );
  });
});
