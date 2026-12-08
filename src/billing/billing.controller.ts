import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { Role } from '../generated/prisma/enums.js';
import { CurrentTenant, TenantAccess } from '../tenancy/tenant.decorators.js';
import { TenantGuard } from '../tenancy/tenant.guard.js';
import type { TenantContext } from '../tenancy/tenant.types.js';
import { BillingService } from './billing.service.js';
import {
  createContractSchema,
  createPaymentSchema,
  createPlanSchema,
  upcomingDuesQuerySchema,
  createStudentSchema,
  updatePlanSchema,
  updateStudentSchema,
  type CreateContractInput,
  type CreatePaymentInput,
  type CreatePlanInput,
  type CreateStudentInput,
  type UpdatePlanInput,
  type UpdateStudentInput,
} from './billing.schemas.js';

// Planos são definidos pelo dono; alunos, contratos e pagamentos são compartilhados com a recepção.
@Controller('tenant')
@UseGuards(TenantGuard)
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('plans')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  listPlans(@CurrentTenant() tenant: TenantContext) {
    return this.billing.listPlans(tenant.id);
  }

  @Post('plans')
  @TenantAccess(Role.OWNER)
  createPlan(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body({ schema: createPlanSchema }) body: CreatePlanInput,
  ) {
    return this.billing.createPlan(tenant.id, user.id, body);
  }

  @Patch('plans/:planId')
  @TenantAccess(Role.OWNER)
  updatePlan(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('planId') planId: string,
    @Body({ schema: updatePlanSchema }) body: UpdatePlanInput,
  ) {
    return this.billing.updatePlan(tenant.id, user.id, planId, body);
  }

  @Get('charges/upcoming')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  listUpcomingDues(@CurrentTenant() tenant: TenantContext, @Query('days') days?: string) {
    const parsed = upcomingDuesQuerySchema.safeParse({ days });
    if (!parsed.success) {
      throw new BadRequestException('Parâmetro days inválido (use um número de 0 a 90)');
    }
    return this.billing.listUpcomingDues(tenant.id, parsed.data.days);
  }

  @Get('students')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  listStudents(@CurrentTenant() tenant: TenantContext) {
    return this.billing.listStudents(tenant.id);
  }

  @Post('students')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  createStudent(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body({ schema: createStudentSchema }) body: CreateStudentInput,
  ) {
    return this.billing.createStudent(tenant.id, user.id, body);
  }

  @Get('students/:studentId')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  getStudent(@CurrentTenant() tenant: TenantContext, @Param('studentId') studentId: string) {
    return this.billing.getStudent(tenant.id, studentId);
  }

  @Patch('students/:studentId')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  updateStudent(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('studentId') studentId: string,
    @Body({ schema: updateStudentSchema }) body: UpdateStudentInput,
  ) {
    return this.billing.updateStudent(tenant.id, user.id, studentId, body);
  }

  @Post('students/:studentId/contracts')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  createContract(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('studentId') studentId: string,
    @Body({ schema: createContractSchema }) body: CreateContractInput,
  ) {
    return this.billing.createContract(tenant.id, user.id, studentId, body);
  }

  @Post('contracts/:contractId/end')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  endContract(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('contractId') contractId: string,
  ) {
    return this.billing.endContract(tenant.id, user.id, contractId);
  }

  @Post('contracts/:contractId/payments')
  @TenantAccess(Role.OWNER, Role.RECEPTIONIST)
  registerPayment(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('contractId') contractId: string,
    @Body({ schema: createPaymentSchema }) body: CreatePaymentInput,
  ) {
    return this.billing.registerPayment(tenant.id, user.id, contractId, body);
  }
}
