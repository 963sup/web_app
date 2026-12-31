import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import { canonicalSlug, uuidV4 } from '../../../shared/primitives/values'
import type {
  AnyRepositoryAccess,
  RepositoryAssigneeEligibility,
} from '../../collaboration/ports/collaboration-repository-access.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import type { IssueActivityEvent } from '../domain/issues-issue-activity.events'
import {
  changeLabel,
  cleanAssignees,
  createComment,
  editIssue,
  issueNumber,
  issueReaction,
  labelCatalog,
  openIssue,
  setIssueAssignees,
  setIssueMilestone,
  setIssueState,
} from '../domain/issues-issue.aggregates'
import type { IssueStore } from '../domain/issues-issue.repositories'

export type IssueInput = {
  action?: string
  kind?: string
  ownerId?: string
  ownerHandle?: string
  name?: string
  number?: number | string
  title?: string
  body?: string
  labels?: string
  color?: string
  description?: string
  state?: string
  reaction?: string
  active?: boolean
  reason?: string
  assignees?: ReadonlyArray<string>
  assignee?: string
  milestoneNumber?: number | string | null
}

export type IssueCommandHooks = Readonly<{
  assigneeEligible?: RepositoryAssigneeEligibility
  resolveMentions?: UserDirectoryPort['resolveMentions']
  emitActivity?: (event: IssueActivityEvent) => void
}>

function parseLabels(raw?: string) {
  if (raw === undefined) return undefined
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseMilestoneInput(raw?: number | string | null): number | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null || raw === '') return null
  return issueNumber(raw)
}

async function verifyAssignees(
  assigneeEligible: RepositoryAssigneeEligibility | undefined,
  kind: 'personal' | 'organization',
  ownerId: string,
  repoName: string,
  assignees: ReadonlyArray<string>,
) {
  const cleaned = cleanAssignees(assignees)
  if (!cleaned.length) return cleaned
  if (!assigneeEligible) throw Error('Assignee verification unavailable')
  for (const target of cleaned) {
    const allowed = await assigneeEligible(kind, ownerId, repoName, target)
    if (!allowed) throw Error('Ineligible assignee')
  }
  return cleaned
}

export async function issue(
  store: IssueStore,
  sequence: SequenceStore,
  repoAccess: AnyRepositoryAccess,
  actor: string,
  input: IssueInput,
  now: number,
  hooks?: IssueCommandHooks,
) {
  const kind = input.kind === 'organization' ? 'organization' : 'personal'
  const ownerId = input.ownerId ?? ''
  const ownerHandle = input.ownerHandle ?? ownerId
  const repoName = input.name ?? ''
  const repo = await repoAccess(kind, ownerId, repoName)
  const archived = Boolean(repo.archived)
  const canWrite = !archived && repo.abilities.editIssue
  const canTriage = !archived && repo.abilities.triage
  const { action } = input

  async function selectedLabels(previous: ReadonlyArray<string> = []) {
    const selected = parseLabels(input.labels)?.map(canonicalSlug)
    if (!selected || (!selected.length && !previous.length)) return selected
    const names = await store.labels(repo.repositoryId)
    if ([...selected, ...previous].every((name) => names.some((l) => l.name === name)))
      return selected
    const catalog = labelCatalog(names, await store.list(repo.repositoryId))
    if (selected.some((name) => !catalog.has(name))) throw Error('Unknown label')
    if (previous.length) store.saveLabels(repo.repositoryId, [...catalog.values()])
    return selected
  }
  const canManageLabels = !archived && repo.abilities.write
  if (action === 'createLabel' || action === 'editLabel' || action === 'deleteLabel') {
    if (!canManageLabels) throw Error('Denied')
    const [names, items] = await Promise.all([
      store.labels(repo.repositoryId),
      store.list(repo.repositoryId),
    ])
    const catalog = labelCatalog(names, items)
    const previous = action === 'createLabel' ? null : canonicalSlug(input.labels ?? '')
    const next = action === 'deleteLabel' ? null : canonicalSlug(input.title?.trim() ?? '')
    const result = changeLabel(catalog, items, previous, next, now, input.color, input.description)
    for (const item of result.changed) store.save(item)
    store.saveLabels(repo.repositoryId, result.labels)
    return { label: next }
  }
  if (action === 'list') {
    const [items, milestones, names] = await Promise.all([
      store.list(repo.repositoryId),
      store.listMilestones(repo.repositoryId),
      store.labels(repo.repositoryId),
    ])
    const counts = await store.commentCounts(items.map((item) => item.id))
    const milestoneMap = new Map(milestones.map((m) => [m.number, m]))
    items.sort((a, b) => b.number - a.number)
    return {
      repositoryId: repo.repositoryId,
      canWrite: !archived && repo.abilities.createIssue,
      canTriage,
      canManageLabels,
      labelCatalog: Object.fromEntries(
        [...labelCatalog(names, items)].sort(([a], [b]) => a.localeCompare(b)),
      ),
      canEdit: canWrite,
      archived,
      items: items.map((item) => {
        const ms = item.milestoneNumber !== null ? milestoneMap.get(item.milestoneNumber) : null
        return {
          id: item.id,
          commentCount: counts.get(item.id) ?? 0,
          number: item.number,
          title: item.title,
          state: item.state,
          stateReason: item.stateReason,
          author: item.author,
          labels: item.labels,
          assignees: item.assignees,
          milestoneNumber: item.milestoneNumber,
          milestoneTitle: ms?.title ?? null,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        }
      }),
    }
  }

  if (action === 'create') {
    if (archived) throw Error('Repository archived')
    if (
      !repo.abilities.createIssue ||
      (!repo.abilities.triage &&
        (input.assignees?.length || input.milestoneNumber != null || input.labels))
    )
      throw Error('Denied')
    const verifiedAssignees = input.assignees?.length
      ? await verifyAssignees(hooks?.assigneeEligible, kind, ownerId, repoName, input.assignees)
      : []
    const msNum = parseMilestoneInput(input.milestoneNumber) ?? null
    if (msNum !== null) {
      const ms = await store.milestoneByNumber(repo.repositoryId, msNum)
      if (!ms) throw Error('Milestone not found')
    }
    const labels = await selectedLabels()
    const mentionedAccountIds = (await hooks?.resolveMentions?.(input.body)) ?? []
    const num = await sequence.next('repo:' + repo.repositoryId + ':issue')
    const created = openIssue(
      crypto.randomUUID(),
      repo.repositoryId,
      num,
      actor,
      input.title,
      input.body,
      labels,
      now,
      verifiedAssignees,
      msNum,
    )
    store.save(created)
    hooks?.emitActivity?.({
      eventId: crypto.randomUUID(),
      type: 'issues.created',
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      issueNumber: created.number,
      title: created.title,
      actor,
      assignees: created.assignees,
      mentionedAccountIds,
      threadAuthor: actor,
      participantIds: [actor],
      summary: '建立了議題 #' + created.number,
      occurredAt: now,
    })
    return { number: created.number, id: created.id }
  }

  const num = issueNumber(input.number)
  const existing = await store.byNumber(repo.repositoryId, num)
  if (!existing) throw Error('Not found')

  if (action === 'view') {
    const [reactions, comments, milestone] = await Promise.all([
      store.reactions(existing.id),
      store.comments(existing.id),
      existing.milestoneNumber !== null
        ? store.milestoneByNumber(repo.repositoryId, existing.milestoneNumber)
        : Promise.resolve(undefined),
    ])
    comments.sort((a, b) => a.createdAt - b.createdAt)
    return {
      reactions: (['thumbsUp', 'heart'] as const).map((reaction) => ({
        kind: reaction,
        count: reactions.filter((r) => r.kind === reaction).length,
        active: reactions.some((r) => r.kind === reaction && r.actor === actor),
      })),
      issue: existing,
      stateAction: canTriage
        ? existing.state === 'open'
          ? ({ state: 'closed', reason: 'completed' } as const)
          : ({ state: 'open', reason: 'reopened' } as const)
        : null,
      milestone: milestone ?? null,
      comments,
      canWrite,
      canTriage,
      canComment: !archived,
      archived,
    }
  }

  if (archived) throw Error('Repository archived')
  if (action === 'react') {
    const reaction = issueReaction(input.reaction)
    if (typeof input.active !== 'boolean') throw Error('Invalid reaction state')
    store.setReaction(existing.id, uuidV4(actor), reaction, input.active)
    return { kind: reaction, active: input.active }
  }
  if (action === 'comment') {
    const mentionedAccountIds = (await hooks?.resolveMentions?.(input.body)) ?? []
    const existingComments = await store.comments(existing.id)
    const created = createComment(crypto.randomUUID(), existing.id, actor, input.body, now)
    store.addComment(created)
    store.save({ ...existing, updatedAt: Math.max(existing.updatedAt, created.createdAt) })
    const participants = [
      ...new Set([existing.author, ...existingComments.map((c) => c.author), actor]),
    ]
    hooks?.emitActivity?.({
      eventId: crypto.randomUUID(),
      type: 'issues.commented',
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      issueNumber: existing.number,
      title: existing.title,
      actor,
      assignees: existing.assignees,
      mentionedAccountIds,
      threadAuthor: existing.author,
      participantIds: participants,
      summary: '在議題 #' + existing.number + ' 新增了留言',
      occurredAt: now,
    })
    return { id: created.id }
  }

  if (!canTriage || (action === 'edit' && !canWrite)) throw Error('Denied')

  if (action === 'edit') {
    const updated = editIssue(
      existing,
      input.title,
      input.body,
      await selectedLabels(existing.labels),
      now,
    )
    store.save(updated)
    return { number: updated.number }
  }

  if (action === 'state') {
    const updated = setIssueState(existing, input.state, input.reason, now)
    const existingComments = await store.comments(existing.id)
    store.save(updated)
    const participants = [...new Set([existing.author, ...existingComments.map((c) => c.author)])]
    hooks?.emitActivity?.({
      eventId: crypto.randomUUID(),
      type: 'issues.state-changed',
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      issueNumber: updated.number,
      title: updated.title,
      actor,
      assignees: updated.assignees,
      mentionedAccountIds: [],
      threadAuthor: existing.author,
      participantIds: participants,
      summary:
        updated.state === 'closed'
          ? '關閉了議題 #' + updated.number
          : '重新開啟了議題 #' + updated.number,
      occurredAt: now,
      previousState: existing.state,
      issueState: updated.state,
      issueCreatedAt: updated.createdAt,
    })
    return { number: updated.number, state: updated.state }
  }

  if (action === 'assign') {
    const targetList = input.assignees ?? (input.assignee ? [input.assignee] : [])
    const verified = await verifyAssignees(
      hooks?.assigneeEligible,
      kind,
      ownerId,
      repoName,
      targetList,
    )
    const merged = cleanAssignees([...existing.assignees, ...verified])
    const added = merged.filter((id) => !existing.assignees.includes(id))
    const updated = setIssueAssignees(existing, merged, now)
    store.save(updated)
    if (added.length) {
      hooks?.emitActivity?.({
        eventId: crypto.randomUUID(),
        type: 'issues.assigned',
        repositoryId: repo.repositoryId,
        ownerKind: kind,
        ownerId,
        ownerHandle,
        repoName: repo.name,
        issueNumber: updated.number,
        title: updated.title,
        actor,
        assignees: added,
        mentionedAccountIds: [],
        threadAuthor: existing.author,
        participantIds: [existing.author],
        summary: '將議題 #' + updated.number + ' 指派給您',
        occurredAt: now,
      })
    }
    return { number: updated.number, assignees: updated.assignees }
  }

  if (action === 'unassign') {
    if (!input.assignee) throw Error('Invalid assignee')
    const next = existing.assignees.filter((id) => id !== input.assignee)
    const updated = setIssueAssignees(existing, next, now)
    store.save(updated)
    return { number: updated.number, assignees: updated.assignees }
  }

  if (action === 'setAssignees') {
    const verified = await verifyAssignees(
      hooks?.assigneeEligible,
      kind,
      ownerId,
      repoName,
      input.assignees ?? [],
    )
    const added = verified.filter((id) => !existing.assignees.includes(id))
    const updated = setIssueAssignees(existing, verified, now)
    store.save(updated)
    if (added.length) {
      hooks?.emitActivity?.({
        eventId: crypto.randomUUID(),
        type: 'issues.assigned',
        repositoryId: repo.repositoryId,
        ownerKind: kind,
        ownerId,
        ownerHandle,
        repoName: repo.name,
        issueNumber: updated.number,
        title: updated.title,
        actor,
        assignees: added,
        mentionedAccountIds: [],
        threadAuthor: existing.author,
        participantIds: [existing.author],
        summary: '將議題 #' + updated.number + ' 指派給您',
        occurredAt: now,
      })
    }
    return { number: updated.number, assignees: updated.assignees }
  }

  if (action === 'setMilestone') {
    const msNum = parseMilestoneInput(input.milestoneNumber)
    if (msNum === undefined) throw Error('Invalid milestone number')
    if (msNum !== null) {
      const ms = await store.milestoneByNumber(repo.repositoryId, msNum)
      if (!ms) throw Error('Milestone not found')
    }
    const updated = setIssueMilestone(existing, msNum, now)
    store.save(updated)
    return { number: updated.number, milestoneNumber: updated.milestoneNumber }
  }

  throw Error('Unknown operation')
}
