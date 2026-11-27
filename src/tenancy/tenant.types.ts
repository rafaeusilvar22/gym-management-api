import type { Role } from '../generated/prisma/enums.js';

export interface TenantContext {
  id: string;
  role: Role;
}
