import type { IssueLookup } from '../../issues/contracts/issue-access.query.contract'
import type { OrganizationAccess } from '../../organization/contracts/access.query.contract'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import {
  createDraftItem,
  createIssueItem,
  createProject,
  moveProjectItem,
  projectNumber,
  setProjectClosed,
} from '../domain/project.aggregate'
import type { ProjectOwnerKind } from '../domain/project.aggregate'
import type { ProjectStore } from '../domain/project.repository'

export type ProjectInput = {
  action?: string
  ownerKind?: string
  ownerId?: string
  number?: number | string
  title?: string
  description?: string
  state?: string
  itemId?: string
  status?: string
  issueOwnerKind?: string
  issueOwnerId?: string
  issueOwnerHandle?: string
  issueRepo?: string
  issueNumber?: number | string
}

async function authorizeOwner(
  access: OrganizationAccess,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
) {
  if (kind === 'personal') {
    if (ownerId !== actor) throw Error('Denied')
    return { canRead: true, canWrite: true, ownerScope: actor }
  }
  const org = access.scope(ownerId)
  const role = await access.role(org, actor)
  if (!role) throw Error('Denied')
  return { canRead: true, canWrite: true, canAdmin: role === 'owner', ownerScope: org }
}

export async function project(
  store: ProjectStore,
  sequence: SequenceStore,
  access: OrganizationAccess,
  issues: IssueLookup,
  actor: string,
  input: ProjectInput,
  now: number,
) {
  const kind: ProjectOwnerKind = input.ownerKind === 'organization' ? 'organization' : 'personal'
  const rights = await authorizeOwner(access, kind, input.ownerId ?? '', actor)
  const ownerId = rights.ownerScope
  const { action } = input
  if (action === 'list') {
    const rows = await store.list(kind, ownerId)
    rows.sort((a, b) => b.number - a.number)
    return {
      canCreate: rights.canWrite,
      projects: rows.map((p) => ({
        id: p.id,
        number: p.number,
        title: p.title,
        description: p.description,
        closed: p.closed,
      })),
    }
  }
  if (action === 'create') {
    const num = await sequence.next('owner:' + kind + ':' + ownerId + ':project')
    const created = createProject(
      crypto.randomUUID(),
      kind,
      ownerId,
      num,
      input.title,
      input.description,
      now,
    )
    store.save(created)
    return { number: created.number, id: created.id }
  }
  const num = projectNumber(input.number)
  const current = await store.byNumber(kind, ownerId, num)
  if (!current) throw Error('Not found')
  if (action === 'view') {
    const rawItems = await store.items(current.id)
    rawItems.sort((a, b) => a.createdAt - b.createdAt)
    const items = await Promise.all(
      rawItems.map(async (item) => {
        if (item.kind !== 'issue' || !item.issueRef)
          return {
            id: item.id,
            kind: item.kind,
            title: item.title,
            status: item.status,
            redacted: false,
            issueRef: null,
            issueState: null,
          }
        const live = await issues(
          item.issueRef.ownerKind,
          item.issueRef.ownerId,
          item.issueRef.repo,
          item.issueRef.number,
        )
        if (!live)
          return {
            id: item.id,
            kind: 'issue' as const,
            title: '無權限檢視此儲存庫議題',
            status: item.status,
            redacted: true,
            issueRef: null,
            issueState: null,
          }
        return {
          id: item.id,
          kind: 'issue' as const,
          title: live.title,
          status: item.status,
          redacted: false,
          issueRef: item.issueRef,
          issueState: live.state,
        }
      }),
    )
    return { project: current, items, canWrite: rights.canWrite }
  }
  if (action === 'state') {
    if (input.state !== 'open' && input.state !== 'closed') throw Error('Invalid state')
    const updated = setProjectClosed(current, input.state === 'closed')
    store.save(updated)
    return { number: updated.number, closed: updated.closed }
  }
  if (action === 'addDraft') {
    const created = createDraftItem(crypto.randomUUID(), current.id, input.title, now)
    store.saveItem(created)
    return { id: created.id }
  }
  if (action === 'addIssue') {
    const issueOwnerKind: ProjectOwnerKind =
      input.issueOwnerKind === 'organization' ? 'organization' : 'personal'
    const issueOwnerId = input.issueOwnerId ?? ''
    const issueOwnerHandle = input.issueOwnerHandle ?? issueOwnerId
    const issueRepo = input.issueRepo ?? ''
    const issueNum = projectNumber(input.issueNumber)
    const live = await issues(issueOwnerKind, issueOwnerId, issueRepo, issueNum)
    if (!live) throw Error('Denied')
    const existing = await store.items(current.id)
    if (
      existing.some(
        (item) =>
          item.kind === 'issue' &&
          item.issueRef &&
          item.issueRef.ownerKind === issueOwnerKind &&
          item.issueRef.ownerId === issueOwnerId &&
          item.issueRef.repo === issueRepo &&
          item.issueRef.number === live.number,
      )
    )
      throw Error('Already linked')
    const created = createIssueItem(
      crypto.randomUUID(),
      current.id,
      live.title,
      {
        ownerKind: issueOwnerKind,
        ownerId: issueOwnerId,
        ownerHandle: issueOwnerHandle,
        repo: issueRepo,
        number: live.number,
      },
      now,
    )
    store.saveItem(created)
    return { id: created.id }
  }
  if (action === 'moveItem') {
    const item = input.itemId ? await store.item(input.itemId) : undefined
    if (!item || item.projectId !== current.id) throw Error('Not found')
    store.saveItem(moveProjectItem(item, input.status, now))
    return { id: item.id }
  }
  if (action === 'removeItem') {
    const item = input.itemId ? await store.item(input.itemId) : undefined
    if (!item || item.projectId !== current.id) throw Error('Not found')
    store.deleteItem(item.id)
    return { id: item.id }
  }
  throw Error('Unknown operation')
}
