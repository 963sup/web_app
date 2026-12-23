import type { repositoryOwner } from '../domain/owner.vo'
import { permission } from '../domain/repository.aggregate'
import type { Catalog } from '../domain/repository.repository'
import type { OrganizationAccess } from '../../organization/contracts/access.query.contract'

export async function authority(
  access: OrganizationAccess,
  actor: string,
  owner: ReturnType<typeof repositoryOwner>,
) {
  const { kind, scope } = owner
  const organization = kind === 'organization'
  const role = organization ? await access.role(scope, actor) : null
  const admin = organization ? role === 'owner' : scope === actor
  const subjects = new Set(['user:' + actor])
  if (role === 'member')
    for (const team of await access.teams(scope, actor)) subjects.add('team:' + scope + ':' + team)
  return { admin, subjects, member: Boolean(role), organization }
}
export async function view(
  repo: Catalog,
  owner: string,
  name: string,
  rights: Awaited<ReturnType<typeof authority>>,
) {
  const record = await repo.load(owner, name)
  if (!record) throw Error('Denied')
  const paths = rights.admin ? [] : await repo.matching(owner, name, [...rights.subjects])
  const level = permission(
    rights.admin,
    paths.map((g) => g.level),
  )
  if (!level) throw Error('Denied')
  const direct = paths.some((g) => g.subject.startsWith('user:'))
  const relationship = rights.admin
    ? 'owner'
    : !direct
      ? 'team'
      : rights.organization && !rights.member
        ? 'outside'
        : 'collaborator'
  return { ...record, permission: level, relationship } as const
}
export async function directory(
  repo: Catalog,
  owner: string,
  rights: Awaited<ReturnType<typeof authority>>,
) {
  if (rights.admin) return (await repo.owned(owner)).map((r) => ({ ...r, permission: 'admin' }))
  const levels = new Map<string, Array<'read' | 'write'>>()
  for (const subject of rights.subjects) {
    for (const g of await repo.assigned(subject, owner)) {
      levels.set(g.name, [...(levels.get(g.name) ?? []), g.level])
    }
  }
  return [...levels].map(([name, paths]) => ({ owner, name, permission: permission(false, paths) }))
}
