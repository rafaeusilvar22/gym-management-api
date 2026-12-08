import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { scopeToTenant } from '../tenancy/tenant-scope.js';
import type { UpdateTrainerInput } from './trainers.schemas.js';

const trainerSelect = {
  id: true,
  status: true,
  startedAt: true,
  endedAt: true,
  phone: true,
  cref: true,
  user: { select: { id: true, email: true, name: true } },
  modalities: {
    select: { modality: { select: { id: true, name: true, active: true } } },
  },
} as const;

type TrainerRow = {
  modalities: { modality: { id: string; name: string; active: boolean } }[];
  [key: string]: unknown;
};

// Achata a relação de modalidades para uma lista simples na resposta.
function toTrainerView<T extends TrainerRow>({ modalities, ...rest }: T) {
  return { ...rest, modalities: modalities.map((link) => link.modality) };
}

@Injectable()
export class TrainersService {
  constructor(private readonly prisma: PrismaService) {}

  // Professores (ativos e encerrados) e convites de professor ainda pendentes.
  async list(tenantId: string) {
    const db = scopeToTenant(this.prisma, tenantId);

    const [trainers, pendingInvitations] = await Promise.all([
      db.membership.findMany({
        where: { role: 'TRAINER', deletedAt: null },
        orderBy: { startedAt: 'asc' },
        select: trainerSelect,
      }),
      db.invitation.findMany({
        where: { role: 'TRAINER', acceptedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { expiresAt: 'asc' },
        select: { id: true, email: true, expiresAt: true },
      }),
    ]);

    return { trainers: trainers.map(toTrainerView), pendingInvitations };
  }

  async update(tenantId: string, actorId: string, membershipId: string, changes: UpdateTrainerInput) {
    const db = scopeToTenant(this.prisma, tenantId);

    const current = await db.membership.findFirst({
      where: { id: membershipId, role: 'TRAINER', deletedAt: null },
      select: { id: true, modalities: { select: { modalityId: true } } },
    });

    if (!current) {
      throw new NotFoundException('Professor não encontrado');
    }

    const { modalityIds, ...fields } = changes;

    if (modalityIds !== undefined) {
      await this.ensureModalitiesAllowed(tenantId, modalityIds, current.modalities.map((m) => m.modalityId));
    }

    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(fields).length > 0) {
        await tx.membership.update({ where: { id: membershipId }, data: fields });
      }

      if (modalityIds !== undefined) {
        await tx.membershipModality.deleteMany({ where: { membershipId } });
        await tx.membershipModality.createMany({
          data: modalityIds.map((modalityId) => ({ membershipId, modalityId })),
        });
      }
    });

    // Registra só os nomes dos campos alterados, sem os valores.
    await this.prisma.auditLog.create({
      data: {
        actorId,
        tenantId,
        action: 'TRAINER_PROFILE_UPDATED',
        payload: { membershipId, fields: Object.keys(changes) },
      },
    });

    const updated = await db.membership.findFirstOrThrow({
      where: { id: membershipId },
      select: trainerSelect,
    });

    return toTrainerView(updated);
  }

  // Só aceita modalidades da própria academia. Modalidades desativadas podem
  // continuar marcadas nos professores que já as tinham, mas não podem ser
  // adicionadas a novos professores.
  private async ensureModalitiesAllowed(tenantId: string, requested: string[], alreadyLinked: string[]) {
    const unique = [...new Set(requested)];
    const found = await this.prisma.modality.findMany({
      where: { tenantId, id: { in: unique } },
      select: { id: true, active: true },
    });

    if (found.length !== unique.length) {
      throw new BadRequestException('Alguma modalidade não pertence a esta academia');
    }

    const inactiveNew = found.filter((m) => !m.active && !alreadyLinked.includes(m.id));
    if (inactiveNew.length > 0) {
      throw new BadRequestException('Modalidade desativada não pode ser adicionada');
    }
  }
}
