import { repositoryId } from '../../../shared/kernel/repository-id'
import { canonicalSlug, invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import type { RepositoryId } from '../../../shared/kernel/repository-id'

export type IssueReaction = 'thumbsUp' | 'heart'
export function issueReaction(value: unknown): IssueReaction {
  if (value !== 'thumbsUp' && value !== 'heart') throw Error('Invalid reaction')
  return value
}

type IssueState = 'open' | 'closed'
type StateReason = 'completed' | 'not_planned' | null

export type Issue = Readonly<{
  id: string
  repositoryId: RepositoryId
  number: number
  title: string
  body: string
  state: IssueState
  stateReason: StateReason
  author: string
  labels: ReadonlyArray<string>
  assignees: ReadonlyArray<string>
  milestoneNumber: number | null
  createdAt: number
  updatedAt: number
}>

export type IssueComment = Readonly<{
  id: string
  issueId: string
  author: string
  body: string
  createdAt: number
}>

function cleanTitle(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > 200) throw Error('Invalid issue title')
  return value
}

function cleanBody(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value.length > 8000) throw Error('Invalid issue body')
  return value
}

export type IssueLabel = { name: string; color: string; description: string }
export function issueLabel(
  name: string,
  color: unknown = '#0969da',
  description: unknown = '',
): IssueLabel {
  if (typeof color !== 'string' || !/^#?[a-f0-9]{6}$/i.test(color))
    throw Error('Invalid label color')
  if (typeof description !== 'string' || description.trim().length > 100)
    throw Error('Invalid label description')
  return {
    name: canonicalSlug(name),
    color: '#' + color.replace('#', '').toLowerCase(),
    description: description.trim(),
  }
}
export function labelCatalog(labels: ReadonlyArray<IssueLabel>, items: ReadonlyArray<Issue>) {
  const catalog = new Map(labels.map((label) => [label.name, label]))
  for (const item of items)
    for (const name of item.labels) if (!catalog.has(name)) catalog.set(name, issueLabel(name))
  return catalog
}
export function changeLabel(
  catalog: Map<string, IssueLabel>,
  items: ReadonlyArray<Issue>,
  previous: string | null,
  next: string | null,
  now: number,
  color?: string,
  description?: string,
) {
  const old = previous ? catalog.get(previous) : undefined
  if (previous && !old) throw Error('Unknown label')
  if (next && next !== previous && catalog.has(next)) throw Error('Duplicate label')
  if (previous) catalog.delete(previous)
  if (next)
    catalog.set(
      next,
      issueLabel(
        next,
        color === undefined ? old?.color : color,
        description === undefined ? old?.description : description,
      ),
    )
  const changed: Array<Issue> = []
  if (previous && previous !== next)
    for (const item of items) {
      if (!item.labels.includes(previous)) continue
      const labels = item.labels.filter((name) => name !== previous)
      if (next) labels.push(next)
      changed.push(editIssue(item, undefined, undefined, labels, now))
    }
  return { labels: [...catalog.values()], changed }
}

function cleanLabels(raw?: ReadonlyArray<string>): ReadonlyArray<string> {
  if (!raw?.length) return []
  const unique = new Set<string>()
  for (const item of raw) {
    const trimmed = item.trim()
    if (!trimmed) continue
    unique.add(canonicalSlug(trimmed))
    if (unique.size > 10) throw Error('Too many labels')
  }
  return [...unique]
}

export function cleanAssignees(raw?: ReadonlyArray<string>): ReadonlyArray<string> {
  if (!raw?.length) return []
  const unique = new Set<string>()
  for (const item of raw) {
    const trimmed = item.trim()
    if (!trimmed) continue
    unique.add(uuidV4(trimmed))
    if (unique.size > 10) throw Error('Too many assignees')
  }
  return [...unique]
}

function cleanMilestoneNumber(raw?: number | null): number | null {
  if (raw === undefined || raw === null) return null
  return issueNumber(raw)
}

export function issueNumber(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw Error('Invalid issue number')
  return parsed
}

export function openIssue(
  id: string,
  repoId: RepositoryId,
  number: number,
  author: string,
  title: string | undefined,
  body: string | undefined,
  labels: ReadonlyArray<string> | undefined,
  now: number,
  assignees?: ReadonlyArray<string>,
  milestoneNumber?: number | null,
): Issue {
  return {
    id: uuidV4(id),
    repositoryId: repoId,
    number: issueNumber(number),
    title: cleanTitle(title),
    body: cleanBody(body),
    state: 'open',
    stateReason: null,
    author: uuidV4(author),
    labels: cleanLabels(labels),
    assignees: cleanAssignees(assignees),
    milestoneNumber: cleanMilestoneNumber(milestoneNumber),
    createdAt: timestamp(now),
    updatedAt: timestamp(now),
  }
}

export function editIssue(
  issue: Issue,
  title: string | undefined,
  body: string | undefined,
  labels: ReadonlyArray<string> | undefined,
  now: number,
): Issue {
  return {
    ...issue,
    title: title !== undefined ? cleanTitle(title) : issue.title,
    body: body !== undefined ? cleanBody(body) : issue.body,
    labels: labels !== undefined ? cleanLabels(labels) : issue.labels,
    updatedAt: timestamp(now),
  }
}

export function setIssueAssignees(
  issue: Issue,
  assignees: ReadonlyArray<string>,
  now: number,
): Issue {
  return {
    ...issue,
    assignees: cleanAssignees(assignees),
    updatedAt: timestamp(now),
  }
}

export function setIssueMilestone(
  issue: Issue,
  milestoneNumber: number | null,
  now: number,
): Issue {
  return {
    ...issue,
    milestoneNumber: cleanMilestoneNumber(milestoneNumber),
    updatedAt: timestamp(now),
  }
}

export function setIssueState(
  issue: Issue,
  state: string | undefined,
  reason: string | undefined,
  now: number,
): Issue {
  if (state !== 'open' && state !== 'closed') throw Error('Invalid issue state')
  const stateReason: StateReason =
    state === 'open' ? null : reason === 'not_planned' ? 'not_planned' : 'completed'
  return { ...issue, state, stateReason, updatedAt: timestamp(now) }
}

export function createComment(
  id: string,
  issueId: string,
  author: string,
  body: string | undefined,
  now: number,
): IssueComment {
  const text = cleanBody(body)
  if (!text) throw Error('Empty comment')
  return {
    id: uuidV4(id),
    issueId: uuidV4(issueId),
    author: uuidV4(author),
    body: text,
    createdAt: timestamp(now),
  }
}

export function restoreIssue(key: string, row: Record<string, unknown>): Issue {
  const {
    id,
    repositoryId: repo,
    number,
    title,
    body,
    state,
    stateReason,
    author,
    labels,
    assignees,
    milestoneNumber,
    createdAt,
    updatedAt,
  } = row
  invariant(
    typeof id === 'string' &&
      typeof repo === 'string' &&
      typeof number === 'number' &&
      typeof title === 'string' &&
      typeof body === 'string' &&
      (state === 'open' || state === 'closed') &&
      (stateReason === null || stateReason === 'completed' || stateReason === 'not_planned') &&
      typeof author === 'string' &&
      Array.isArray(labels) &&
      (assignees === undefined || Array.isArray(assignees)) &&
      (milestoneNumber === undefined ||
        milestoneNumber === null ||
        typeof milestoneNumber === 'number') &&
      typeof createdAt === 'number' &&
      typeof updatedAt === 'number',
  )
  const repoId = repositoryId(repo)
  const num = issueNumber(number)
  invariant(key === repoId + '_' + num)
  return {
    id: uuidV4(id),
    repositoryId: repoId,
    number: num,
    title: cleanTitle(title),
    body: cleanBody(body),
    state,
    stateReason,
    author: uuidV4(author),
    labels: cleanLabels(labels.map((item) => (typeof item === 'string' ? item : ''))),
    assignees: cleanAssignees(
      Array.isArray(assignees)
        ? assignees.map((item) => {
            invariant(typeof item === 'string')
            return item
          })
        : [],
    ),
    milestoneNumber: cleanMilestoneNumber(
      typeof milestoneNumber === 'number' ? milestoneNumber : null,
    ),
    createdAt: timestamp(createdAt),
    updatedAt: timestamp(updatedAt),
  }
}

export function restoreComment(id: string, row: Record<string, unknown>): IssueComment {
  const { issueId, author, body, createdAt } = row
  invariant(
    row.id === id &&
      typeof issueId === 'string' &&
      typeof author === 'string' &&
      typeof body === 'string' &&
      typeof createdAt === 'number',
  )
  return createComment(id, issueId, author, body, createdAt)
}
