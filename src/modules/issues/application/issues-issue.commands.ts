import type { UserDirectoryPort } from '../../identity/contracts'
import type {
  RepositoryAssigneeEligibility,
  RepositoryAuthorization,
} from '../../authorization/contracts'
import { issueList, issueView } from './issues-issue.queries'
import { canonicalSlug, uuidV4 } from '../../../shared/primitives/values'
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
  repoAccess: RepositoryAuthorization,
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

  function activitySource() {
    return {
      eventId: crypto.randomUUID(),
      repositoryId: repo.repositoryId,
      ownerKind: kind,
      ownerId,
      ownerHandle,
      repoName: repo.name,
      actor,
      occurredAt: now,
    } as const
  }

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
  if (action === 'list')
    return issueList(store, repo, archived, canWrite, canTriage, canManageLabels)

  if (action === 'create') return create()
  async function create() {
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
      ...activitySource(),
      type: 'issues.created',
      issueNumber: created.number,
      title: created.title,
      assignees: created.assignees,
      mentionedAccountIds,
      threadAuthor: actor,
      participantIds: [actor],
      summary: '建立了議題 #' + created.number,
    })
    return { number: created.number, id: created.id }
  }

  const num = issueNumber(input.number)
  const existing = await store.byNumber(repo.repositoryId, num)
  if (!existing) throw Error('Not found')

  if (action === 'view')
    return issueView(store, repo, actor, existing, archived, canWrite, canTriage)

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
      ...activitySource(),
      type: 'issues.commented',
      issueNumber: existing.number,
      title: existing.title,
      assignees: existing.assignees,
      mentionedAccountIds,
      threadAuthor: existing.author,
      participantIds: participants,
      summary: '在議題 #' + existing.number + ' 新增了留言',
    })
    return { id: created.id }
  }

  return triage(existing)
  async function triage(current: NonNullable<typeof existing>) {
    if (!canTriage || (action === 'edit' && !canWrite)) throw Error('Denied')

    if (action === 'edit') {
      const updated = editIssue(
        current,
        input.title,
        input.body,
        await selectedLabels(current.labels),
        now,
      )
      store.save(updated)
      return { number: updated.number }
    }

    if (action === 'state') return changeState()
    async function changeState() {
      const updated = setIssueState(current, input.state, input.reason, now)
      const existingComments = await store.comments(current.id)
      store.save(updated)
      const participants = [...new Set([current.author, ...existingComments.map((c) => c.author)])]
      hooks?.emitActivity?.({
        ...activitySource(),
        type: 'issues.state-changed',
        issueNumber: updated.number,
        title: updated.title,
        assignees: updated.assignees,
        mentionedAccountIds: [],
        threadAuthor: current.author,
        participantIds: participants,
        summary:
          updated.state === 'closed'
            ? '關閉了議題 #' + updated.number
            : '重新開啟了議題 #' + updated.number,

        previousState: current.state,
        issueState: updated.state,
        issueCreatedAt: updated.createdAt,
      })
      return { number: updated.number, state: updated.state }
    }

    if (action === 'assign' || action === 'setAssignees') return assign()
    async function assign() {
      const targetList =
        input.assignees ?? (action === 'assign' && input.assignee ? [input.assignee] : [])
      const verified = await verifyAssignees(
        hooks?.assigneeEligible,
        kind,
        ownerId,
        repoName,
        targetList,
      )
      const merged =
        action === 'setAssignees' ? verified : cleanAssignees([...current.assignees, ...verified])
      const added = merged.filter((id) => !current.assignees.includes(id))
      const updated = setIssueAssignees(current, merged, now)
      store.save(updated)
      if (added.length) {
        hooks?.emitActivity?.({
          ...activitySource(),
          type: 'issues.assigned',
          issueNumber: updated.number,
          title: updated.title,
          assignees: added,
          mentionedAccountIds: [],
          threadAuthor: current.author,
          participantIds: [current.author],
          summary: '將議題 #' + updated.number + ' 指派給您',
        })
      }
      return { number: updated.number, assignees: updated.assignees }
    }

    if (action === 'unassign') {
      if (!input.assignee) throw Error('Invalid assignee')
      const next = current.assignees.filter((id) => id !== input.assignee)
      const updated = setIssueAssignees(current, next, now)
      store.save(updated)
      return { number: updated.number, assignees: updated.assignees }
    }

    if (action === 'setMilestone') {
      const msNum = parseMilestoneInput(input.milestoneNumber)
      if (msNum === undefined) throw Error('Invalid milestone number')
      if (msNum !== null) {
        const ms = await store.milestoneByNumber(repo.repositoryId, msNum)
        if (!ms) throw Error('Milestone not found')
      }
      const updated = setIssueMilestone(current, msNum, now)
      store.save(updated)
      return { number: updated.number, milestoneNumber: updated.milestoneNumber }
    }

    throw Error('Unknown operation')
  }
}
