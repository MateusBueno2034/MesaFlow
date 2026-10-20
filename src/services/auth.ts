import type { AppData, Company, Membership, Permission, Role, Session, Unit, UserProfile } from '@/types'

// These helpers remain the local/demo authorization model. Authenticated
// workspaces use Supabase Auth and PostgreSQL RLS through supabaseAuth.ts and
// remoteWorkspace.ts; the local model is never used as a security boundary.

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  proprietario: ['orders:view', 'orders:create', 'orders:update', 'orders:cancel', 'products:view', 'products:edit', 'settings:manage', 'inventory:manage', 'cash:manage', 'payments:record', 'team:manage'],
  gerente: ['orders:view', 'orders:create', 'orders:update', 'orders:cancel', 'products:view', 'products:edit', 'inventory:manage', 'cash:manage', 'payments:record'],
  atendente: ['orders:view', 'orders:create', 'orders:update', 'products:view', 'payments:record'],
}

export function hasPermission(membership: Membership | null, permission: Permission): boolean {
  return membership !== null && ROLE_PERMISSIONS[membership.role].includes(permission)
}

/**
 * Returns the current local/demo profile. Remote identity is supplied by Supabase Auth.
 */
export function getCurrentUser(data: AppData): UserProfile | null {
  return data.users.find((user) => user.id === data.currentUserId) ?? null
}

export interface CompanyAccess {
  company: Company
  membership: Membership
}

/** Empresas visíveis = somente as que têm vínculo com a pessoa atual. */
export function getAccessibleCompanies(data: AppData, userId: string): CompanyAccess[] {
  return data.memberships
    .filter((membership) => membership.userId === userId)
    .flatMap((membership) => {
      const company = data.companies.find((item) => item.id === membership.companyId)
      return company ? [{ company, membership }] : []
    })
}

export function getAccessibleUnits(data: AppData, membership: Membership): Unit[] {
  return data.units.filter((unit) => unit.companyId === membership.companyId && membership.unitIds.includes(unit.id))
}

export function findMembership(data: AppData, userId: string, companyId: string): Membership | null {
  return data.memberships.find((item) => item.userId === userId && item.companyId === companyId) ?? null
}

/** Abre uma sessão local somente se houver vínculo com a empresa e acesso à unidade. */
export function createSession(data: AppData, userId: string, companyId: string, unitId: string | null, now: number): Session | null {
  const membership = findMembership(data, userId, companyId)
  if (!membership) return null
  const units = getAccessibleUnits(data, membership)
  const unit = units.find((item) => item.id === unitId) ?? units[0]
  if (!unit) return null
  return { kind: data.kind, userId, companyId, unitId: unit.id, startedAt: now }
}

export function validateSession(data: AppData | null, session: Session | null): Session | null {
  if (!data || !session || session.kind !== data.kind || session.userId !== data.currentUserId) return null
  const membership = findMembership(data, session.userId, session.companyId)
  if (!membership || !membership.unitIds.includes(session.unitId)) return null
  return session
}
