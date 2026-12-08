import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { Role } from '../generated/prisma/enums.js';
import { CurrentTenant, TenantAccess } from '../tenancy/tenant.decorators.js';
import { TenantGuard } from '../tenancy/tenant.guard.js';
import type { TenantContext } from '../tenancy/tenant.types.js';
import { updateTenantProfileSchema, type UpdateTenantProfileInput } from './tenant-profile.schemas.js';
import { TenantProfileService } from './tenant-profile.service.js';

@Controller('tenant/profile')
@UseGuards(TenantGuard)
@TenantAccess(Role.OWNER)
export class TenantProfileController {
  constructor(private readonly profile: TenantProfileService) {}

  @Get()
  get(@CurrentTenant() tenant: TenantContext) {
    return this.profile.get(tenant.id);
  }

  @Patch()
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateTenantProfileSchema }) body: UpdateTenantProfileInput,
  ) {
    return this.profile.update(tenant.id, user.id, body);
  }
}
