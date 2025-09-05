import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as v from 'valibot';
import { validateBody } from '../../middleware/validation.js';
import { TokenController } from '../../controllers/TokenController.js';

const router = Router();
const tokenController = new TokenController();

const introspectionSchema = v.object({
  token: v.pipe(v.string(), v.minLength(1), v.maxLength(2000)),
  token_type_hint: v.optional(v.picklist(['access_token', 'refresh_token'])),
});

router.post('/introspect', 
  validateBody(introspectionSchema),
  tokenController.introspect.bind(tokenController)
);

export { router as introspectRouter };