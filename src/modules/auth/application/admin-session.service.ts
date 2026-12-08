import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  insertAdminSession,
  readAdminSession,
} from '../repositories/admin-auth.persistence';
import { SessionRepository } from '../repositories/session.repository';
import { CreateAdminSession } from '../controllers/types/create.admin.session.type';

@Injectable()
export class AdminSessionService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly sessionRepository: SessionRepository,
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
      await insertAdminSession(tx, admin.id, newSession.id);

      return newSession;
    });
  }

  async getAdminSession(sessionId: string) {
    return readAdminSession(this.drizzle, sessionId);
  }

  isSessionActive(
    session: Parameters<SessionRepository['isSessionActive']>[0],
  ): boolean {
    return this.sessionRepository.isSessionActive(session);
  }

  async revokeSession(sessionId: string) {
    return await this.sessionRepository.update(
      { revoked: true, logoutAt: new Date() },
      { id: sessionId },
    );
  }
}
