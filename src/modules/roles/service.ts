import { prisma } from '../../config/db';
import { AppError } from '../../utils/asyncHandler';
import { invalidateRolePermissionsCache } from '../../middleware/rbac';
import { CreateRoleDto, UpdateRolePermissionsDto } from './dto';

export const rolesService = {
  async list(tenantId: string) {
    return prisma.role.findMany({
      where: { tenantId },
      include: { permissions: { include: { permission: true } } },
    });
  },

  async create(tenantId: string, dto: CreateRoleDto) {
    const existing = await prisma.role.findFirst({ where: { tenantId, name: dto.name } });
    if (existing) throw new AppError(409, 'Role name already exists for this tenant');

    const perms = await prisma.permission.findMany({ where: { name: { in: dto.permissionNames } } });
    if (perms.length !== dto.permissionNames.length) {
      throw new AppError(400, 'One or more permission names are invalid');
    }

    return prisma.role.create({
      data: {
        tenantId,
        name: dto.name,
        permissions: { create: perms.map((p: { id: string }) => ({ permissionId: p.id })) },
      },
      include: { permissions: { include: { permission: true } } },
    });
  },

  async updatePermissions(tenantId: string, roleId: string, dto: UpdateRolePermissionsDto) {
    const role = await prisma.role.findFirst({ where: { id: roleId, tenantId } });
    if (!role) throw new AppError(404, 'Role not found');

    const perms = await prisma.permission.findMany({ where: { name: { in: dto.permissionNames } } });
    if (perms.length !== dto.permissionNames.length) {
      throw new AppError(400, 'One or more permission names are invalid');
    }

    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId } }),
      prisma.rolePermission.createMany({
        data: perms.map((p: { id: string }) => ({ roleId, permissionId: p.id })),
      }),
    ]);

    await invalidateRolePermissionsCache(roleId); // stale cache would otherwise serve old perms for up to 5 min

    return rolesService.list(tenantId).then((roles) => roles.find((r: { id: string }) => r.id === roleId));
  },
};
