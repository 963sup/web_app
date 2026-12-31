import type { MilestoneListView } from './issues-workspace.dtos'
import type { AnyRepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { SequenceStore } from '../../../platform/execution/sequence.contract'
import {
  createMilestone,
  editMilestone,
  milestoneNumber,
  setMilestoneState,
} from '../domain/issues-milestone.aggregates'
import { assertMilestoneDeletable, canMilestone } from '../domain/issues-milestone.policies'
import type { IssueStore } from '../domain/issues-issue.repositories'

export type MilestoneInput = {
  action?: string
  kind?: string
  ownerId?: string
  name?: string
  number?: number | string
  title?: string
  description?: string
  dueOn?: number | string | null
  state?: string
}

export async function milestone(
  store: IssueStore,
  sequence: SequenceStore,
  repoAccess: AnyRepositoryAccess,
  input: MilestoneInput,
  now: number,
  onClose?: (repositoryId: string, milestone: string, transition: number) => Promise<void>,
) {
  const kind = input.kind === 'organization' ? 'organization' : 'personal'
  const repo = await repoAccess(kind, input.ownerId ?? '', input.name ?? '')
  const archived = Boolean(repo.archived)
  const canWrite = !archived && canMilestone(repo.abilities.editIssue)
  const { action } = input

  if (action === 'list') {
    const [milestones, issues] = await Promise.all([
      store.listMilestones(repo.repositoryId),
      store.list(repo.repositoryId),
    ])
    const counts = new Map<number, { open: number; closed: number }>()
    for (const item of issues) {
      if (item.milestoneNumber === null) continue
      const entry = counts.get(item.milestoneNumber) ?? { open: 0, closed: 0 }
      if (item.state === 'open') entry.open += 1
      else entry.closed += 1
      counts.set(item.milestoneNumber, entry)
    }
    milestones.sort((a, b) => {
      if (a.state !== b.state) return a.state === 'open' ? -1 : 1
      return b.number - a.number
    })
    return {
      repositoryId: repo.repositoryId,
      canWrite,
      assignable: milestones
        .filter((m) => m.state === 'open')
        .map(({ number, title }) => ({ number, title })),
      milestones: milestones.map((m) => {
        const stat = counts.get(m.number) ?? { open: 0, closed: 0 }
        return {
          ...m,
          nextState: canWrite ? (m.state === 'open' ? 'closed' : 'open') : null,
          canDelete: canWrite && repo.abilities.write && stat.open + stat.closed === 0,
          openIssues: stat.open,
          closedIssues: stat.closed,
        }
      }),
    } satisfies MilestoneListView
  }

  if (archived) throw Error('Repository archived')
  if (!canWrite) throw Error('Denied')

  if (action === 'create') {
    const num = await sequence.next('repo:' + repo.repositoryId + ':milestone')
    const created = createMilestone(
      crypto.randomUUID(),
      repo.repositoryId,
      num,
      input.title,
      input.description,
      input.dueOn,
      now,
    )
    store.saveMilestone(created)
    return { number: created.number, id: created.id }
  }

  const num = milestoneNumber(input.number)
  const existing = await store.milestoneByNumber(repo.repositoryId, num)
  if (!existing) throw Error('Not found')

  if (action === 'edit') {
    const updated = editMilestone(existing, input.title, input.description, input.dueOn, now)
    store.saveMilestone(updated)
    return { number: updated.number }
  }

  if (action === 'state') {
    const updated = setMilestoneState(existing, input.state, now)
    if (updated.state === existing.state) return { number: existing.number, state: existing.state }
    if (updated.state === 'closed')
      await onClose?.(repo.repositoryId, updated.id, updated.transition ?? 0)
    store.saveMilestone(updated)
    return { number: updated.number, state: updated.state }
  }

  if (action === 'delete') {
    if (!repo.abilities.write) throw Error('Denied')
    const issues = await store.list(repo.repositoryId)
    const linked = issues.filter((item) => item.milestoneNumber === existing.number).length
    assertMilestoneDeletable(linked)
    store.deleteMilestone(repo.repositoryId, existing.number)
    return { number: existing.number, deleted: true }
  }

  throw Error('Unknown operation')
}
