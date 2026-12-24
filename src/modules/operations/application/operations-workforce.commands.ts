import type { WorkAssignment } from '../domain/operations-booking.aggregates'
import { assignable } from '../domain/operations-worker.aggregates'
import type { Schedule } from '../domain/operations-schedule.repositories'
import type { ScheduleInput } from '../ports/operations-schedule.ports'
import { engagementId, label, uuid, workerId } from '../domain/operations-resource.value-objects'
import { period } from '../domain/operations-effective-period.value-objects'

export async function workforce(
  store: Pick<
    Schedule,
    | 'worker'
    | 'saveWorker'
    | 'link'
    | 'saveLink'
    | 'engagement'
    | 'saveEngagement'
    | 'calendar'
    | 'saveBooking'
  >,
  input: ScheduleInput,
  eligible: (id: string) => Promise<boolean>,
  now: number,
) {
  const { action, id = '', target = '' } = input
  if (action === 'worker' || action === 'link') {
    const worker =
      action === 'worker'
        ? { id: workerId(crypto.randomUUID()), name: label(input.name), account: '' }
        : await store.worker(workerId(id))
    if (!worker || worker.account || (action === 'link' && !target)) throw Error('Denied')
    if (target) {
      if (!(await eligible(uuid(target))) || (await store.link(target))) throw Error('Unavailable')
      store.saveLink({ id: target, worker: worker.id })
      worker.account = target
    }
    store.saveWorker(worker)
    return { id: worker.id }
  }
  if (action === 'engage') {
    if (!(await store.worker(workerId(target)))) throw Error('Unknown worker')
    const term = {
      id: engagementId(crypto.randomUUID()),
      worker: workerId(target),
      ...period(input.start!, input.end!),
      endedAt: null,
      revision: 0,
    }
    if (term.end <= now) throw Error('Expired')
    store.saveEngagement(term)
    return { id: term.id }
  }
  if (action === 'terminate') {
    const term = await store.engagement(engagementId(id))
    if (!term || term.endedAt !== null || (await store.calendar('worker', id, now)).length)
      throw Error('Unavailable')
    store.saveEngagement({ ...term, endedAt: now })
    return { id }
  }
  throw Error('Unknown workforce operation')
}

export async function assignWorker(
  store: Pick<
    Schedule,
    | 'worker'
    | 'saveWorker'
    | 'link'
    | 'saveLink'
    | 'engagement'
    | 'saveEngagement'
    | 'calendar'
    | 'saveBooking'
  >,
  assignment: Omit<WorkAssignment, 'worker'>,
) {
  const term = await store.engagement(assignment.resource)
  if (!term || !assignable(term, assignment)) throw Error('Invalid assignment')
  store.saveEngagement({ ...term, revision: term.revision + 1 })
  store.saveBooking({ ...assignment, worker: term.worker })
}
