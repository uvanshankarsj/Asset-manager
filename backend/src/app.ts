import express from 'express';
import multer from 'multer';
import { configureTrustProxy, securityHeaders, corsPolicy, loginLimiter, signupLimiter } from './middleware/security';
import { requireAuth } from './middleware/requireAuth';
import { authRouter } from './routes/auth';
import { apiRouter } from './routes';

// Builds the Express app. The order of the middleware matters, top to bottom.
export function createApp() {
  const app = express();

  configureTrustProxy(app);
  app.use(securityHeaders);
  app.use(corsPolicy);
  app.use('/api/auth/login', loginLimiter);
  app.use('/api/auth/register', signupLimiter);

  // Forms are sent as multipart/form-data (text fields only), login and register as JSON
  app.use(multer().none());
  app.use(express.json({ limit: '300kb' }));

  // Login and register are open. Every other /api route needs a valid token.
  app.use('/api/auth', authRouter);
  app.use('/api', requireAuth);
  app.use('/api', apiRouter);

  return app;
}
