import rateLimit from 'express-rate-limit';
import { appConfig } from '../config/index.js';

const createRateLimiter = (options = {}) => {
  return rateLimit({
    windowMs: options.windowMs || appConfig.security.rateLimitWindowMs,
    max: options.max || appConfig.security.rateLimitMaxRequests,
    message: {
      error: 'too_many_requests',
      error_description: 'Rate limit exceeded. Please try again later.',
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      return req.ip || 'unknown';
    },
    handler: (req, res) => {
      res.status(429).json({
        error: 'too_many_requests',
        error_description: 'Rate limit exceeded. Please try again later.',
        retry_after: Math.ceil(options.windowMs / 1000) || Math.ceil(appConfig.security.rateLimitWindowMs / 1000),
      });
    },
    ...options,
  });
};

export const generalRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Generous limit for general API usage
});

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // More restrictive for auth endpoints
});

export const tokenRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Moderate limit for token operations
});

export const strictRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Very restrictive for sensitive operations
});

export const healthRateLimiter = createRateLimiter({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // High limit for health checks
});