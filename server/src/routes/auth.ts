import { Router, Request, Response, NextFunction } from 'express';
import type { Router as RouterType } from 'express';
import passport from 'passport';
import { authLimiter } from '../middleware/rateLimiter.js';
import { requireAuth } from '../middleware/auth.js';
import { logger } from '../lib/logger.js';

const router: RouterType = Router();

// Apply rate limiting to auth routes
router.use(authLimiter);

// Initiate Google OAuth
router.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
  })
);

// Google OAuth callback
router.get(
  '/google/callback',
  passport.authenticate('google', {
    failureRedirect: '/login?error=auth_failed',
  }),
  (req: Request, res: Response) => {
    logger.info({ userId: req.user?.id }, 'User logged in via Google OAuth');
    res.redirect(process.env.FRONTEND_URL || '/');
  }
);

// Get current user
router.get('/me', requireAuth, (req: Request, res: Response) => {
  const user = req.user;
  res.json({
    id: user?.id,
    email: user?.email,
    name: user?.name,
    picture: user?.picture,
  });
});

// Logout
router.post('/logout', (req: Request, res: Response, next: NextFunction) => {
  const userId = req.user?.id;
  req.logout((err) => {
    if (err) {
      logger.error({ error: err }, 'Logout error');
      return next(err);
    }
    req.session.destroy((sessionErr) => {
      if (sessionErr) {
        logger.error({ error: sessionErr }, 'Session destruction error');
      }
      logger.info({ userId }, 'User logged out');
      res.json({ message: 'Logged out successfully' });
    });
  });
});

// Check authentication status
router.get('/status', (req: Request, res: Response) => {
  res.json({
    authenticated: req.isAuthenticated(),
    user: req.user
      ? {
          id: req.user.id,
          email: req.user.email,
          name: req.user.name,
          picture: req.user.picture,
        }
      : null,
  });
});

export default router;
