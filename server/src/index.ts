import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import session from 'express-session';
import pinoHttp from 'pino-http';
import { connectDatabase, prisma } from './lib/prisma.js';
import { initializeQueue } from './lib/queue.js';
import { logger } from './lib/logger.js';
import { configurePassport } from './config/passport.js';
import { resolveSessionSecret } from './config/sessionSecret.js';
import passport from 'passport';
import { generalLimiter } from './middleware/rateLimiter.js';
import { requestIdMiddleware, errorHandler, notFoundHandler } from './middleware/requestId.js';

import authRoutes from './routes/auth.js';
import jobsRoutes from './routes/jobs.js';

const app = express();
const PORT = process.env.PORT || 8080;

// Trust proxy for Cloud Run
app.set('trust proxy', 1);

// Security middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  })
);

// Request logging
app.use(
  pinoHttp({
    logger,
    customProps: (req) => ({
      requestId: req.requestId,
    }),
  })
);

// Request ID middleware
app.use(requestIdMiddleware);

// Body parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Session configuration
const sessionConfig: session.SessionOptions = {
  secret: resolveSessionSecret(),
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  },
};

// Use Prisma session store
import { PrismaSessionStore } from './lib/sessionStore.js';
sessionConfig.store = new PrismaSessionStore(prisma);

app.use(session(sessionConfig));

// Passport initialization
configurePassport();
app.use(passport.initialize());
app.use(passport.session());

// Rate limiting
app.use('/api', generalLimiter);

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Routes
app.use('/auth', authRoutes);
app.use('/api/jobs', jobsRoutes);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Start server
async function start() {
  try {
    // Connect to database
    await connectDatabase();
    logger.info('Database connected');

    // Initialize job queue (for sending jobs, not processing)
    await initializeQueue();
    logger.info('Job queue initialized');

    // Start HTTP server
    app.listen(PORT, () => {
      logger.info({ port: PORT }, 'API server started');
    });
  } catch (error) {
    logger.fatal({ error }, 'Failed to start server');
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});

start();
