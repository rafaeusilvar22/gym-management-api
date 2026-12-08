import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InvitationsService } from '../invitations/invitations.service.js';
import { inviteSchema, type InviteInput } from '../invitations/invitations.schemas.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { Role } from '../generated/prisma/enums.js';
import { TenantAccess } from '../tenancy/tenant.decorators.js';
import { TenantGuard } from '../tenancy/tenant.guard.js';
import { CurrentTenant } from '../tenancy/tenant.decorators.js';
import type { TenantContext } from '../tenancy/tenant.types.js';
import { MembershipsService } from './memberships.service.js';
import { updateMembershipSchema, type UpdateMembershipInput } from './memberships.schemas.js';
import { TrainersService } from './trainers.service.js';
import { updateTrainerSchema, type UpdateTrainerInput } from './trainers.schemas.js';

@Controller('tenant')
export class MembershipsController {
  constructor(
    private readonly memberships: MembershipsService,
    private readonly invitations: InvitationsService,
    private readonly trainers: TrainersService,
  ) {}

  @Get('memberships')
  @UseGuards(TenantGuard)
  @TenantAccess(Role.OWNER, Role.TRAINER)
  list(@CurrentTenant() tenant: TenantContext) {
    return this.memberships.list(tenant.id);
  }

  @Patch('memberships/:membershipId')
  @UseGuards(TenantGuard)
  @TenantAccess(Role.OWNER)
  update(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('membershipId') membershipId: string,
    @Body({ schema: updateMembershipSchema }) body: UpdateMembershipInput,
  ) {
    return this.memberships.update(tenant.id, user.id, membershipId, body);
  }

  @Get('receptionists')
  @UseGuards(TenantGuard)
  @TenantAccess(Role.OWNER)
  listReceptionists(@CurrentTenant() tenant: TenantContext) {
    return this.memberships.listByRole(tenant.id, Role.RECEPTIONIST);
  }

  @Get('trainers')
  @UseGuards(TenantGuard)
  @TenantAccess(Role.OWNER)
  listTrainers(@CurrentTenant() tenant: TenantContext) {
    return this.trainers.list(tenant.id);
  }

  @Patch('trainers/:membershipId')
  @UseGuards(TenantGuard)
  @TenantAccess(Role.OWNER)
  updateTrainer(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('membershipId') membershipId: string,
    @Body({ schema: updateTrainerSchema }) body: UpdateTrainerInput,
  ) {
    return this.trainers.update(tenant.id, user.id, membershipId, body);
  }

  @Post('invitations')
  @UseGuards(TenantGuard)
  @TenantAccess(Role.OWNER)
  invite(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body({ schema: inviteSchema }) body: InviteInput,
  ) {
    return this.invitations.create({
      tenantId: tenant.id,
      email: body.email,
      role: body.role,
      createdById: user.id,
    });
  }
}
