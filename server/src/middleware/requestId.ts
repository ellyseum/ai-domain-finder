import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { createRequestLogger } from '../lib/logger.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      log: ReturnType<typeof createRequestLogger>;
    }
  }
}

export function requestIdMiddleware(req: Request, _res: Response, next: NextFunction): void {
  // Use existing request ID from headers (for tracing) or generate new one
  const requestId =
    (req.headers['x-request-id'] as string) ||
    (req.headers['x-cloud-trace-context'] as string)?.split('/')[0] ||
    uuidv4();

  req.requestId = requestId;
  req.log = createRequestLogger(requestId, (req.user as { id?: string })?.id);

  next();
}

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  req.log?.error({ error: err, stack: err.stack }, 'Request error');

  const statusCode = (err as { statusCode?: number }).statusCode || 500;
  const message = process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message;

  res.status(statusCode).json({
    error: err.name || 'Error',
    message,
    requestId: req.requestId,
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  req.log?.warn({ path: req.path }, 'Route not found');
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} not found`,
    requestId: req.requestId,
  });
}
