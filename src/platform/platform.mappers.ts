export interface TenantWithMembers {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: string;
  city: string | null;
  state: string | null;
  createdAt: Date;
  memberships: { role: string; user: { email: string } }[];
  invitations: { email: string; expiresAt: Date }[];
}

export function toTenantListItem(tenant: TenantWithMembers) {
  const owner = tenant.memberships.find((m) => m.role === 'OWNER');
  const pendingOwner = tenant.invitations[0];
  const ownerInviteValid = Boolean(pendingOwner && pendingOwner.expiresAt.getTime() > Date.now());

  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    type: tenant.type,
    status: tenant.status,
    city: tenant.city,
    state: tenant.state,
    ownerEmail: owner?.user.email ?? pendingOwner?.email ?? null,
    ownerPending: !owner && ownerInviteValid,
    ownerInviteExpired: !owner && Boolean(pendingOwner) && !ownerInviteValid,
    activeStudents: tenant.memberships.filter((m) => m.role === 'STUDENT').length,
    trainers: tenant.memberships.filter((m) => m.role === 'TRAINER').length,
    createdAt: tenant.createdAt.toISOString(),
  };
}

export function toTenantDetail(tenant: TenantWithMembers & { cnpj: string | null; branding: unknown }) {
  return {
    ...toTenantListItem(tenant),
    cnpj: tenant.cnpj,
    branding: tenant.branding,
  };
}
