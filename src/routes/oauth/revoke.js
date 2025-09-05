import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as v from 'valibot';
import { validateBody } from '../../middleware/validation.js';
import { TokenController } from '../../controllers/TokenController.js';

const router = Router();
const tokenController = new TokenController();

const revocationRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 20, // 20 requests per minute per IP
  message: { error: 'too_many_requests', error_description: 'Too many revocation requests' },
  standardHeaders: true,
  legacyHeaders: false,
});

const revocationSchema = v.object({
  token: v.pipe(v.string(), v.minLength(1), v.maxLength(2000)),
  token_type_hint: v.optional(v.picklist(['access_token', 'refresh_token'])),
});

router.post('/revoke', 
  validateBody(revocationSchema),
  tokenController.revoke.bind(tokenController)
);

export { router as revokeRouter };