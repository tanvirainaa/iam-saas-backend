import { Router } from 'express';
import { tenantsController } from './controller';
import { authenticate } from '../../middleware/auth';
import { requirePermission } from '../../middleware/rbac';

const router = Router();

/**
 * @openapi
 * /tenants/me:
 *   get:
 *     summary: Get the current tenant
 *     tags: [Tenants]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: OK }
 */
router.get('/me', authenticate, requirePermission('tenants:read'), tenantsController.getCurrent);

export default router;
