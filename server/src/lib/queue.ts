import PgBoss from 'pg-boss';
import { logger } from './logger.js';

let boss: PgBoss | null = null;

export async function initializeQueue(): Promise<PgBoss> {
  if (boss) {
    return boss;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for pg-boss');
  }

  try {
    boss = new PgBoss({
      connectionString,
      application_name: 'ai-domain-finder',
      retryLimit: 3,
      retryDelay: 5000,
      retryBackoff: true,
      expireInMinutes: 60, // Jobs expire after 1 hour
      archiveCompletedAfterSeconds: 60 * 60 * 24 * 7, // 7 days
      deleteAfterDays: 30,
      monitorStateIntervalSeconds: 30,
    });

    boss.on('error', (error) => {
      logger.error({ error }, 'pg-boss error');
    });

    boss.on('monitor-states', (states) => {
      logger.debug({ states }, 'pg-boss queue states');
    });

    await boss.start();
    logger.info('pg-boss started successfully');

    // Create queues if they don't exist (required in pg-boss v10+)
    await boss.createQueue(QUEUES.DOMAIN_CHECK);
    logger.info('Queue created: ' + QUEUES.DOMAIN_CHECK);

    return boss;
  } catch (error) {
    logger.error({ error, stack: (error as Error).stack }, 'Failed to initialize pg-boss');
    throw error;
  }
}

export function getQueue(): PgBoss {
  if (!boss) {
    throw new Error('Queue not initialized. Call initializeQueue() first.');
  }
  return boss;
}

export async function stopQueue(): Promise<void> {
  if (boss) {
    await boss.stop({ graceful: true, timeout: 30000 });
    boss = null;
    logger.info('pg-boss stopped');
  }
}

// Job queue names
export const QUEUES = {
  DOMAIN_CHECK: 'domain-check',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
