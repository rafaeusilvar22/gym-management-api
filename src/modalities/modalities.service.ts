import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { scopeToTenant } from '../tenancy/tenant-scope.js';
import { DEFAULT_MODALITY_NAMES } from './modalities.defaults.js';
import type { CreateModalityInput, UpdateModalityInput } from './modalities.schemas.js';

const modalitySelect = { id: true, name: true, active: true } as const;

@Injectable()
export class ModalitiesService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenantId: string) {
    return scopeToTenant(this.prisma, tenantId).modality.findMany({
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      select: modalitySelect,
    });
  }

  async create(tenantId: string, actorId: string, input: CreateModalityInput) {
    const db = scopeToTenant(this.prisma, tenantId);
    await this.ensureNameAvailable(tenantId, input.name);

    const created = await db.modality.create({
      data: { tenantId, name: input.name },
      select: modalitySelect,
    });

    await this.audit(tenantId, actorId, 'MODALITY_CREATED', { modalityId: created.id });
    return created;
  }

  async update(tenantId: string, actorId: string, modalityId: string, input: UpdateModalityInput) {
    const db = scopeToTenant(this.prisma, tenantId);

    const current = await db.modality.findFirst({ where: { id: modalityId }, select: { id: true } });
    if (!current) {
      throw new NotFoundException('Modalidade não encontrada');
    }

    if (input.name !== undefined) {
      await this.ensureNameAvailable(tenantId, input.name, modalityId);
    }

    const updated = await db.modality.update({
      where: { id: modalityId },
      data: input,
      select: modalitySelect,
    });

    await this.audit(tenantId, actorId, 'MODALITY_UPDATED', { modalityId, fields: Object.keys(input) });
    return updated;
  }

  // Cria as modalidades iniciais de uma academia recém-criada.
  createDefaults(tenantId: string) {
    return this.prisma.modality.createMany({
      data: DEFAULT_MODALITY_NAMES.map((name) => ({ tenantId, name })),
    });
  }

  // Nome igual a outro da mesma academia, ignorando maiúsculas e acentos de caixa.
  private async ensureNameAvailable(tenantId: string, name: string, exceptId?: string) {
    const taken = await this.prisma.modality.findFirst({
      where: {
        tenantId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      select: { id: true },
    });

    if (taken) {
      throw new ConflictException('Já existe uma modalidade com este nome');
    }
  }

  private audit(tenantId: string, actorId: string, action: string, payload: Record<string, string | string[]>) {
    return this.prisma.auditLog.create({ data: { actorId, tenantId, action, payload } });
  }
}
