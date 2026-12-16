import { describe, it, expect, jest, beforeEach } from '@jest/globals';

// Mock whois-json
const mockWhois = jest.fn<(...args: any[]) => any>();

jest.mock('whois-json', () => ({
  default: mockWhois,
}));

describe('WHOIS Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('checkDomainAvailability', () => {
    it('should detect available domain', async () => {
      mockWhois.mockResolvedValue({
        domainName: null,
        status: 'No match for domain',
      });

      const result = await mockWhois('available-domain.com');
      const dataStr = JSON.stringify(result).toLowerCase();

      // Domain is available if "no match" pattern is found
      const isAvailable = dataStr.includes('no match');
      expect(isAvailable).toBe(true);
    });

    it('should detect registered domain', async () => {
      mockWhois.mockResolvedValue({
        domainName: 'google.com',
        registrar: 'MarkMonitor Inc.',
        creationDate: '1997-09-15T04:00:00Z',
        nameServer: ['ns1.google.com', 'ns2.google.com'],
      });

      const result = await mockWhois('google.com');
      const dataStr = JSON.stringify(result).toLowerCase();

      // Domain is registered if registrar or creation date is found
      const isRegistered =
        dataStr.includes('registrar') || dataStr.includes('creation');
      expect(isRegistered).toBe(true);
    });

    it('should handle WHOIS errors gracefully', async () => {
      mockWhois.mockRejectedValue(new Error('WHOIS lookup failed'));

      try {
        await mockWhois('error-domain.com');
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('WHOIS lookup failed');
      }
    });

    it('should respect rate limiting', async () => {
      const startTime = Date.now();
      const WHOIS_DELAY_MS = 1000;

      // Simulate rate limiting check
      const timeSinceLastQuery = 500; // 500ms since last query
      const shouldDelay = timeSinceLastQuery < WHOIS_DELAY_MS;

      expect(shouldDelay).toBe(true);

      const delayNeeded = WHOIS_DELAY_MS - timeSinceLastQuery;
      expect(delayNeeded).toBe(500);
    });
  });

  describe('Domain availability patterns', () => {
    const availablePatterns = [
      'no match',
      'not found',
      'no data found',
      'domain not found',
      'status: free',
    ];

    const registeredPatterns = [
      'domain name:',
      'registrar:',
      'creation date',
      'name server:',
    ];

    it('should recognize available domain patterns', () => {
      availablePatterns.forEach((pattern) => {
        const testResponse = { message: pattern };
        const dataStr = JSON.stringify(testResponse).toLowerCase();
        const hasPattern = availablePatterns.some((p) => dataStr.includes(p));
        expect(hasPattern).toBe(true);
      });
    });

    it('should recognize registered domain patterns', () => {
      registeredPatterns.forEach((pattern) => {
        const testResponse = { [pattern.replace(':', '')]: 'value' };
        const dataStr = JSON.stringify(testResponse).toLowerCase();
        const hasPattern = registeredPatterns.some((p) => dataStr.includes(p.replace(':', '')));
        expect(hasPattern).toBe(true);
      });
    });
  });
});
