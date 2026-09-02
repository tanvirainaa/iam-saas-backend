import { prisma } from '../../config/db';
import { AppError } from '../../utils/asyncHandler';

export const tenantsService = {
  async getCurrent(tenantId: string) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { _count: { select: { users: true, roles: true } } },
    });
    if (!tenant) throw new AppError(404, 'Tenant not found');
    return tenant;
  },
};
