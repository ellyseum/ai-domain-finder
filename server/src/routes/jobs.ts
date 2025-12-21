import { Router, Request, Response } from 'express';
import type { Router as RouterType } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { getQueue, QUEUES } from '../lib/queue.js';
import { requireAuth } from '../middleware/auth.js';
import { jobCreationLimiter } from '../middleware/rateLimiter.js';
import { logger } from '../lib/logger.js';

const router: RouterType = Router();

// Apply auth to all job routes
router.use(requireAuth);

// Validation schemas
const createJobSchema = z.object({
  businessType: z.string().min(1).max(200),
  industry: z.string().min(1).max(200),
  keywords: z.array(z.string().min(1).max(100)).min(1).max(10),
  preferences: z
    .object({
      style: z.enum(['modern', 'classic', 'playful', 'professional']).optional(),
      length: z.enum(['short', 'medium', 'long']).optional(),
      includeNumbers: z.boolean().optional(),
      tlds: z.array(z.string()).optional(),
    })
    .optional(),
});

// Create a new job
router.post('/', jobCreationLimiter, async (req: Request, res: Response) => {
  try {
    const validation = createJobSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Invalid request body',
        details: validation.error.issues,
      });
    }

    const { businessType, industry, keywords, preferences } = validation.data;
    const userId = req.user!.id;

    // Create job in database
    const job = await prisma.job.create({
      data: {
        userId,
        businessType,
        industry,
        keywords,
        preferences: preferences || {},
      },
    });

    // Queue the job for processing
    const queue = getQueue();
    const queuedJobId = await queue.send(QUEUES.DOMAIN_CHECK, {
      jobId: job.id,
      businessType,
      industry,
      keywords,
      preferences,
    });

    logger.info({ jobId: job.id, userId, queuedJobId }, 'Job created and queued');

    res.status(201).json({
      id: job.id,
      status: job.status,
      businessType: job.businessType,
      industry: job.industry,
      keywords: job.keywords,
      createdAt: job.createdAt,
    });
  } catch (error) {
    logger.error({ error }, 'Error creating job');
    res.status(500).json({
      error: 'Internal Error',
      message: 'Failed to create job',
    });
  }
});

// List user's jobs
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { status, page = '1', limit = '10' } = req.query;

    const pageNum = Math.max(1, parseInt(page as string, 10));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit as string, 10)));
    const skip = (pageNum - 1) * limitNum;

    const where: { userId: string; status?: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' } = {
      userId,
      ...(status && { status: status as 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' }),
    };

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
        include: {
          _count: {
            select: { suggestions: true },
          },
        },
      }),
      prisma.job.count({ where }),
    ]);

    res.json({
      jobs: jobs.map((job) => ({
        id: job.id,
        status: job.status,
        businessType: job.businessType,
        industry: job.industry,
        keywords: job.keywords,
        suggestionsCount: job._count.suggestions,
        createdAt: job.createdAt,
        completedAt: job.completedAt,
      })),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    logger.error({ error }, 'Error listing jobs');
    res.status(500).json({
      error: 'Internal Error',
      message: 'Failed to list jobs',
    });
  }
});

// Get job details
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const { availableOnly } = req.query;

    const job = await prisma.job.findFirst({
      where: { id, userId },
      include: {
        suggestions: {
          where: availableOnly === 'true' ? { domainAvailable: true } : undefined,
          orderBy: { score: 'desc' },
        },
      },
    });

    if (!job) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Job not found',
      });
    }

    res.json({
      id: job.id,
      status: job.status,
      businessType: job.businessType,
      industry: job.industry,
      keywords: job.keywords,
      preferences: job.preferences,
      errorMessage: job.errorMessage,
      createdAt: job.createdAt,
      completedAt: job.completedAt,
      suggestions: job.suggestions.map((s) => ({
        id: s.id,
        name: s.name,
        domain: s.domain,
        domainAvailable: s.domainAvailable,
        reasoning: s.reasoning,
        score: s.score,
      })),
    });
  } catch (error) {
    logger.error({ error }, 'Error getting job');
    res.status(500).json({
      error: 'Internal Error',
      message: 'Failed to get job',
    });
  }
});

// Delete a job
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const job = await prisma.job.findFirst({
      where: { id, userId },
    });

    if (!job) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Job not found',
      });
    }

    await prisma.job.delete({ where: { id } });

    logger.info({ jobId: id, userId }, 'Job deleted');

    res.json({ message: 'Job deleted successfully' });
  } catch (error) {
    logger.error({ error }, 'Error deleting job');
    res.status(500).json({
      error: 'Internal Error',
      message: 'Failed to delete job',
    });
  }
});

export default router;
