import { repositoryId } from '../../../shared/kernel/repository-id'
import { invariant, timestamp, uuidV4 } from '../../../shared/primitives/values'
import type { RepositoryId } from '../../../shared/kernel/repository-id'

type MilestoneState = 'open' | 'closed'

export type Milestone = Readonly<{
  id: string
  repositoryId: RepositoryId
  number: number
  title: string
  description: string
  state: MilestoneState
  dueOn: number | null
  createdAt: number
  updatedAt: number
  transition?: number
  closedAt: number | null
}>

function cleanTitle(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value || value.length > 120) throw Error('Invalid milestone title')
  return value
}

function cleanDescription(raw?: string) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (value.length > 2000) throw Error('Invalid milestone description')
  return value
}

function cleanDueOn(raw?: number | string | null): number | null {
  if (raw === undefined || raw === null || raw === '') return null
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 0) throw Error('Invalid milestone due date')
    return raw
  }
  const trimmed = raw.trim()
  if (!trimmed) return null
  const parsed = /^\d+$/.test(trimmed) ? Number(trimmed) : Date.parse(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw Error('Invalid milestone due date')
  return parsed
}

export function milestoneNumber(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw Error('Invalid milestone number')
  return parsed
}

export function createMilestone(
  id: string,
  repoId: RepositoryId,
  number: number,
  title: string | undefined,
  description: string | undefined,
  dueOn: number | string | null | undefined,
  now: number,
): Milestone {
  const ts = timestamp(now)
  return {
    id: uuidV4(id),
    repositoryId: repoId,
    number: milestoneNumber(number),
    title: cleanTitle(title),
    description: cleanDescription(description),
    state: 'open',
    dueOn: cleanDueOn(dueOn),
    createdAt: ts,
    updatedAt: ts,
    closedAt: null,
  }
}

export function editMilestone(
  current: Milestone,
  title: string | undefined,
  description: string | undefined,
  dueOn: number | string | null | undefined,
  now: number,
): Milestone {
  return {
    ...current,
    title: title !== undefined ? cleanTitle(title) : current.title,
    description: description !== undefined ? cleanDescription(description) : current.description,
    dueOn: dueOn !== undefined ? cleanDueOn(dueOn) : current.dueOn,
    updatedAt: timestamp(now),
  }
}

export function setMilestoneState(
  current: Milestone,
  state: string | undefined,
  now: number,
): Milestone {
  if (state !== 'open' && state !== 'closed') throw Error('Invalid milestone state')
  const ts = timestamp(now)
  return {
    ...current,
    transition: (current.transition ?? 0) + (current.state === state ? 0 : 1),
    state,
    updatedAt: ts,
    closedAt: state === 'closed' ? ts : null,
  }
}

export function restoreMilestone(key: string, row: Record<string, unknown>): Milestone {
  const {
    id,
    repositoryId: repo,
    number,
    title,
    description,
    state,
    dueOn,
    createdAt,
    updatedAt,
    closedAt,
    transition = 0,
  } = row
  invariant(typeof transition === 'number' && Number.isSafeInteger(transition) && transition >= 0)
  invariant(
    typeof id === 'string' &&
      typeof repo === 'string' &&
      typeof number === 'number' &&
      typeof title === 'string' &&
      typeof description === 'string' &&
      (state === 'open' || state === 'closed') &&
      (dueOn === null || typeof dueOn === 'number') &&
      typeof createdAt === 'number' &&
      typeof updatedAt === 'number' &&
      (closedAt === null || typeof closedAt === 'number'),
  )
  const repoId = repositoryId(repo)
  const num = milestoneNumber(number)
  invariant(key === repoId + '_' + num)
  return {
    id: uuidV4(id),
    repositoryId: repoId,
    number: num,
    title: cleanTitle(title),
    description: cleanDescription(description),
    state,
    dueOn: dueOn === null ? null : timestamp(dueOn),
    createdAt: timestamp(createdAt),
    updatedAt: timestamp(updatedAt),
    transition,
    closedAt: closedAt === null ? null : timestamp(closedAt),
  }
}
