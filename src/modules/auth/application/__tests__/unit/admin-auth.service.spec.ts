import { JwtService } from '@nestjs/jwt';
import {
  ServiceUnavailableException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { AdminAuthGuard } from '@/libs/guards/admin-auth-guard/admin-auth.guard';
import { SessionRepository } from '../../../repositories/session.repository';
import { AdminAuthService } from '../../admin-auth.service';
import { AdminSessionService } from '../../admin-session.service';

describe('admin token and session binding', () => {
  const jwt = new JwtService();
  const adminId = '00000000-0000-4000-8000-000000000001';
  const sessionId = '00000000-0000-4000-8000-000000000002';
  const otherAdminId = '00000000-0000-4000-8000-000000000003';
  const accessSecret = 'test-access-secret';
  const refreshSecret = 'test-refresh-secret';
  const claims = { sub: adminId, sessionId, role: 'admin' };

  function setup(sharedSecret = false) {
    const admin = { id: adminId };
    const session = {
      id: sessionId,
      revoked: false,
      logoutAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    const sessionService = new AdminSessionService(
      {} as never,
      new SessionRepository({} as never),
    );
    const sessions = {
      getAdminSession: jest.fn().mockResolvedValue({ admin, session }),
      isSessionActive: sessionService.isSessionActive.bind(sessionService),
    };
    const config = {
      jwtAdminAccessSecret: accessSecret,
      jwtAdminRefreshSecret: sharedSecret ? accessSecret : refreshSecret,
      jwtAdminAccessExp: '1h',
      jwtAdminRefreshExp: '7d',
    };
    const service = new AdminAuthService(
      {} as never,
      sessions as never,
      {} as never,
      jwt,
      config as never,
      {} as never,
    );
    const cookies = { setAdminAccessToken: jest.fn() };
    const guard = new AdminAuthGuard(
      sessions as never,
      service,
      cookies as never,
      { allowedOrigins: ['https://admin.example.com'] } as never,
    );
    return { service, admin, session, sessions, cookies, guard };
  }

  function context(cookies: Record<string, string>) {
    const request = { method: 'GET', cookies, headers: {} };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({}),
      }),
    } as unknown as ExecutionContext;
  }

  it('signs explicit access and refresh purposes and binds the session', async () => {
    const { service, admin, session, guard } = setup();
    const access = await service.generateAccessToken(admin, session);
    const refresh = await service.generateRefreshToken(admin, session);
    await expect(service.verifyAccessToken(access)).resolves.toMatchObject({
      ...claims,
      tokenUse: 'access',
    });
    await expect(
      guard.canActivate(context({ adminAccessToken: access })),
    ).resolves.toBe(true);
    const result = await service.refreshTokens(refresh);
    expect(result.admin.id).toBe(adminId);
    expect(result.tokens.refreshToken).toBe(refresh);
    await expect(
      service.verifyAccessToken(result.tokens.accessToken),
    ).resolves.toMatchObject({ tokenUse: 'access', sub: adminId });
  });

  it('rejects cross-purpose tokens even with identical secrets', async () => {
    const { service, admin, session } = setup(true);
    const access = await service.generateAccessToken(admin, session);
    const refresh = await service.generateRefreshToken(admin, session);
    await expect(service.verifyAccessToken(refresh)).rejects.toThrow();
    await expect(service.refreshTokens(access)).rejects.toThrow();
  });

  it('accepts legacy claims only if the signing keys distinguish purposes', async () => {
    const legacy = await jwt.signAsync(claims, {
      secret: accessSecret,
      expiresIn: '1h',
    });
    await expect(
      setup().service.verifyAccessToken(legacy),
    ).resolves.toMatchObject(claims);
    await expect(
      setup(true).service.verifyAccessToken(legacy),
    ).rejects.toThrow();
  });

  it.each([
    { ...claims, role: 'user' },
    { ...claims, sub: 'invalid-id' },
    { ...claims, sessionId: 'invalid-id' },
  ])('rejects malformed signed claims', async (payload) => {
    const token = await jwt.signAsync(payload, {
      secret: accessSecret,
      expiresIn: '1h',
    });
    await expect(setup().service.verifyAccessToken(token)).rejects.toThrow();
  });

  it('requires expiry and rejects other signing algorithms', async () => {
    const { service } = setup();
    const withoutExpiry = await jwt.signAsync(claims, {
      secret: accessSecret,
    });
    const otherAlgorithm = await jwt.signAsync(claims, {
      secret: accessSecret,
      expiresIn: '1h',
      algorithm: 'HS384',
    });
    await expect(service.verifyAccessToken(withoutExpiry)).rejects.toThrow();
    await expect(service.verifyAccessToken(otherAlgorithm)).rejects.toThrow();
  });

  it('rejects a signed token with a different session owner', async () => {
    const { service, session, guard, cookies } = setup();
    const otherAdmin = { id: otherAdminId };
    const access = await service.generateAccessToken(otherAdmin, session);
    const refresh = await service.generateRefreshToken(otherAdmin, session);
    await expect(
      guard.canActivate(context({ adminAccessToken: access })),
    ).rejects.toThrow('Invalid session');
    await expect(service.refreshTokens(refresh)).rejects.toThrow();
    expect(cookies.setAdminAccessToken).not.toHaveBeenCalled();
  });

  it('rejects refresh for revoked, logged-out and expired sessions', async () => {
    const { service, admin, session, sessions } = setup();
    const token = await service.generateRefreshToken(admin, session);
    for (const patch of [
      { revoked: true },
      { logoutAt: new Date() },
      { expiresAt: new Date(0) },
    ]) {
      sessions.getAdminSession.mockResolvedValueOnce({
        admin,
        session: { ...session, ...patch },
      });
      await expect(service.refreshTokens(token)).rejects.toThrow();
    }
  });

  it('does not set refreshed cookies if the session is subsequently revoked', async () => {
    const { service, admin, session, sessions, guard, cookies } = setup();
    const refresh = await service.generateRefreshToken(admin, session);
    sessions.getAdminSession
      .mockResolvedValueOnce({ admin, session })
      .mockResolvedValueOnce({
        admin,
        session: { ...session, revoked: true },
      });
    await expect(
      guard.canActivate(context({ adminRefreshToken: refresh })),
    ).rejects.toThrow('Session expired');
    expect(cookies.setAdminAccessToken).not.toHaveBeenCalled();
  });

  it('distinguishes invalid refresh tokens from infrastructure failures', async () => {
    const { service, admin, session, sessions, guard, cookies } = setup();
    const refresh = await service.generateRefreshToken(admin, session);
    await expect(service.refreshTokens('invalid')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    sessions.getAdminSession.mockRejectedValueOnce(new Error('database down'));
    await expect(service.refreshTokens(refresh)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    sessions.getAdminSession.mockRejectedValueOnce(new Error('database down'));
    await expect(
      guard.canActivate(context({ adminRefreshToken: refresh })),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(cookies.setAdminAccessToken).not.toHaveBeenCalled();
  });

  it('reports session lookup and signing outages as unavailable', async () => {
    const { service, admin, session, sessions, guard } = setup();
    const access = await service.generateAccessToken(admin, session);
    const refresh = await service.generateRefreshToken(admin, session);
    sessions.getAdminSession.mockRejectedValueOnce(new Error('database down'));
    await expect(
      guard.canActivate(context({ adminAccessToken: access })),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    jest
      .spyOn(service, 'generateAccessToken')
      .mockRejectedValueOnce(new Error('signing unavailable'));
    await expect(service.refreshTokens(refresh)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
