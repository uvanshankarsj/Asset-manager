import type { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

// Behind a reverse proxy (Render, Railway, nginx, ...) every request appears to come from the proxy.
// Set TRUST_PROXY to the number of proxies in front of this server (usually 1) so the real client IP is used,
// which the login rate limit depends on. Leave it unset when running locally.
export function configureTrustProxy(app: Express) {
  if (process.env.TRUST_PROXY) {
    const hops = Number(process.env.TRUST_PROXY);
    app.set('trust proxy', Number.isInteger(hops) ? hops : process.env.TRUST_PROXY);
  }
}

// Security headers (no sniffing, no framing, HSTS over https, ...)
export const securityHeaders = helmet();

// Only the frontend may call this API from a browser.
// Set CORS_ORIGIN in .env (comma separated) when the frontend is hosted somewhere else.
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

export const corsPolicy = cors({
  origin: (origin, callback) => {
    // Requests without an Origin header (curl, server to server, tests) are not browser cross-site calls
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
});

// Slow down password guessing. Failed logins count, successful ones don't.
// Limits can be raised with AUTH_MAX_ATTEMPTS / AUTH_MAX_SIGNUPS in .env.
const tooMany = { success: false, message: 'Too many attempts. Please wait a few minutes and try again.' };

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_MAX_ATTEMPTS) || 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany,
});

export const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.AUTH_MAX_SIGNUPS) || 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooMany,
});
