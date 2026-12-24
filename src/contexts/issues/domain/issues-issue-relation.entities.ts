import { repositoryId } from '../../../shared/kernel/repository-id'
import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import type { RepositoryId } from '../../../shared/kernel/repository-id'
import { issueNumber } from './issues-issue.aggregates'

export type RelationOwnerKind = 'personal' | 'organization'

export type IssueEndpointRef = Readonly<{
  issueId: string
  repositoryId: RepositoryId
  ownerKind: RelationOwnerKind
  ownerId: string
  ownerHandle: string
  repo: string
  number: number
}>

export type IssueSublink = Readonly<{
  childIssueId: string
  parentIssueId: string
  parentRef: IssueEndpointRef
  childRef: IssueEndpointRef
  createdBy: string
  createdAt: number
}>

export type IssueDependency = Readonly<{
  id: string
  blockedIssueId: string
  blockingIssueId: string
  blockedRef: IssueEndpointRef
  blockingRef: IssueEndpointRef
  createdBy: string
  createdAt: number
}>

function cleanRef(raw: IssueEndpointRef): IssueEndpointRef {
  const ownerId = raw.ownerId.trim()
  const ownerHandle = raw.ownerHandle.trim()
  const repo = raw.repo.trim()
  if (!ownerId || !ownerHandle || !repo) throw Error('Invalid issue reference')
  return {
    issueId: uuidV4(raw.issueId),
    repositoryId: repositoryId(raw.repositoryId),
    ownerKind: raw.ownerKind === 'organization' ? 'organization' : 'personal',
    ownerId,
    ownerHandle,
    repo,
    number: issueNumber(raw.number),
  }
}

function restoreRef(raw: unknown): IssueEndpointRef {
  invariant(Boolean(raw && typeof raw === 'object'))
  const row = raw as Record<string, unknown>
  invariant(
    typeof row.issueId === 'string' &&
      typeof row.repositoryId === 'string' &&
      (row.ownerKind === 'personal' || row.ownerKind === 'organization') &&
      typeof row.ownerId === 'string' &&
      typeof row.ownerHandle === 'string' &&
      typeof row.repo === 'string' &&
      typeof row.number === 'number',
  )
  return cleanRef({
    issueId: row.issueId,
    repositoryId: repositoryId(row.repositoryId),
    ownerKind: row.ownerKind,
    ownerId: row.ownerId,
    ownerHandle: row.ownerHandle,
    repo: row.repo,
    number: row.number,
  })
}

export function dependencyKey(blockedIssueId: string, blockingIssueId: string) {
  return uuidV4(blockedIssueId) + '_' + uuidV4(blockingIssueId)
}

export function createSublink(
  parentRef: IssueEndpointRef,
  childRef: IssueEndpointRef,
  createdBy: string,
  now: number,
): IssueSublink {
  const parent = cleanRef(parentRef)
  const child = cleanRef(childRef)
  if (parent.issueId === child.issueId) throw Error('Cannot link issue to itself')
  return {
    childIssueId: child.issueId,
    parentIssueId: parent.issueId,
    parentRef: parent,
    childRef: child,
    createdBy: uuidV4(createdBy),
    createdAt: timestamp(now),
  }
}

export function restoreSublink(key: string, row: Record<string, unknown>): IssueSublink {
  const { childIssueId, parentIssueId, parentRef, childRef, createdBy, createdAt } = row
  invariant(
    typeof childIssueId === 'string' &&
      childIssueId === key &&
      typeof parentIssueId === 'string' &&
      typeof createdBy === 'string' &&
      typeof createdAt === 'number',
  )
  const parent = restoreRef(parentRef)
  const child = restoreRef(childRef)
  invariant(parent.issueId === parentIssueId && child.issueId === childIssueId)
  return createSublink(parent, child, createdBy, createdAt)
}

export function createDependency(
  blockedRef: IssueEndpointRef,
  blockingRef: IssueEndpointRef,
  createdBy: string,
  now: number,
): IssueDependency {
  const blocked = cleanRef(blockedRef)
  const blocking = cleanRef(blockingRef)
  if (blocked.issueId === blocking.issueId) throw Error('Issue cannot depend on itself')
  return {
    id: dependencyKey(blocked.issueId, blocking.issueId),
    blockedIssueId: blocked.issueId,
    blockingIssueId: blocking.issueId,
    blockedRef: blocked,
    blockingRef: blocking,
    createdBy: uuidV4(createdBy),
    createdAt: timestamp(now),
  }
}

export function restoreDependency(key: string, row: Record<string, unknown>): IssueDependency {
  const { id, blockedIssueId, blockingIssueId, blockedRef, blockingRef, createdBy, createdAt } = row
  invariant(
    typeof id === 'string' &&
      id === key &&
      typeof blockedIssueId === 'string' &&
      typeof blockingIssueId === 'string' &&
      typeof createdBy === 'string' &&
      typeof createdAt === 'number',
  )
  const blocked = restoreRef(blockedRef)
  const blocking = restoreRef(blockingRef)
  invariant(
    blocked.issueId === blockedIssueId &&
      blocking.issueId === blockingIssueId &&
      key === dependencyKey(blockedIssueId, blockingIssueId),
  )
  return createDependency(blocked, blocking, createdBy, createdAt)
}
