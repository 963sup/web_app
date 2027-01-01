import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import { repositoryId } from '../../../shared/kernel/repository-id'
import type { FieldValue } from './project-project-field.aggregates'

export type ProjectOwnerKind = 'personal' | 'organization'
export type ItemStatus = 'todo' | 'in_progress' | 'done'

export type IssueRef = Readonly<{
  repositoryId: string
  ownerKind: ProjectOwnerKind
  ownerId: string
  ownerHandle: string
  repo: string
  number: number
}>

export type Project = Readonly<{
  id: string
  ownerKind: ProjectOwnerKind
  ownerId: string
  number: number
  title: string
  description: string
  closed: boolean
  createdAt: number
}>

export type ProjectItem = Readonly<{
  id: string
  projectId: string
  kind: 'draft' | 'issue'
  title: string
  status: ItemStatus
  issueRef: IssueRef | null
  fieldValues: Readonly<Record<string, string | number>>
  createdAt: number
  updatedAt: number
}>

function cleanTitle(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > 120) throw Error('Invalid project title')
  return value
}

function cleanDescription(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value.length > 500) throw Error('Invalid description')
  return value
}

export function projectNumber(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw Error('Invalid project number')
  return parsed
}

function itemStatus(value?: string): ItemStatus {
  if (value === 'todo' || value === 'in_progress' || value === 'done') return value
  throw Error('Invalid item status')
}

export function createProject(
  id: string,
  ownerKind: ProjectOwnerKind,
  ownerId: string,
  number: number,
  title: string | undefined,
  description: string | undefined,
  now: number,
): Project {
  if (!ownerId) throw Error('Invalid owner')
  return {
    id: uuidV4(id),
    ownerKind,
    ownerId,
    number: projectNumber(number),
    title: cleanTitle(title),
    description: cleanDescription(description),
    closed: false,
    createdAt: timestamp(now),
  }
}

export function createDraftItem(
  id: string,
  projectId: string,
  title: string | undefined,
  now: number,
): ProjectItem {
  return {
    id: uuidV4(id),
    projectId: uuidV4(projectId),
    kind: 'draft',
    title: cleanTitle(title),
    status: 'todo',
    issueRef: null,
    fieldValues: {},
    createdAt: timestamp(now),
    updatedAt: timestamp(now),
  }
}

export function createIssueItem(
  id: string,
  projectId: string,
  title: string,
  ref: IssueRef,
  now: number,
): ProjectItem {
  return {
    id: uuidV4(id),
    projectId: uuidV4(projectId),
    kind: 'issue',
    title: cleanTitle(title),
    status: 'todo',
    issueRef: {
      repositoryId: repositoryId(ref.repositoryId),
      ownerKind: ref.ownerKind,
      ownerId: ref.ownerId,
      ownerHandle: ref.ownerHandle,
      repo: ref.repo,
      number: projectNumber(ref.number),
    },
    fieldValues: {},
    createdAt: timestamp(now),
    updatedAt: timestamp(now),
  }
}

export function setProjectClosed(project: Project, closed: boolean): Project {
  return { ...project, closed }
}

export function moveProjectItem(item: ProjectItem, status: string | undefined, now: number) {
  return { ...item, status: itemStatus(status), updatedAt: timestamp(now) }
}

export function setProjectItemField(
  item: ProjectItem,
  fieldId: string,
  value: FieldValue,
  now: number,
): ProjectItem {
  const key = uuidV4(fieldId)
  const next: Record<string, string | number> = { ...item.fieldValues }
  if (value === null) {
    delete next[key]
  } else {
    next[key] = value
  }
  return { ...item, fieldValues: next, updatedAt: timestamp(now) }
}

export function restoreProject(key: string, row: Record<string, unknown>): Project {
  const { id, ownerKind, ownerId, number, title, description, closed, createdAt } = row
  invariant(
    typeof id === 'string' &&
      (ownerKind === 'personal' || ownerKind === 'organization') &&
      typeof ownerId === 'string' &&
      ownerId.length > 0 &&
      typeof number === 'number' &&
      typeof title === 'string' &&
      typeof description === 'string' &&
      typeof closed === 'boolean' &&
      typeof createdAt === 'number',
  )
  const num = projectNumber(number)
  invariant(key === ownerKind + ':' + ownerId + ':' + num)
  return {
    id: uuidV4(id),
    ownerKind,
    ownerId,
    number: num,
    title: cleanTitle(title),
    description: cleanDescription(description),
    closed,
    createdAt: timestamp(createdAt),
  }
}

function restoreFieldValues(raw: unknown): Record<string, string | number> {
  if (raw === undefined || raw === null) return {}
  invariant(typeof raw === 'object' && !Array.isArray(raw))
  const result: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const fieldId = uuidV4(k)
    invariant(typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))
    result[fieldId] = v
  }
  return result
}

export function restoreProjectItem(id: string, row: Record<string, unknown>): ProjectItem {
  const { projectId, kind, title, status, issueRef, fieldValues, createdAt, updatedAt } = row
  invariant(
    row.id === id &&
      typeof projectId === 'string' &&
      (kind === 'draft' || kind === 'issue') &&
      typeof title === 'string' &&
      typeof status === 'string' &&
      typeof createdAt === 'number' &&
      typeof updatedAt === 'number',
  )
  let restoredRef: IssueRef | null = null
  if (kind === 'issue') {
    invariant(issueRef && typeof issueRef === 'object')
    const r = issueRef as Record<string, unknown>
    invariant(
      (r.ownerKind === 'personal' || r.ownerKind === 'organization') &&
        typeof r.ownerId === 'string' &&
        typeof r.ownerHandle === 'string' &&
        typeof r.repo === 'string' &&
        typeof r.number === 'number',
    )
    restoredRef = {
      repositoryId: repositoryId(r.repositoryId),
      ownerKind: r.ownerKind,
      ownerId: r.ownerId,
      ownerHandle: r.ownerHandle,
      repo: r.repo,
      number: projectNumber(r.number),
    }
  }
  return {
    id: uuidV4(id),
    projectId: uuidV4(projectId),
    kind,
    title: cleanTitle(title),
    status: itemStatus(status),
    issueRef: restoredRef,
    fieldValues: restoreFieldValues(fieldValues),
    createdAt: timestamp(createdAt),
    updatedAt: timestamp(updatedAt),
  }
}
