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

export function labelCatalog(names: ReadonlyArray<string>, items: ReadonlyArray<Issue>) {
  return new Set([...names, ...items.flatMap((item) => item.labels)])
}

export function changeLabel(
  catalog: Set<string>,
  items: ReadonlyArray<Issue>,
  previous: string | null,
  next: string | null,
  now: number,
) {
  if (previous && !catalog.delete(previous)) throw Error('Unknown label')
  if (next) {
    if (catalog.has(next)) throw Error('Duplicate label')
    catalog.add(next)
  }
  const changed: Array<Issue> = []
  if (previous)
    for (const item of items) {
      if (!item.labels.includes(previous)) continue
      const labels = item.labels.filter((name) => name !== previous)
      if (next) labels.push(next)
      changed.push(editIssue(item, undefined, undefined, labels, now))
    }
  return { names: [...catalog], changed }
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
