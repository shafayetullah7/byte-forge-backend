import {
  type ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtResourceGuard } from '../../jwt-resource.guard';

describe('JWT resource CSRF policy', () => {
  function setup(
    headers: Record<string, string> = {},
    cookies: Record<string, string> = {},
    method = 'POST',
  ) {
    const verifyAccessToken = jest
      .fn()
      .mockResolvedValue({ payload: { sub: 'user' } });
    const request = {
      headers,
      cookies,
      method,
      path: '/api/v1/user/buyer/addresses',
    };
    const guard = new JwtResourceGuard(
      { verifyAccessToken } as never,
      {
        allowedOrigins: ['https://shop.example.com'],
        oidcIssuer: 'https://auth.example.com',
        oidcDefaultResource: 'https://api.example.com',
      } as never,
    );
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { run: () => guard.canActivate(context), verifyAccessToken };
  }

  it('blocks cookie-authenticated mutations without CSRF before verification', async () => {
    const { run, verifyAccessToken } = setup({}, { bfAccessToken: 'token' });
    await expect(run()).rejects.toThrow('Invalid CSRF token');
    expect(verifyAccessToken).not.toHaveBeenCalled();
  });

  it('accepts matching CSRF for an allowed browser origin', async () => {
    const { run, verifyAccessToken } = setup(
      {
        origin: 'https://shop.example.com',
        'x-xsrf-token': 'csrf',
      },
      { bfAccessToken: 'token', 'bf-xsrf-token': 'csrf' },
    );
    await expect(run()).resolves.toBe(true);
    expect(verifyAccessToken).toHaveBeenCalledWith('token');
  });

  it('does not require CSRF for explicit bearer credentials', async () => {
    const { run, verifyAccessToken } = setup({ authorization: 'Bearer api' });
    await expect(run()).resolves.toBe(true);
    expect(verifyAccessToken).toHaveBeenCalledWith('api');
  });

  it('does not treat an empty bearer value as a CSRF exemption', async () => {
    const { run, verifyAccessToken } = setup(
      { authorization: 'Bearer ' },
      { bfAccessToken: 'token' },
    );
    await expect(run()).rejects.toThrow('Invalid CSRF token');
    expect(verifyAccessToken).not.toHaveBeenCalled();
  });

  it('preserves cookie-authenticated GET access', async () => {
    const { run } = setup({}, { bfAccessToken: 'token' }, 'GET');
    await expect(run()).resolves.toBe(true);
  });

  it('preserves definitive token rejection and temporary verification errors', async () => {
    const { run, verifyAccessToken } = setup({ authorization: 'Bearer api' });
    verifyAccessToken.mockRejectedValueOnce(
      new UnauthorizedException('Expired'),
    );
    await expect(run()).rejects.toBeInstanceOf(UnauthorizedException);
    verifyAccessToken.mockRejectedValueOnce(new ServiceUnavailableException());
    await expect(run()).rejects.toBeInstanceOf(ServiceUnavailableException);
    verifyAccessToken.mockRejectedValueOnce(new Error('network failure'));
    await expect(run()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
