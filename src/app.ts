import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger';
import { errorHandler } from './middleware/errorHandler';
import { globalLimiter } from './middleware/rateLimiter';

import authRoutes from './modules/auth/routes';
import userRoutes from './modules/users/routes';
import roleRoutes from './modules/roles/routes';
import tenantRoutes from './modules/tenants/routes';

export const app = express();

app.use(express.json());
app.use(globalLimiter);

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/roles', roleRoutes);
app.use('/tenants', tenantRoutes);

app.use(errorHandler);
