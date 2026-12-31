import type { RelationItem } from './issues-workspace.dtos'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { IssueActivityEvent } from '../domain/issues-issue-activity.events'
import { issueNumber } from '../domain/issues-issue.aggregates'
import { createDependency, createSublink } from '../domain/issues-issue-relation.entities'
import type { IssueEndpointRef } from '../domain/issues-issue-relation.entities'
import {
  assertDependencyValid,
  assertSubissueValid,
  canIssueRelation,
  maxDependencyTraversalDepth,
  maxSubissueDepth,
} from '../domain/issues-issue-relation.policies'
import type { IssueStore } from '../domain/issues-issue.repositories'

export type IssueRelationInput = {
  action?: string
  kind?: string
  ownerId?: string
  ownerHandle?: string
  name?: string
  number?: number | string
  targetKind?: string
  targetOwnerId?: string
  targetOwnerHandle?: string
  targetRepo?: string
  targetNumber?: number | string
}

async function resolveVisibleEndpoint(
  store: IssueStore,
  repoAccess: AnyRepositoryAccess,
  ref: IssueEndpointRef,
  remove: 'removeSubIssue' | 'removeBlockedBy' | null = null,
): Promise<RelationItem> {
  try {
    const access = await repoAccess(ref.ownerKind, ref.ownerId, ref.repo)
    if (access.repositoryId !== ref.repositoryId) throw Error('Mismatch')
    const found = await store.byNumber(ref.repositoryId, ref.number)
    if (!found) throw Error('Missing')
    return {
      issueId: ref.issueId,
      redacted: false,
      removeAction: access.archived ? null : remove,
      title: found.title,
      state: found.state,
      ref: { ownerHandle: ref.ownerHandle, repo: ref.repo, number: ref.number },
    }
  } catch {
    return {
      issueId: ref.issueId,
      redacted: true,
      removeAction: null,
      title: '無權限檢視此儲存庫議題',
      state: null,
      ref: null,
    }
  }
}

async function collectAncestors(store: IssueStore, startIssueId: string): Promise<Array<string>> {
  const ancestors: Array<string> = []
  let current = startIssueId
  for (let i = 0; i < maxSubissueDepth + 1; i++) {
    const link = await store.sublinkByChild(current)
    if (!link) break
    ancestors.push(link.parentIssueId)
    current = link.parentIssueId
  }
  return ancestors
}

async function collectReachableBlocking(
  store: IssueStore,
  startIssueId: string,
): Promise<Set<string>> {
  const visited = new Set<string>()
  let frontier = [startIssueId]
  for (let depth = 0; depth < maxDependencyTraversalDepth && frontier.length > 0; depth++) {
    const next: Array<string> = []
    for (const id of frontier) {
      const deps = await store.dependenciesOfBlocked(id)
      for (const dep of deps) {
        if (!visited.has(dep.blockingIssueId)) {
          visited.add(dep.blockingIssueId)
          next.push(dep.blockingIssueId)
        }
      }
    }
    frontier = next
  }
  return visited
}

export async function issueRelation(
  store: IssueStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
  input: IssueRelationInput,
  now: number,
  emitActivity?: (event: IssueActivityEvent) => void,
) {
  const kind = input.kind === 'organization' ? 'organization' : 'personal'
  const ownerId = input.ownerId ?? ''
  const ownerHandle = input.ownerHandle ?? ownerId
  const repoName = input.name ?? ''
  const repo = await repoAccess(kind, ownerId, repoName)
  const archived = Boolean(repo.archived)
  const canWrite = !archived && canIssueRelation(repo.abilities.write)
  const num = issueNumber(input.number)
  const current = await store.byNumber(repo.repositoryId, num)
  if (!current) throw Error('Not found')

  const currentRef: IssueEndpointRef = {
    issueId: current.id,
    repositoryId: repo.repositoryId,
    ownerKind: kind,
    ownerId,
    ownerHandle,
    repo: repo.name,
    number: current.number,
  }

  const { action } = input
  if (action === 'view') {
    const [parentLink, childLinks, blockedByLinks, blockingLinks] = await Promise.all([
      store.sublinkByChild(current.id),
      store.sublinksByParent(current.id),
      store.dependenciesOfBlocked(current.id),
      store.dependenciesOfBlocking(current.id),
    ])
    const [parent, subIssues, blockedBy, blocking] = await Promise.all([
      parentLink ? resolveVisibleEndpoint(store, repoAccess, parentLink.parentRef) : null,
      Promise.all(
        childLinks.map((l) =>
          resolveVisibleEndpoint(store, repoAccess, l.childRef, canWrite ? 'removeSubIssue' : null),
        ),
      ),
      Promise.all(
        blockedByLinks.map((d) =>
          resolveVisibleEndpoint(
            store,
            repoAccess,
            d.blockingRef,
            canWrite ? 'removeBlockedBy' : null,
          ),
        ),
      ),
      Promise.all(
        blockingLinks.map((d) => resolveVisibleEndpoint(store, repoAccess, d.blockedRef)),
      ),
    ])
    return {
      canWrite,
      parent,
      subIssues,
      blockedBy,
      blocking,
    }
  }

  if (archived) throw Error('Repository archived')
  if (!canWrite) throw Error('Denied')

  const targetKind = input.targetKind === 'organization' ? 'organization' : 'personal'
  const targetOwnerId = input.targetOwnerId ?? ownerId
  const targetOwnerHandle = input.targetOwnerHandle ?? ownerHandle
  const targetRepoName = input.targetRepo ?? repoName
  const targetNum = issueNumber(input.targetNumber)
  const targetRepo = await repoAccess(targetKind, targetOwnerId, targetRepoName)
  if (targetRepo.archived) throw Error('Repository archived')
  const targetIssue = await store.byNumber(targetRepo.repositoryId, targetNum)
  if (!targetIssue) throw Error('Target issue not found')

  const targetRef: IssueEndpointRef = {
    issueId: targetIssue.id,
    repositoryId: targetRepo.repositoryId,
    ownerKind: targetKind,
    ownerId: targetOwnerId,
    ownerHandle: targetOwnerHandle,
    repo: targetRepo.name,
    number: targetIssue.number,
  }

  if (action === 'addSubIssue') {
    if (!canIssueRelation(targetRepo.abilities.write)) throw Error('Denied')
    const existingParent = await store.sublinkByChild(targetIssue.id)
    if (existingParent) throw Error('Issue already has a parent')
    const [ancestors, existingChildren] = await Promise.all([
      collectAncestors(store, current.id),
      store.sublinksByParent(current.id),
    ])
    assertSubissueValid(current.id, targetIssue.id, ancestors, existingChildren.length)
    const link = createSublink(currentRef, targetRef, actor, now)
    store.saveSublink(link)
    emitActivity?.({
      eventId: crypto.randomUUID(),
      type: 'issues.relation-changed',
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      issueNumber: current.number,
      title: current.title,
      actor,
      assignees: current.assignees,
      mentionedAccountIds: [],
      threadAuthor: current.author,
      participantIds: [current.author],
      summary: '新增子議題 ' + targetOwnerHandle + '/' + targetRepo.name + '#' + targetIssue.number,
      occurredAt: now,
    })
    return { parentIssueId: current.id, childIssueId: targetIssue.id }
  }

  if (action === 'removeSubIssue') {
    const existingParent = await store.sublinkByChild(targetIssue.id)
    if (!existingParent || existingParent.parentIssueId !== current.id) throw Error('Not found')
    store.deleteSublink(targetIssue.id)
    return { removed: true, childIssueId: targetIssue.id }
  }

  if (action === 'addBlockedBy') {
    const existing = await store.dependencyByPair(current.id, targetIssue.id)
    if (existing) throw Error('Dependency already exists')
    const [existingBlockedBy, reachable] = await Promise.all([
      store.dependenciesOfBlocked(current.id),
      collectReachableBlocking(store, targetIssue.id),
    ])
    assertDependencyValid(current.id, targetIssue.id, existingBlockedBy.length, reachable)
    const dep = createDependency(currentRef, targetRef, actor, now)
    store.saveDependency(dep)
    emitActivity?.({
      eventId: crypto.randomUUID(),
      type: 'issues.relation-changed',
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      issueNumber: current.number,
      title: current.title,
      actor,
      assignees: current.assignees,
      mentionedAccountIds: [],
      threadAuthor: current.author,
      participantIds: [current.author],
      summary:
        '新增依賴：受阻於 ' + targetOwnerHandle + '/' + targetRepo.name + '#' + targetIssue.number,
      occurredAt: now,
    })
    return { id: dep.id }
  }

  if (action === 'removeBlockedBy') {
    const existing = await store.dependencyByPair(current.id, targetIssue.id)
    if (!existing) throw Error('Not found')
    store.deleteDependency(current.id, targetIssue.id)
    return { removed: true }
  }

  throw Error('Unknown operation')
}
