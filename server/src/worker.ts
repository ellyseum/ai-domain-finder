import http from 'http';
import { v4 as uuidv4 } from 'uuid';
import { connectDatabase, prisma, disconnectDatabase } from './lib/prisma.js';
import { initializeQueue, stopQueue, QUEUES } from './lib/queue.js';
import { createWorkerLogger, logger } from './lib/logger.js';
import { generateBusinessNames } from './lib/gemini.js';
import { checkDomainAvailability } from './lib/whois.js';
import { JobStatus } from '@prisma/client';

interface DomainCheckJobData {
  jobId: string;
  businessType: string;
  industry: string;
  keywords: string[];
  preferences?: {
    style?: 'modern' | 'classic' | 'playful' | 'professional';
    length?: 'short' | 'medium' | 'long';
    includeNumbers?: boolean;
    tlds?: string[];
  };
}

const workerId = uuidv4().slice(0, 8);
const workerLogger = createWorkerLogger(workerId);

async function processDomainCheckJob(job: DomainCheckJobData): Promise<void> {
  const { jobId, businessType, industry, keywords, preferences } = job;
  const jobLogger = workerLogger.child({ jobId });

  jobLogger.info('Processing domain check job');

  try {
    // Update job status to processing
    await prisma.job.update({
      where: { id: jobId },
      data: { status: JobStatus.PROCESSING },
    });

    // Generate business names using Gemini
    jobLogger.info('Generating business names with AI');
    const suggestions = await generateBusinessNames({
      businessType,
      industry,
      keywords,
      preferences,
    });

    jobLogger.info({ count: suggestions.length }, 'Generated business name suggestions');

    // Check domain availability for each suggestion
    for (const suggestion of suggestions) {
      jobLogger.debug({ domain: suggestion.domain }, 'Checking domain availability');

      const whoisResult = await checkDomainAvailability(suggestion.domain);

      // Create name suggestion in database
      await prisma.nameSuggestion.create({
        data: {
          jobId,
          name: suggestion.name,
          domain: suggestion.domain,
          domainAvailable: whoisResult.available,
          whoisData: whoisResult.data ? JSON.parse(JSON.stringify(whoisResult.data)) : undefined,
          reasoning: suggestion.reasoning,
          score: suggestion.score,
        },
      });

      jobLogger.debug(
        { domain: suggestion.domain, available: whoisResult.available },
        'Domain check complete'
      );
    }

    // Update job status to completed
    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    jobLogger.info('Job completed successfully');
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    jobLogger.error({ error: errorMessage }, 'Job processing failed');

    // Update job status to failed
    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.FAILED,
        errorMessage,
      },
    });

    throw error;
  }
}

async function start(): Promise<void> {
  workerLogger.info('Starting worker service');

  try {
    // Start health check server for Cloud Run
    const healthServer = http.createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'healthy', service: 'worker' }));
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    const port = parseInt(process.env.PORT || '8080', 10);
    healthServer.listen(port, () => {
      workerLogger.info({ port }, 'Health check server started');
    });

    // Connect to database
    await connectDatabase();
    workerLogger.info('Database connected');

    // Initialize job queue
    const boss = await initializeQueue();
    workerLogger.info('Job queue initialized');

    // Register job handlers
    // Note: pg-boss v10+ work() handler receives an array of jobs
    await boss.work(
      QUEUES.DOMAIN_CHECK,
      { batchSize: 1 },
      async (jobs) => {
        for (const job of jobs) {
          await processDomainCheckJob(job.data as DomainCheckJobData);
        }
      }
    );

    workerLogger.info({ queue: QUEUES.DOMAIN_CHECK }, 'Registered job handler');
    workerLogger.info('Worker service started successfully');
  } catch (error) {
    workerLogger.fatal({ error }, 'Failed to start worker');
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown(signal: string): Promise<void> {
  workerLogger.info({ signal }, 'Received shutdown signal');

  try {
    await stopQueue();
    await disconnectDatabase();
    workerLogger.info('Worker shutdown complete');
    process.exit(0);
  } catch (error) {
    workerLogger.error({ error }, 'Error during shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start the worker
start();
