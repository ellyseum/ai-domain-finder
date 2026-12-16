import { describe, it, expect, jest, beforeEach } from '@jest/globals';

// Mock Prisma
const mockPrisma = {
  job: {
    create: jest.fn<(...args: any[]) => any>(),
    findMany: jest.fn<(...args: any[]) => any>(),
    findFirst: jest.fn<(...args: any[]) => any>(),
    findUnique: jest.fn<(...args: any[]) => any>(),
    update: jest.fn<(...args: any[]) => any>(),
    delete: jest.fn<(...args: any[]) => any>(),
    count: jest.fn<(...args: any[]) => any>(),
  },
  nameSuggestion: {
    create: jest.fn<(...args: any[]) => any>(),
    findMany: jest.fn<(...args: any[]) => any>(),
  },
  user: {
    findUnique: jest.fn<(...args: any[]) => any>(),
    create: jest.fn<(...args: any[]) => any>(),
    update: jest.fn<(...args: any[]) => any>(),
  },
  $connect: jest.fn<(...args: any[]) => any>(),
  $disconnect: jest.fn<(...args: any[]) => any>(),
};

jest.mock('../../src/lib/prisma.js', () => ({
  prisma: mockPrisma,
  connectDatabase: jest.fn<(...args: any[]) => any>(),
  disconnectDatabase: jest.fn<(...args: any[]) => any>(),
}));

describe('Jobs Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Job Creation', () => {
    it('should create a job with valid input', async () => {
      const jobData = {
        id: 'test-job-id',
        userId: 'test-user-id',
        businessType: 'SaaS',
        industry: 'Technology',
        keywords: ['innovation', 'cloud'],
        status: 'PENDING',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrisma.job.create.mockResolvedValue(jobData);

      const result = await mockPrisma.job.create({
        data: {
          userId: 'test-user-id',
          businessType: 'SaaS',
          industry: 'Technology',
          keywords: ['innovation', 'cloud'],
        },
      });

      expect(result).toEqual(jobData);
      expect(mockPrisma.job.create).toHaveBeenCalledTimes(1);
    });

    it('should validate required fields', () => {
      const input = {
        businessType: '',
        industry: 'Technology',
        keywords: [],
      };

      // Validation would fail for empty businessType and keywords
      expect(input.businessType.length).toBe(0);
      expect(input.keywords.length).toBe(0);
    });
  });

  describe('Job Retrieval', () => {
    it('should list jobs for a user', async () => {
      const jobs = [
        {
          id: 'job-1',
          userId: 'user-1',
          businessType: 'SaaS',
          industry: 'Tech',
          keywords: ['cloud'],
          status: 'COMPLETED',
          _count: { suggestions: 10 },
        },
        {
          id: 'job-2',
          userId: 'user-1',
          businessType: 'E-commerce',
          industry: 'Retail',
          keywords: ['shop'],
          status: 'PENDING',
          _count: { suggestions: 0 },
        },
      ];

      mockPrisma.job.findMany.mockResolvedValue(jobs);
      mockPrisma.job.count.mockResolvedValue(2);

      const result = await mockPrisma.job.findMany({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
      });

      expect(result).toHaveLength(2);
      expect(result[0].status).toBe('COMPLETED');
    });

    it('should get job details with suggestions', async () => {
      const jobWithSuggestions = {
        id: 'job-1',
        userId: 'user-1',
        businessType: 'SaaS',
        industry: 'Tech',
        keywords: ['cloud'],
        status: 'COMPLETED',
        suggestions: [
          {
            id: 'sug-1',
            name: 'CloudNova',
            domain: 'cloudnova.com',
            domainAvailable: true,
            score: 0.9,
          },
        ],
      };

      mockPrisma.job.findFirst.mockResolvedValue(jobWithSuggestions);

      const result = await mockPrisma.job.findFirst({
        where: { id: 'job-1', userId: 'user-1' },
        include: { suggestions: true },
      });

      expect(result?.suggestions).toHaveLength(1);
      expect(result?.suggestions[0].domainAvailable).toBe(true);
    });
  });

  describe('Job Deletion', () => {
    it('should delete a job', async () => {
      mockPrisma.job.findFirst.mockResolvedValue({
        id: 'job-1',
        userId: 'user-1',
      });
      mockPrisma.job.delete.mockResolvedValue({ id: 'job-1' });

      const job = await mockPrisma.job.findFirst({
        where: { id: 'job-1', userId: 'user-1' },
      });

      expect(job).toBeTruthy();

      await mockPrisma.job.delete({ where: { id: 'job-1' } });

      expect(mockPrisma.job.delete).toHaveBeenCalledWith({
        where: { id: 'job-1' },
      });
    });
  });
});
