import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as v from 'valibot';
import { validateBody } from '../../middleware/validation.js';
import { TokenController } from '../../controllers/TokenController.js';

const tokenRequestSchema = v.variant('grant_type', [
  v.object({
    grant_type: v.literal('authorization_code'),
    code: v.pipe(v.string(), v.minLength(1)),
    redirect_uri: v.pipe(v.string(), v.url()),
    client_id: v.pipe(v.string(), v.minLength(1)),
    client_secret: v.optional(v.string()),
    code_verifier: v.pipe(v.string(), v.minLength(43), v.maxLength(128)),
  }),
  v.object({
    grant_type: v.literal('refresh_token'),
    refresh_token: v.pipe(v.string(), v.minLength(1)),
    client_id: v.pipe(v.string(), v.minLength(1)),
    client_secret: v.optional(v.string()),
    scope: v.optional(v.string()),
  }),
  v.object({
    grant_type: v.literal('client_credentials'),
    client_id: v.pipe(v.string(), v.minLength(1)),
    client_secret: v.pipe(v.string(), v.minLength(1)),
    scope: v.optional(v.string()),
  }),
]);

const router = Router();
const tokenController = new TokenController();

const tokenRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 requests per windowMs
  message: { 
    error: 'too_many_requests', 
    error_description: 'Rate limit exceeded for token endpoint' 
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  '/token',
  tokenRateLimit,
  validateBody(tokenRequestSchema),
  tokenController.token.bind(tokenController)
);

export { router as tokenRouter };