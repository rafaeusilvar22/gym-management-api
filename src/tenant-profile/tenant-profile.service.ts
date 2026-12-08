import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateTenantProfileInput } from './tenant-profile.schemas.js';

const profileSelect = {
  id: true,
  name: true,
  slug: true,
  type: true,
  status: true,
  cnpj: true,
  phone: true,
  zipCode: true,
  street: true,
  number: true,
  complement: true,
  neighborhood: true,
  state: true,
  city: true,
  branding: true,
} as const;

@Injectable()
export class TenantProfileService {
  constructor(private readonly prisma: PrismaService) {}

  get(tenantId: string) {
    return this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: profileSelect,
    });
  }

  async update(tenantId: string, userId: string, input: UpdateTenantProfileInput) {
    if (input.cnpj) {
      const taken = await this.prisma.tenant.findFirst({
        where: { cnpj: input.cnpj, NOT: { id: tenantId } },
        select: { id: true },
      });

      if (taken) {
        throw new ConflictException('Este CNPJ já está cadastrado');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.tenant.update({
        where: { id: tenantId },
        data: input,
        select: profileSelect,
      });

      // Registra só os campos alterados, sem os valores, para não duplicar dados pessoais no log.
      await tx.auditLog.create({
        data: {
          actorId: userId,
          tenantId,
          action: 'TENANT_PROFILE_UPDATED',
          payload: { fields: Object.keys(input) },
        },
      });

      return updated;
    });
  }
}
