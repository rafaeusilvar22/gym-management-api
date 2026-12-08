import type { PrismaService } from '../prisma/prisma.service.js';

// Modelos que possuem tenantId e precisam ser isolados por academia.
// Ao incluir novos modelos de negócio (fichas, sessões...), adicione aqui.
const SCOPED_MODELS = new Set(['Membership', 'Invitation', 'Modality', 'Plan', 'Student', 'Contract', 'Payment']);

const WHERE_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'update',
  'updateMany',
  'delete',
  'deleteMany',
  'count',
  'aggregate',
  'groupBy',
]);

type Args = Record<string, any>;

// Mescla o escopo no where em vez de usar AND: findUnique e update aceitam
// filtros extras junto do id único apenas no nível superior do where.
function andWhere(where: Args | undefined, scope: Args): Args {
  return { ...(where ?? {}), ...scope };
}

// Ajusta os argumentos de uma operação para que só enxergue e grave dados
// do tenant. O tenantId passado pelo cliente é sempre sobrescrito.
export function scopeOperationArgs(model: string, operation: string, args: Args | undefined, tenantId: string): Args | undefined {
  if (!SCOPED_MODELS.has(model)) {
    return args;
  }

  const scope = { tenantId };
  const safeArgs: Args = args ?? {};

  if (operation === 'create') {
    return { ...safeArgs, data: { ...safeArgs.data, ...scope } };
  }

  if (operation === 'createMany' || operation === 'createManyAndReturn') {
    const rows = Array.isArray(safeArgs.data) ? safeArgs.data : [safeArgs.data];
    return { ...safeArgs, data: rows.map((row: Args) => ({ ...row, ...scope })) };
  }

  if (operation === 'upsert') {
    return {
      ...safeArgs,
      where: andWhere(safeArgs.where, scope),
      create: { ...safeArgs.create, ...scope },
    };
  }

  if (WHERE_OPERATIONS.has(operation)) {
    return { ...safeArgs, where: andWhere(safeArgs.where, scope) };
  }

  return args;
}

// Retorna um cliente Prisma limitado a um tenant. Use sempre que o código
// atuar dentro de uma academia, passando o tenant da requisição.
export function scopeToTenant(prisma: PrismaService, tenantId: string) {
  return prisma.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const scoped = scopeOperationArgs(model, operation, args as Args | undefined, tenantId);
          return query(scoped as never);
        },
      },
    },
  });
}
