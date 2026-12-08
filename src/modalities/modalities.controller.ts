import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { Role } from '../generated/prisma/enums.js';
import { CurrentTenant, TenantAccess } from '../tenancy/tenant.decorators.js';
import { TenantGuard } from '../tenancy/tenant.guard.js';
import type { TenantContext } from '../tenancy/tenant.types.js';
import {
  createModalitySchema,
  updateModalitySchema,
  type CreateModalityInput,
  type UpdateModalityInput,
} from './modalities.schemas.js';
import { ModalitiesService } from './modalities.service.js';

@Controller('tenant/modalities')
@UseGuards(TenantGuard)
@TenantAccess(Role.OWNER)
export class ModalitiesController {
  constructor(private readonly modalities: ModalitiesService) {}

  @Get()
  list(@CurrentTenant() tenant: TenantContext) {
    return this.modalities.list(tenant.id);
  }

  @Post()
  create(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body({ schema: createModalitySchema }) body: CreateModalityInput,
  ) {
    return this.modalities.create(tenant.id, user.id, body);
  }

  @Patch(':modalityId')
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('modalityId') modalityId: string,
    @Body({ schema: updateModalitySchema }) body: UpdateModalityInput,
  ) {
    return this.modalities.update(tenant.id, user.id, modalityId, body);
  }
}
