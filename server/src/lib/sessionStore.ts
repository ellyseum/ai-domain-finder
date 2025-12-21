import { Store, SessionData } from 'express-session';
import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

export class PrismaSessionStore extends Store {
  private prisma: PrismaClient;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(prisma: PrismaClient) {
    super();
    this.prisma = prisma;
    
    // Clean up expired sessions every hour
    this.cleanupInterval = setInterval(() => {
      this.cleanup().catch((err) => {
        logger.error({ error: err }, 'Session cleanup error');
      });
    }, 60 * 60 * 1000);
  }

  private async cleanup(): Promise<void> {
    const result = await this.prisma.session.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
    if (result.count > 0) {
      logger.debug({ count: result.count }, 'Cleaned up expired sessions');
    }
  }

  get(
    sid: string,
    callback: (err: any, session?: SessionData | null) => void
  ): void {
    this.prisma.session.findUnique({
      where: { sid },
    }).then((session) => {
      if (!session || session.expiresAt < new Date()) {
        return callback(null, null);
      }
      const data = JSON.parse(session.data) as SessionData;
      callback(null, data);
    }).catch((error) => {
      callback(error);
    });
  }

  set(
    sid: string,
    session: SessionData,
    callback?: (err?: any) => void
  ): void {
    const maxAge = session.cookie?.originalMaxAge ?? 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + maxAge);
    const data = JSON.stringify(session);
    const userId = (session as any).passport?.user;

    this.prisma.session.upsert({
      where: { sid },
      update: {
        data,
        expiresAt,
        userId,
      },
      create: {
        sid,
        data,
        expiresAt,
        userId,
      },
    }).then(() => {
      callback?.();
    }).catch((error) => {
      callback?.(error);
    });
  }

  destroy(sid: string, callback?: (err?: any) => void): void {
    this.prisma.session.delete({
      where: { sid },
    }).then(() => {
      callback?.();
    }).catch((error) => {
      // Ignore "not found" errors
      if ((error as { code?: string }).code !== 'P2025') {
        callback?.(error);
        return;
      }
      callback?.();
    });
  }

  touch(
    sid: string,
    session: SessionData,
    callback?: () => void
  ): void {
    const maxAge = session.cookie?.originalMaxAge ?? 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + maxAge);

    this.prisma.session.update({
      where: { sid },
      data: { expiresAt },
    }).then(() => {
      callback?.();
    }).catch(() => {
      // Ignore errors for touch
      callback?.();
    });
  }

  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }
}
