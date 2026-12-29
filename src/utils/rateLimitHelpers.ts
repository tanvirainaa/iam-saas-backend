export const rateLimitKey = (req: { user?: { tenantId?: string }; ip?: string }) =>
  req.user?.tenantId || req.ip || 'anonymous';

export const authLimit = (env?: string) => (env === 'test' ? 1000 : 10);
export const globalLimit = (env?: string) => (env === 'test' ? 10000 : 100);