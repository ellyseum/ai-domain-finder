import { execFile } from 'child_process';
import { promisify } from 'util';
import { logger } from './logger.js';

const execFileAsync = promisify(execFile);

const DOMAIN_PATTERN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

type AvailabilityStatus = 'available' | 'taken' | 'unknown';

interface WhoisResult {
  available: boolean;
  status: AvailabilityStatus;
  rawData?: string;
  error?: string;
}

// TLD-specific patterns for detecting availability
// Each TLD has different WHOIS servers with different response formats
const TLD_PATTERNS: Record<string, { available: RegExp[]; taken: RegExp[] }> = {
  // Generic TLDs
  com: {
    available: [/no match for domain/i, /no match for/i],
    taken: [/domain name:/i, /registrar:/i, /creation date/i],
  },
  net: {
    available: [/no match for domain/i, /no match for/i],
    taken: [/domain name:/i, /registrar:/i, /creation date/i],
  },
  org: {
    available: [/not found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i, /creation date/i],
  },
  info: {
    available: [/not found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i, /registry domain id/i],
  },
  biz: {
    available: [/not found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  
  // Tech TLDs
  io: {
    available: [/not found/i, /no match/i, /is available/i],
    taken: [/domain name:/i, /registrar:/i, /creation date/i, /name server/i],
  },
  ai: {
    available: [/domain not found/i, /not found/i],
    taken: [/domain name:/i, /registrar:/i, /registry domain id/i, /creation date/i],
  },
  app: {
    available: [/not found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i, /creation date/i],
  },
  dev: {
    available: [/not found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i, /creation date/i],
  },
  tech: {
    available: [/not found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  
  // Country TLDs
  co: {
    available: [/not found/i, /no data found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i, /creation date/i],
  },
  me: {
    available: [/not found/i, /no match/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  tv: {
    available: [/no match/i, /not found/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  
  // Startup/Business TLDs
  startup: {
    available: [/not found/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  company: {
    available: [/not found/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  
  // New gTLDs (Identity Digital and others)
  xyz: {
    available: [/not found/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  online: {
    available: [/not found/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  site: {
    available: [/not found/i],
    taken: [/domain name:/i, /registrar:/i],
  },
  store: {
    available: [/not found/i],
    taken: [/domain name:/i, /registrar:/i],
  },
};

// Default patterns for unknown TLDs
const DEFAULT_PATTERNS = {
  available: [
    /not found/i,
    /no match/i,
    /no data found/i,
    /no entries found/i,
    /domain not found/i,
    /available for registration/i,
    /status:\s*free/i,
    /status:\s*available/i,
  ],
  taken: [
    /domain name:/i,
    /registrar:/i,
    /registrar whois/i,
    /creation date/i,
    /created:/i,
    /created on/i,
    /registry domain id/i,
    /name server:/i,
    /nameserver:/i,
    /nserver:/i,
    /registrant/i,
    /expir/i, // expiration, expires, expiry
  ],
};

// Rate limiting for WHOIS queries
const WHOIS_DELAY_MS = 1500;
let lastQueryTime = 0;

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractTld(domain: string): string {
  const parts = domain.toLowerCase().split('.');
  return parts[parts.length - 1];
}

async function rawWhoisLookup(domain: string): Promise<string> {
  if (!DOMAIN_PATTERN.test(domain)) {
    throw new Error(`Invalid domain: ${domain}`);
  }
  try {
    const { stdout, stderr } = await execFileAsync('whois', [domain], {
      timeout: 15000, // 15 second timeout
      maxBuffer: 1024 * 1024, // 1MB buffer
    });
    
    if (stderr && !stdout) {
      throw new Error(stderr);
    }
    
    return stdout || stderr || '';
  } catch (error) {
    const err = error as { code?: string; killed?: boolean; message?: string };
    if (err.killed) {
      throw new Error('WHOIS lookup timed out');
    }
    if (err.code === 'ENOENT') {
      throw new Error('whois command not found');
    }
    throw error;
  }
}

export async function checkDomainAvailability(domain: string): Promise<WhoisResult> {
  // Rate limit WHOIS queries
  const now = Date.now();
  const timeSinceLastQuery = now - lastQueryTime;
  if (timeSinceLastQuery < WHOIS_DELAY_MS) {
    await delay(WHOIS_DELAY_MS - timeSinceLastQuery);
  }
  lastQueryTime = Date.now();

  const tld = extractTld(domain);
  logger.info({ domain, tld }, 'Checking domain availability');

  try {
    const rawData = await rawWhoisLookup(domain);
    
    // Check for connection/lookup errors
    if (!rawData || rawData.length < 10) {
      logger.warn({ domain }, 'Empty WHOIS response');
      return {
        available: false,
        status: 'unknown',
        rawData,
        error: 'Empty response from WHOIS server',
      };
    }

    // Check for common error patterns
    const errorPatterns = [
      /connection refused/i,
      /connection timed out/i,
      /no whois server/i,
      /getaddrinfo.*failed/i,
      /name or service not known/i,
      /query rate limit/i,
      /too many requests/i,
    ];
    
    for (const pattern of errorPatterns) {
      if (pattern.test(rawData)) {
        logger.warn({ domain, pattern: pattern.source }, 'WHOIS error pattern detected');
        return {
          available: false,
          status: 'unknown',
          rawData,
          error: 'WHOIS server error or rate limited',
        };
      }
    }

    // Get TLD-specific patterns or use defaults
    const patterns = TLD_PATTERNS[tld] || DEFAULT_PATTERNS;
    
    // Check for "taken" patterns first (more reliable)
    const isTaken = patterns.taken.some((pattern) => pattern.test(rawData));
    
    // Check for "available" patterns
    const isAvailable = patterns.available.some((pattern) => pattern.test(rawData));

    let status: AvailabilityStatus;
    
    if (isTaken) {
      status = 'taken';
    } else if (isAvailable) {
      status = 'available';
    } else {
      // Can't determine - be conservative
      status = 'unknown';
    }

    logger.info(
      { domain, tld, status, isTaken, isAvailable, responseLength: rawData.length },
      'Domain availability check result'
    );

    return {
      available: status === 'available',
      status,
      rawData,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.warn({ domain, error: errorMessage }, 'WHOIS lookup failed');

    return {
      available: false,
      status: 'unknown',
      error: errorMessage,
    };
  }
}

export async function checkMultipleDomains(
  domains: string[]
): Promise<Map<string, WhoisResult>> {
  const results = new Map<string, WhoisResult>();

  for (const domain of domains) {
    const result = await checkDomainAvailability(domain);
    results.set(domain, result);
  }

  return results;
}
