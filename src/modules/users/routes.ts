import { Router } from 'express';
import { usersController } from './controller';
import { authenticate } from '../../middleware/auth';
import { requirePermission } from '../../middleware/rbac';

const router = Router();

/**
 * @openapi
 * /users:
 *   get:
 *     summary: List users in the current tenant
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: OK }
 */
router.get('/', authenticate, requirePermission('users:read'), usersController.list);

/**
 * @openapi
 * /users/{id}:
 *   get:
 *     summary: Get a user by id
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200: { description: OK }
 *       404: { description: Not found }
 */
router.get('/:id', authenticate, requirePermission('users:read'), usersController.getById);

/**
 * @openapi
 * /users/{id}:
 *   patch:
 *     summary: Update a user's email or role
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: OK }
 */
router.patch('/:id', authenticate, requirePermission('users:write'), usersController.update);

/**
 * @openapi
 * /users/{id}:
 *   delete:
 *     summary: Delete a user
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       204: { description: No Content }
 */
router.delete('/:id', authenticate, requirePermission('users:delete'), usersController.remove);

export default router;
