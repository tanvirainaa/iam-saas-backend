import { Router } from 'express';
import { rolesController } from './controller';
import { authenticate } from '../../middleware/auth';
import { requirePermission } from '../../middleware/rbac';

const router = Router();

/**
 * @openapi
 * /roles:
 *   get:
 *     summary: List roles for the current tenant
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: OK }
 */
router.get('/', authenticate, requirePermission('roles:read'), rolesController.list);

/**
 * @openapi
 * /roles:
 *   post:
 *     summary: Create a custom role with a set of permissions
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Created }
 */
router.post('/', authenticate, requirePermission('roles:write'), rolesController.create);

/**
 * @openapi
 * /roles/{id}/permissions:
 *   put:
 *     summary: Replace a role's permission set
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: OK }
 */
router.put('/:id/permissions', authenticate, requirePermission('roles:write'), rolesController.updatePermissions);

export default router;
