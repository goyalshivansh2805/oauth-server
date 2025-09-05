import { Router } from 'express';
import { WellKnownController } from '../../controllers/WellKnownController.js';

const router = Router();
const wellKnownController = new WellKnownController();

router.get('/jwks.json', wellKnownController.jwks.bind(wellKnownController));

router.get('/openid_configuration', wellKnownController.openidConfiguration.bind(wellKnownController));

export { router as wellKnownRouter };