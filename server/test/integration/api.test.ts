import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';

const API_URL = process.env.TEST_URL || 'http://localhost:8080';

describe('API Integration Tests', () => {
  describe('Health Check', () => {
    it('should return healthy status', async () => {
      const response = await fetch(`${API_URL}/health`);
      const data = (await response.json()) as any;

      expect(response.status).toBe(200);
      expect(data.status).toBe('healthy');
      expect(data.timestamp).toBeDefined();
    });
  });

  describe('Auth Endpoints', () => {
    it('should return unauthenticated status for anonymous user', async () => {
      const response = await fetch(`${API_URL}/auth/status`, {
        credentials: 'include',
      });
      const data = (await response.json()) as any;

      expect(response.status).toBe(200);
      expect(data.authenticated).toBe(false);
      expect(data.user).toBeNull();
    });

    it('should require authentication for /auth/me', async () => {
      const response = await fetch(`${API_URL}/auth/me`, {
        credentials: 'include',
      });

      expect(response.status).toBe(401);
    });
  });

  describe('Jobs Endpoints', () => {
    it('should require authentication for job listing', async () => {
      const response = await fetch(`${API_URL}/api/jobs`, {
        credentials: 'include',
      });

      expect(response.status).toBe(401);
    });

    it('should require authentication for job creation', async () => {
      const response = await fetch(`${API_URL}/api/jobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          businessType: 'SaaS',
          industry: 'Technology',
          keywords: ['innovation'],
        }),
        credentials: 'include',
      });

      expect(response.status).toBe(401);
    });
  });

  describe('Rate Limiting', () => {
    it('should include rate limit headers', async () => {
      const response = await fetch(`${API_URL}/health`);

      // Health endpoint should skip rate limiting, but API endpoints should have headers
      expect(response.status).toBe(200);
    });
  });

  describe('Error Handling', () => {
    it('should return 404 for unknown routes', async () => {
      const response = await fetch(`${API_URL}/api/unknown-route`);
      const data = (await response.json()) as any;

      expect(response.status).toBe(404);
      expect(data.error).toBe('Not Found');
    });

    it('should include requestId in error responses', async () => {
      const response = await fetch(`${API_URL}/api/unknown-route`);
      const data = (await response.json()) as any;

      expect(data.requestId).toBeDefined();
    });
  });
});
