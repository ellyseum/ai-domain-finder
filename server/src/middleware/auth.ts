import { Request, Response, NextFunction } from 'express';
import { logger } from '../lib/logger.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
}

declare global {
  namespace Express {
    interface User extends AuthenticatedUser {}
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (req.isAuthenticated() && req.user) {
    return next();
  }

  logger.warn({ path: req.path, ip: req.ip }, 'Unauthorized access attempt');
  res.status(401).json({
    error: 'Unauthorized',
    message: 'Please log in to access this resource',
  });
}

export function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  // Simply continue - passport will have already attached user if authenticated
  next();
}
