import { Router } from 'express';
import * as v from 'valibot';
import { validateQuery } from '../../middleware/validation.js';
import { AuthController } from '../../controllers/AuthController.js';

const authorizeQuerySchema = v.object({
  response_type: v.literal('code'),
  client_id: v.pipe(v.string(), v.minLength(1)),
  redirect_uri: v.pipe(v.string(), v.url()),
  scope: v.optional(v.string()),
  state: v.optional(v.string()),
  code_challenge: v.pipe(v.string(), v.minLength(43), v.maxLength(128)),
  code_challenge_method: v.literal('S256'),
});

const router = Router();
const authController = new AuthController();

router.get(
  '/authorize',
  validateQuery(authorizeQuerySchema),
  authController.authenticateUser.bind(authController),
  authController.authorize.bind(authController)
);

router.get('/login', authController.login.bind(authController));

export { router as authorizeRouter };