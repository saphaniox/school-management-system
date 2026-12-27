import { Router } from 'express';
import * as controller from '../controllers/resource.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePasswordChanged } from '../middleware/require-password-change.js';
import { requireTrustedOrigin } from '../middleware/require-origin.js';

const resourceRoutes = Router();
resourceRoutes.use(authenticate, requirePasswordChanged);
resourceRoutes.get('/:resource', controller.list);
resourceRoutes.post('/:resource', requireTrustedOrigin, controller.create);
resourceRoutes.patch('/:resource/:id', requireTrustedOrigin, controller.update);
resourceRoutes.delete('/:resource/:id', requireTrustedOrigin, controller.remove);

export default resourceRoutes;
