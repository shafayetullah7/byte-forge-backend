import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { SessionRepository } from '../repositories/session.repository';
import { AdminSessionRepository } from '../repositories/admin-session.repository';
import type { CreateAdminSession } from '../controllers/types/create.admin.session.type';
import type { AdminProfile, AuthSession } from '../contracts/admin-session.type';

@Injectable()
export class AdminSessionService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly sessionRepository: SessionRepository,
    private readonly adminSessionRepository: AdminSessionRepository,
  ) {}

  async createAdminAuthSession(payload: CreateAdminSession) {
    const {
      deviceInfo,
      ip,
      adminAuth: { admin },
    } = payload;
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const sessionData = {
      deviceInfo,
      ip,
      expiresAt,
    };

    return this.drizzle.client.transaction(async (tx) => {
      const newSession = await this.sessionRepository.create(sessionData, tx);

      await this.adminSessionRepository.link(
        { adminId: admin.id, sessionId: newSession.id },
        tx,
      );

      return newSession;
    });
  }

  async getAdminSession(
    sessionId: string,
  ): Promise<{ admin: AdminProfile; session: AuthSession } | null> {
    return this.adminSessionRepository.findAdminWithSession(sessionId);
  }

  async revokeSession(sessionId: string) {
    return await this.sessionRepository.update(
      { revoked: true, logoutAt: new Date() },
      { id: sessionId },
    );
  }
}
