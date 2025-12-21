import pino from 'pino';

// Severity levels for Google Cloud Logging
const gcpSeverityMap: Record<string, string> = {
  trace: 'DEBUG',
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
};

// Custom formatter for Google Cloud Logging
const gcpFormatter = {
  // Map pino levels to GCP severity
  formatters: {
    level(label: string) {
      return {
        severity: gcpSeverityMap[label] || 'DEFAULT',
        level: label,
      };
    },
    log(obj: Record<string, unknown>) {
      // Add trace context for Cloud Trace integration
      const traceHeader = obj['x-cloud-trace-context'] as string | undefined;
      if (traceHeader) {
        const [traceId] = traceHeader.split('/');
        const projectId = process.env.GOOGLE_CLOUD_PROJECT;
        if (projectId && traceId) {
          return {
            ...obj,
            'logging.googleapis.com/trace': `projects/${projectId}/traces/${traceId}`,
          };
        }
      }
      return obj;
    },
  },
};

// Create base logger configuration
const baseConfig: pino.LoggerOptions = {
  level: process.env.LOG_LEVEL || 'info',
  ...(process.env.NODE_ENV === 'production' ? gcpFormatter : {}),
};

// Create the logger instance
export const logger = pino(
  baseConfig,
  process.env.NODE_ENV === 'production'
    ? undefined
    : pino.transport({
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      })
);

// Create a child logger with request context
export function createRequestLogger(requestId: string, userId?: string) {
  return logger.child({
    requestId,
    userId,
  });
}

// Create a child logger for the worker
export function createWorkerLogger(workerId: string) {
  return logger.child({
    workerId,
    service: 'worker',
  });
}

export default logger;
