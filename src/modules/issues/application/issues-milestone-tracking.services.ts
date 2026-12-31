import type { TrackingIssueStore } from '../domain/issues-issue.repositories'
import type { MilestoneTracking } from '../ports/issues-milestone-tracking.ports'
import { issue } from './issues-issue.commands'

export function milestoneTracking(
  store: TrackingIssueStore,
  sequence: Parameters<typeof issue>[1],
  access: Parameters<typeof issue>[2],
  actor: string,
  target: { kind: 'personal' | 'organization'; ownerId: string; ownerHandle: string; name: string },
  now: number,
  hooks: Parameters<typeof issue>[6],
  onTrack: () => void,
): MilestoneTracking {
  const load = async () => {
    const repo = await access(target.kind, target.ownerId, target.name)
    const [milestones, items] = await Promise.all([
      store.listMilestones(repo.repositoryId),
      store.list(repo.repositoryId),
    ])
    return {
      repo,
      milestones,
      items,
      labels: [...new Set(items.flatMap((item) => item.labels))].sort(),
    }
  }
  return {
    async eligible(id) {
      return (
        (await hooks?.assigneeEligible?.(target.kind, target.ownerId, target.name, id)) ?? false
      )
    },
    async current(id, transition) {
      const repo = await access(target.kind, target.ownerId, target.name)
      const targetMilestone = (await store.listMilestones(repo.repositoryId)).find(
        (m) => m.id === id,
      )
      if (!targetMilestone) return 'missing'
      return targetMilestone.state === 'closed' && targetMilestone.transition === transition
        ? 'current'
        : 'expired'
    },
    async options() {
      const { milestones, labels } = await load()
      return {
        milestones: milestones.map(({ id, number, title }) => ({ id, number, title })),
        labels,
      }
    },
    async inspect(id, selected, write, assignees = []) {
      const { repo, milestones, items, labels } = await load()
      const ms = milestones.find((x) => x.id === id)
      if (!ms || selected.some((x) => !labels.includes(x))) throw Error('Invalid source')
      const count = items.filter(
        (x) => x.state === 'open' && x.milestoneNumber === ms.number,
      ).length
      if (!count || ms.state !== 'closed') return { count, outcome: 'clear', number: null }
      const previous = await store.trackingNumber(repo.repositoryId, id)
      if (previous !== undefined) {
        const linked = items.find((x) => x.number === previous)
        if (!linked) throw Error('Invalid tracking link')
        return {
          count,
          outcome: linked.state === 'closed' ? 'closed' : 'existing',
          number: previous,
        }
      }
      if (!write) return { count, outcome: 'preview', number: null }
      onTrack()
      const result = await issue(
        store,
        sequence,
        access,
        actor,
        {
          ...target,
          action: 'create',
          title: '確認里程碑 #' + ms.number + ' 的未結工作',
          body:
            '里程碑 #' +
            ms.number +
            ' 已關閉，仍有 ' +
            count +
            ' 筆未結工作。請核對 ' +
            items
              .filter((x) => x.state === 'open' && x.milestoneNumber === ms.number)
              .slice(0, 15)
              .map(
                (x) =>
                  '[#' +
                  x.number +
                  '](/' +
                  encodeURIComponent(target.ownerHandle) +
                  '/' +
                  encodeURIComponent(target.name) +
                  '/issues/' +
                  x.number +
                  ')',
              )
              .join('、'),
          assignees,
          labels: selected.join(','),
        },
        now,
        hooks,
      )
      if (!('number' in result) || typeof result.number !== 'number') throw Error('Invalid issue')
      store.track(repo.repositoryId, id, result.number)
      return { count, outcome: 'created', number: result.number }
    },
  }
}
