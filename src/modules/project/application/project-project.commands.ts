import type { ProjectView } from './project-workspace.dtos'
import type { IssueLookup } from '../../issues/ports/issues-issue-access.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import {
  createDraftItem,
  createIssueItem,
  createProject,
  moveProjectItem,
  projectNumber,
  setProjectClosed,
  setProjectItemField,
} from '../domain/project-project.aggregates'
import type { ProjectOwnerKind } from '../domain/project-project.aggregates'
import { validateFieldValue } from '../domain/project-project-field.aggregates'
import type { ProjectStore } from '../domain/project-project.repositories'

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
  fieldId?: string
  value?: string | number | null
  issueOwnerKind?: string
  issueOwnerId?: string
  issueOwnerHandle?: string
  issueRepo?: string
  issueNumber?: number | string
}

async function projectOwnerRights(
  access: OrganizationAccess,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
) {
  const ownerScope = kind === 'organization' ? access.scope(ownerId) : ownerId
  const role =
    kind === 'organization'
      ? await access.role(ownerScope, actor)
      : ownerScope === actor
        ? 'owner'
        : null
  return { ownerScope, canWrite: !!role, canAdmin: role === 'owner' }
}

export async function canAccessProjectOwner(
  access: OrganizationAccess,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
  admin = false,
) {
  const rights = await projectOwnerRights(access, kind, ownerId, actor)
  return admin ? rights.canAdmin : rights.canWrite
}

export async function authorizeProjectOwner(
  access: OrganizationAccess,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
) {
  const rights = await projectOwnerRights(access, kind, ownerId, actor)
  if (!rights.canWrite) throw Error('Denied')
  return rights
}

export async function requireManagedProject(
  store: ProjectStore,
  access: OrganizationAccess,
  kind: ProjectOwnerKind,
  ownerId: string,
  actor: string,
  number: number,
) {
  const rights = await projectOwnerRights(access, kind, ownerId, actor)
  if (!rights.canAdmin) throw Error('ADMIN_REQUIRED')
  const existing = await store.byNumber(kind, rights.ownerScope, projectNumber(number))
  if (!existing) throw Error('Not found')
  return existing
}

export async function listProjects(
  store: ProjectStore,
  access: OrganizationAccess,
  actor: string,
  kind: ProjectOwnerKind,
  id: string,
) {
  const rights = await authorizeProjectOwner(access, kind, id, actor)
  const ownerId = rights.ownerScope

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
  if (input.action === 'list') return listProjects(store, access, actor, kind, input.ownerId ?? '')
  const rights = await authorizeProjectOwner(access, kind, input.ownerId ?? '', actor)
  const ownerId = rights.ownerScope
  const { action } = input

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
    const [rawItems, rawFields] = await Promise.all([
      store.items(current.id),
      store.fields(current.id),
    ])
    rawItems.sort((a, b) => a.createdAt - b.createdAt)
    rawFields.sort((a, b) => a.createdAt - b.createdAt)
    const items = await Promise.all(
      rawItems.map(async (item) => {
        if (item.kind !== 'issue' || !item.issueRef)
          return {
            id: item.id,
            kind: item.kind,
            title: item.title,
            status: item.status,
            fieldValues: item.fieldValues,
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
            fieldValues: {},
            redacted: true,
            issueRef: null,
            issueState: null,
          }
        return {
          id: item.id,
          kind: 'issue' as const,
          title: live.title,
          status: item.status,
          fieldValues: item.fieldValues,
          redacted: false,
          issueRef: item.issueRef,
          issueState: live.state,
        }
      }),
    )
    const visible = items.filter((item) => !item.redacted)
    const open = visible.filter((item) => item.status !== 'done')
    return {
      risk: {
        visible: visible.length,
        open: open.length,
        conflicts: visible.filter(
          (item) => item.issueState && (item.issueState === 'closed') !== (item.status === 'done'),
        ).length,
        closedWithOpen: current.closed && open.length > 0,
        samples: open.slice(0, 5).map(({ title, status }) => ({ title, status })),
      },
      project: current,
      nextState: rights.canWrite ? (current.closed ? 'open' : 'closed') : null,
      fields: rawFields,
      items,
      canWrite: rights.canWrite,
    } satisfies ProjectView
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
  if (action === 'setItemField') {
    const [item, targetField] = await Promise.all([
      input.itemId ? store.item(input.itemId) : Promise.resolve(undefined),
      input.fieldId ? store.field(input.fieldId) : Promise.resolve(undefined),
    ])
    if (!item || item.projectId !== current.id) throw Error('Not found')
    if (!targetField || targetField.projectId !== current.id) throw Error('Field not found')
    const validated = validateFieldValue(targetField, input.value)
    store.saveItem(setProjectItemField(item, targetField.id, validated, now))
    return { id: item.id, fieldId: targetField.id, value: validated }
  }
  if (action === 'removeItem') {
    const item = input.itemId ? await store.item(input.itemId) : undefined
    if (!item || item.projectId !== current.id) throw Error('Not found')
    store.deleteItem(item.id)
    return { id: item.id }
  }
  throw Error('Unknown operation')
}
