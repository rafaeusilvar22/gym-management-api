import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { scopeToTenant } from '../tenancy/tenant-scope.js';
import {
  addDays,
  addMonths,
  dueStatus,
  PERIOD_MONTHS,
  periodEnd,
  todayInSaoPaulo,
  type BillingPeriodKey,
} from './billing.rules.js';
import type {
  CreateContractInput,
  CreatePaymentInput,
  CreatePlanInput,
  CreateStudentInput,
  UpdatePlanInput,
  UpdateStudentInput,
} from './billing.schemas.js';

const planSelect = { id: true, name: true, priceCents: true, periodicity: true, active: true } as const;
const paymentSelect = {
  id: true,
  amountCents: true,
  periodStart: true,
  periodEnd: true,
  method: true,
  paidAt: true,
  // Quem confirmou o recebimento (usuário logado na hora do registro).
  registeredBy: { select: { name: true, email: true } },
} as const;

// "2026-03-10" vira 10/03/2026 à meia-noite UTC, como o Prisma guarda @db.Date.
const parseDate = (value: string) => new Date(`${value}T00:00:00Z`);

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- Planos ----

  listPlans(tenantId: string) {
    return scopeToTenant(this.prisma, tenantId).plan.findMany({
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      select: planSelect,
    });
  }

  async createPlan(tenantId: string, actorId: string, input: CreatePlanInput) {
    await this.ensurePlanNameAvailable(tenantId, input.name);

    const created = await this.prisma.plan.create({
      data: { tenantId, ...input },
      select: planSelect,
    });

    await this.audit(tenantId, actorId, 'PLAN_CREATED', { planId: created.id });
    return created;
  }

  // Alterar o valor vale só para contratos novos; os existentes mantêm o valor combinado.
  async updatePlan(tenantId: string, actorId: string, planId: string, input: UpdatePlanInput) {
    const db = scopeToTenant(this.prisma, tenantId);
    const current = await db.plan.findFirst({ where: { id: planId }, select: { id: true } });
    if (!current) throw new NotFoundException('Plano não encontrado');

    if (input.name !== undefined) {
      await this.ensurePlanNameAvailable(tenantId, input.name, planId);
    }

    const updated = await db.plan.update({ where: { id: planId }, data: input, select: planSelect });
    await this.audit(tenantId, actorId, 'PLAN_UPDATED', { planId, fields: Object.keys(input) });
    return updated;
  }

  // ---- Alunos ----

  // Lista de alunos com o contrato ativo e a situação do pagamento.
  async listStudents(tenantId: string) {
    const db = scopeToTenant(this.prisma, tenantId);

    const students = await db.student.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        contracts: {
          where: { status: 'ACTIVE' },
          take: 1,
          select: {
            id: true,
            nextDueDate: true,
            priceCents: true,
            periodicity: true,
            plan: { select: { name: true } },
          },
        },
      },
    });

    const today = todayInSaoPaulo();

    return students.map(({ contracts, ...student }) => {
      const contract = contracts[0];

      return {
        ...student,
        contract: contract
          ? {
              id: contract.id,
              planName: contract.plan.name,
              priceCents: contract.priceCents,
              periodicity: contract.periodicity,
              nextDueDate: contract.nextDueDate,
              paymentStatus: dueStatus(contract.nextDueDate, today),
            }
          : null,
      };
    });
  }

  async createStudent(tenantId: string, actorId: string, input: CreateStudentInput) {
    const created = await this.prisma.student.create({
      data: { tenantId, name: input.name, email: input.email ?? null, phone: input.phone ?? null },
      select: { id: true, name: true },
    });

    await this.audit(tenantId, actorId, 'STUDENT_CREATED', { studentId: created.id });
    return created;
  }

  async getStudent(tenantId: string, studentId: string) {
    const db = scopeToTenant(this.prisma, tenantId);

    const student = await db.student.findFirst({
      where: { id: studentId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
        contracts: {
          orderBy: { startDate: 'desc' },
          select: {
            id: true,
            status: true,
            priceCents: true,
            periodicity: true,
            startDate: true,
            nextDueDate: true,
            endedAt: true,
            plan: { select: { id: true, name: true } },
            payments: { orderBy: { paidAt: 'desc' }, take: 50, select: paymentSelect },
          },
        },
      },
    });

    if (!student) throw new NotFoundException('Aluno não encontrado');

    const today = todayInSaoPaulo();

    return {
      ...student,
      contracts: student.contracts.map((contract) => ({
        ...contract,
        paymentStatus: contract.status === 'ACTIVE' ? dueStatus(contract.nextDueDate, today) : null,
      })),
    };
  }

  async updateStudent(tenantId: string, actorId: string, studentId: string, input: UpdateStudentInput) {
    const db = scopeToTenant(this.prisma, tenantId);
    const current = await db.student.findFirst({ where: { id: studentId }, select: { id: true } });
    if (!current) throw new NotFoundException('Aluno não encontrado');

    const updated = await db.student.update({
      where: { id: studentId },
      data: input,
      select: { id: true, name: true, email: true, phone: true },
    });

    await this.audit(tenantId, actorId, 'STUDENT_UPDATED', { studentId, fields: Object.keys(input) });
    return updated;
  }

  // ---- Contratos ----

  // O contrato copia o valor e a periodicidade do plano. O primeiro vencimento é a data de início.
  async createContract(tenantId: string, actorId: string, studentId: string, input: CreateContractInput) {
    const db = scopeToTenant(this.prisma, tenantId);

    const student = await db.student.findFirst({ where: { id: studentId }, select: { id: true } });
    if (!student) throw new NotFoundException('Aluno não encontrado');

    const plan = await db.plan.findFirst({ where: { id: input.planId, active: true }, select: planSelect });
    if (!plan) throw new BadRequestException('Plano não encontrado ou desativado');

    const activeContract = await db.contract.findFirst({
      where: { studentId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (activeContract) {
      throw new ConflictException('O aluno já tem um contrato ativo. Encerre-o antes de criar outro');
    }

    const startDate = parseDate(input.startDate);

    const created = await db.contract.create({
      data: {
        tenantId,
        studentId,
        planId: plan.id,
        priceCents: plan.priceCents,
        periodicity: plan.periodicity,
        startDate,
        nextDueDate: startDate,
      },
      select: { id: true, status: true, nextDueDate: true },
    });

    await this.audit(tenantId, actorId, 'CONTRACT_CREATED', { contractId: created.id, studentId, planId: plan.id });
    return created;
  }

  async endContract(tenantId: string, actorId: string, contractId: string) {
    const db = scopeToTenant(this.prisma, tenantId);

    const contract = await db.contract.findFirst({
      where: { id: contractId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!contract) throw new NotFoundException('Contrato ativo não encontrado');

    await db.contract.update({
      where: { id: contractId },
      data: { status: 'ENDED', endedAt: new Date() },
    });

    await this.audit(tenantId, actorId, 'CONTRACT_ENDED', { contractId });
    return { id: contractId, status: 'ENDED' as const };
  }

  // ---- Pagamentos ----

  // Registra um ou mais períodos seguidos a partir do vencimento atual (ex.: 3 mensalidades).
  // Tudo acontece numa transação; o vencimento só avança se ninguém registrou antes.
  async registerPayment(tenantId: string, actorId: string, contractId: string, input: CreatePaymentInput) {
    const db = scopeToTenant(this.prisma, tenantId);

    const contract = await db.contract.findFirst({
      where: { id: contractId, status: 'ACTIVE' },
      select: { id: true, nextDueDate: true, priceCents: true, periodicity: true },
    });
    if (!contract) throw new NotFoundException('Contrato ativo não encontrado');

    const periodicity = contract.periodicity as BillingPeriodKey;
    const months = PERIOD_MONTHS[periodicity];

    // Cada período começa onde o anterior termina, do mesmo jeito que um pagamento por vez.
    const periods: { start: Date; end: Date }[] = [];
    let cursor = contract.nextDueDate;
    for (let i = 0; i < input.periods; i++) {
      periods.push({ start: cursor, end: periodEnd(cursor, periodicity) });
      cursor = addMonths(cursor, months);
    }
    const newNextDueDate = cursor;

    const payments = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.contract.updateMany({
        where: { id: contractId, status: 'ACTIVE', nextDueDate: contract.nextDueDate },
        data: { nextDueDate: newNextDueDate },
      });

      if (count !== 1) {
        throw new ConflictException('Este período já foi pago. Atualize a tela');
      }

      const created = [];
      for (const period of periods) {
        created.push(
          await tx.payment.create({
            data: {
              tenantId,
              contractId,
              amountCents: contract.priceCents,
              periodStart: period.start,
              periodEnd: period.end,
              method: input.method,
              registeredById: actorId,
            },
            select: paymentSelect,
          }),
        );
      }
      return created;
    });

    await this.audit(tenantId, actorId, 'PAYMENT_REGISTERED', {
      contractId,
      paymentCount: payments.length,
      totalCents: contract.priceCents * payments.length,
      periodStart: contract.nextDueDate.toISOString().slice(0, 10),
    });

    return payments;
  }

  // ---- Mensalidades a vencer ----

  // Contratos ativos com vencimento dentro da janela, inclusive os já atrasados,
  // que são justamente os que a recepção precisa cobrar.
  async listUpcomingDues(tenantId: string, days: number) {
    const db = scopeToTenant(this.prisma, tenantId);
    const today = todayInSaoPaulo();
    const limit = addDays(today, days);

    const contracts = await db.contract.findMany({
      where: { status: 'ACTIVE', nextDueDate: { lte: limit } },
      orderBy: { nextDueDate: 'asc' },
      select: {
        id: true,
        nextDueDate: true,
        priceCents: true,
        periodicity: true,
        student: { select: { id: true, name: true, phone: true } },
        plan: { select: { name: true } },
      },
    });

    return contracts.map((contract) => ({
      contractId: contract.id,
      studentId: contract.student.id,
      studentName: contract.student.name,
      phone: contract.student.phone,
      planName: contract.plan.name,
      priceCents: contract.priceCents,
      periodicity: contract.periodicity,
      nextDueDate: contract.nextDueDate,
      paymentStatus: dueStatus(contract.nextDueDate, today),
    }));
  }

  // ---- Auxiliares ----

  private async ensurePlanNameAvailable(tenantId: string, name: string, exceptId?: string) {
    const taken = await this.prisma.plan.findFirst({
      where: {
        tenantId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      select: { id: true },
    });

    if (taken) {
      throw new ConflictException('Já existe um plano com este nome');
    }
  }

  private audit(tenantId: string, actorId: string, action: string, payload: Record<string, string | number | string[]>) {
    return this.prisma.auditLog.create({ data: { actorId, tenantId, action, payload } });
  }
}
