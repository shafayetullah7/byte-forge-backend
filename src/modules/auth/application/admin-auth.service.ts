import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { CreateAdminSession } from '../controllers/types/create.admin.session.type';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { HashingService } from '@/libs/modules/hashing/hashing.service';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { isUuid } from '@/libs/utils/is-uuid.util';
import { CreateLocalAdminDto } from '../controllers/dto/create.local.admin.dto';
import { CompleteLocalAdminDto } from '../controllers/dto/complete.local.admin.dto';
import { AdminLocalAuthService } from './admin-local-auth.service';
import { AdminRegistrationService } from './admin-registration.service';
import { AdminSessionService } from './admin-session.service';

type AdminTokenUse = 'access' | 'refresh';

type AdminTokenClaims = {
  sub: string;
  sessionId: string;
  role: 'admin';
  exp: number;
  tokenUse?: AdminTokenUse;
};

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly adminLocalAuthService: AdminLocalAuthService,
    private readonly adminSessionService: AdminSessionService,
    private readonly hashingService: HashingService,
    private readonly jwtService: JwtService,
    private readonly configService: AppConfigService,
    private readonly adminRegistrationService: AdminRegistrationService,
  ) {}

  async requestRegistrationOtp(
    payload: CreateLocalAdminDto,
    lang: string = 'en',
  ) {
    return this.adminRegistrationService.requestRegistrationOtp(payload, lang);
  }

  async completeRegistration(
    payload: CompleteLocalAdminDto,
    lang: string = 'en',
  ) {
    return this.adminRegistrationService.completeRegistration(payload, lang);
  }

  async login(
    email: string,
    passwordPlain: string,
    deviceInfo: CreateAdminSession['deviceInfo'],
    ip: string,
  ) {
    const [admin] = await this.adminLocalAuthService.getLocalAdmin({ email });

    if (!admin) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passMatch = await this.hashingService.compare(
      passwordPlain,
      admin.adminLocalAuth.password,
    );

    if (!passMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const session = await this.adminSessionService.createAdminAuthSession({
      adminAuth: admin,
      deviceInfo,
      ip,
    });

    const accessToken = await this.generateAccessToken(admin.admin, session);
    const refreshToken = await this.generateRefreshToken(admin.admin, session);

    return {
      tokens: { accessToken, refreshToken },
      admin: admin.admin,
      session,
    };
  }

  async generateAccessToken(admin: { id: string }, session: { id: string }) {
    return this.signAdminToken(
      admin,
      session,
      this.configService.jwtAdminAccessSecret,
      this.configService.jwtAdminAccessExp,
      'access',
    );
  }

  async generateRefreshToken(admin: { id: string }, session: { id: string }) {
    return this.signAdminToken(
      admin,
      session,
      this.configService.jwtAdminRefreshSecret,
      this.configService.jwtAdminRefreshExp,
      'refresh',
    );
  }

  private signAdminToken(
    admin: { id: string },
    session: { id: string },
    secret: string,
    expiration: string,
    tokenUse: AdminTokenUse,
  ) {
    return this.jwtService.signAsync(
      { sub: admin.id, sessionId: session.id, role: 'admin', tokenUse },
      {
        secret,
        algorithm: 'HS256',
        // The environment schema validates duration strings; preserve JWT units.
        expiresIn: expiration as NonNullable<JwtSignOptions['expiresIn']>,
      },
    );
  }

  verifyAccessToken(token: string): Promise<AdminTokenClaims> {
    return this.verifyAdminToken(token, 'access');
  }

  private async verifyAdminToken(
    token: string,
    expectedUse: AdminTokenUse,
  ): Promise<AdminTokenClaims> {
    const accessSecret = this.configService.jwtAdminAccessSecret;
    const refreshSecret = this.configService.jwtAdminRefreshSecret;
    const payload: unknown = await this.jwtService.verifyAsync(token, {
      secret: expectedUse === 'access' ? accessSecret : refreshSecret,
      algorithms: ['HS256'],
    });
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('sub' in payload) ||
      typeof payload.sub !== 'string' ||
      !isUuid(payload.sub) ||
      !('sessionId' in payload) ||
      typeof payload.sessionId !== 'string' ||
      !isUuid(payload.sessionId) ||
      !('role' in payload) ||
      payload.role !== 'admin' ||
      !('exp' in payload) ||
      typeof payload.exp !== 'number' ||
      !Number.isFinite(payload.exp)
    ) {
      throw new UnauthorizedException('Invalid admin token');
    }
    // Existing tokens lacked a purpose claim. Accept them only when the
    // signing keys distinguish access tokens from refresh tokens.
    if (
      ('tokenUse' in payload && payload.tokenUse !== expectedUse) ||
      (!('tokenUse' in payload) && accessSecret === refreshSecret)
    ) {
      throw new UnauthorizedException('Invalid admin token purpose');
    }
    return {
      sub: payload.sub,
      sessionId: payload.sessionId,
      role: payload.role,
      exp: payload.exp,
      tokenUse: expectedUse,
    };
  }

  async refreshTokens(currentRefreshToken: string) {
    let payload: AdminTokenClaims;
    try {
      payload = await this.verifyAdminToken(currentRefreshToken, 'refresh');
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        (error instanceof Error &&
          ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(
            error.name,
          ))
      ) {
        throw new UnauthorizedException('Invalid refresh token');
      }
      throw new ServiceUnavailableException('Session verification unavailable');
    }

    try {
      const adminSession = await this.adminSessionService.getAdminSession(
        payload.sessionId,
      );

      if (!adminSession || adminSession.admin.id !== payload.sub) {
        throw new UnauthorizedException('Invalid session');
      }

      if (!this.adminSessionService.isSessionActive(adminSession.session)) {
        throw new UnauthorizedException('Session revoked or expired');
      }

      const accessToken = await this.generateAccessToken(
        adminSession.admin,
        adminSession.session,
      );

      return {
        tokens: { accessToken, refreshToken: currentRefreshToken },
        admin: adminSession.admin,
        session: adminSession.session,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new ServiceUnavailableException('Session verification unavailable');
    }
  }
}
