import { prisma } from '../../config/db';
import { AppError } from '../../utils/asyncHandler';
import { UpdateUserDto } from './dto';

// All queries are scoped by tenantId — the multi-tenant isolation boundary.
export const usersService = {
  async list(tenantId: string) {
    return prisma.user.findMany({
      where: { tenantId },
      select: { id: true, email: true, createdAt: true, role: { select: { name: true } } },
    });
  },

  async getById(tenantId: string, userId: string) {
    const user = await prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: { id: true, email: true, createdAt: true, role: { select: { id: true, name: true } } },
    });
    if (!user) throw new AppError(404, 'User not found');
    return user;
  },

  async update(tenantId: string, userId: string, dto: UpdateUserDto) {
    const existing = await prisma.user.findFirst({ where: { id: userId, tenantId } });
    if (!existing) throw new AppError(404, 'User not found');

    if (dto.roleId) {
      const role = await prisma.role.findFirst({ where: { id: dto.roleId, tenantId } });
      if (!role) throw new AppError(400, 'Role does not belong to this tenant');
    }

    return prisma.user.update({
      where: { id: userId },
      data: { ...(dto.email && { email: dto.email }), ...(dto.roleId && { roleId: dto.roleId }) },
      select: { id: true, email: true, role: { select: { name: true } } },
    });
  },

  async remove(tenantId: string, userId: string) {
    const existing = await prisma.user.findFirst({ where: { id: userId, tenantId } });
    if (!existing) throw new AppError(404, 'User not found');
    await prisma.user.delete({ where: { id: userId } });
  },
};
