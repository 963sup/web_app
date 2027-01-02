import type { BusinessAuthority } from '../../authorization/contracts'
import type { MembershipReader } from '../../membership/contracts'
import type { UserDirectoryPort } from '../../identity/contracts'
import { classification, validEntry } from '../domain/workforce-job.aggregates'
import { checkDuties, checkPromotion, parseJob } from '../../../shared/kernel/job-code'
import type { Assignment, PositionStore } from '../ports/workforce-position.ports'
import type { PositionInput } from './workforce-api.dtos'

export type Staffing = {
  prepareJoin?: (team: string, user: string, role: 'owner' | 'member') => Promise<() => void>
  rights: BusinessAuthority
  store: PositionStore
  access: MembershipReader
  directory: Pick<UserDirectoryPort, 'displayUser'>
  eligible: (user: string) => Promise<boolean>
  pay: (job: Assignment, quote: PositionInput['quote']) => Promise<void>
  audit: (action: string, id: string, revision: number) => void
}
export async function positions(staff: Staffing, actor: string, input: PositionInput, now: number) {
  const { access, eligible, store, directory, audit } = staff
  const org = access.scope(input.org)
  const canManage = staff.rights.can('workforce.manage')
  const canRead = await access.role(org, actor)
  if (!canRead || !(await eligible(actor)) || (!canManage && input.action !== 'list'))
    throw Error('Denied')
  if (input.action === 'list') return roster(staff, org, canManage, now)
  if (input.action === 'history')
    return Promise.all(
      (await store.history(input.user)).map(async (a) => ({
        jobCode: a.jobCode,
        ...(a.secondary?.length ? { secondary: a.secondary } : {}),
        familyName: a.familyName,
        title: a.title,
        team: a.team,
        label: await directory.displayUser(a.user),
        start: a.start,
        end: a.end,
        reason: a.reason,
      })),
    )
  if (!/^[a-f0-9-]{36}$/.test(input.key)) throw Error('Invalid operation')
  const key = actor + ':' + input.key
  const signature = JSON.stringify(
    input,
    [...Object.keys(input), ...Object.keys(input.quote ?? {})].sort(),
  )
  const prior = await store.receipt(key)
  if (prior) {
    if (prior.signature !== signature) throw Error('Operation conflict')
    return { revision: prior.revision }
  }
  if (input.action === 'assign' || input.action === 'transfer' || input.action === 'end')
    return changeAssignment(staff, input, actor, org, now, key, signature, canRead)
  const code = input.code.trim().toUpperCase()
  if (input.action === 'configureTeam') {
    const name = input.name.trim(),
      revision = input.revision + 1
    await store.configureTeam(input.team, code, name, revision, key, signature)
    audit('workforce.team', code, revision)
    return { revision }
  }
  return saveClassification(staff, input, org, code, key, signature)
}
async function roster(
  { store, access, directory }: Staffing,
  org: string,
  canManage: boolean,
  now: number,
) {
  const catalog = await store.catalog()
  const assignments = await Promise.all(
    (await store.active()).map(async (a) => {
      const job = classification(catalog, a.jobCode)
      if (
        !job ||
        a.start > now ||
        (await store.primary(a.user)) !== a.id ||
        (await access.membership(org, a.user)) !== a.membership ||
        (await store.staffing(parseJob(a.jobCode).family)) !== a.team ||
        !(await store.direct(a.team, a.user))
      )
        throw Error('Invalid assignment')
      return {
        id: a.id,
        user: a.user,
        team: a.team,
        jobCode: a.jobCode,
        ...(a.secondary?.length ? { secondary: a.secondary } : {}),
        title: job.title,
        label: await directory.displayUser(a.user),
      }
    }),
  )
  return {
    canManage,
    catalog,
    assignments,
    departments: await store.departments(),
    teams: canManage ? await store.availableTeams() : [],
  }
}
async function saveClassification(
  { store, audit }: Staffing,
  input: Extract<PositionInput, { action: 'saveEntry' }>,
  org: string,
  code: string,
  key: string,
  signature: string,
) {
  const catalog = await store.catalog()
  const old = catalog.find((e) => e.code === code)
  const { maxGrade, active } = input
  const name = input.name.trim(),
    revision = input.revision + 1
  if (
    !name ||
    name.length > 80 ||
    !Number.isSafeInteger(revision) ||
    (old?.revision ?? 0) !== input.revision
  )
    throw Error('Classification conflict')
  if (!validEntry(code, maxGrade) || !catalog.some((e) => e.code === code.slice(0, -1) && e.active))
    throw Error('Invalid classification')
  const item = { code, name, maxGrade, active, revision, org }
  if (old && (!active || maxGrade < old.maxGrade)) {
    const next = catalog.map((e) => (e.code === code ? item : e))
    if (
      (await store.active()).some((p) =>
        [p.jobCode, ...(p.secondary ?? [])].some((role) => !classification(next, role)),
      )
    )
      throw Error('In use')
  }
  store.saveEntry(item, key, signature)
  audit('workforce.position', code, revision)
  return { revision }
}

async function changeAssignment(
  { store, access, eligible, pay, audit, prepareJoin }: Staffing,
  input: Extract<PositionInput, { action: 'assign' | 'transfer' | 'end' }>,
  actor: string,
  org: string,
  now: number,
  key: string,
  signature: string,
  role: 'owner' | 'member',
) {
  const { user, team, action } = input
  if (!/^[a-f0-9-]{36}$/.test(user) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(team))
    throw Error('Invalid member')
  const membership = await access.membership(org, user)
  const join = action === 'transfer' && input.join
  if (
    !membership ||
    (join ? !prepareJoin || (await store.direct(team, user)) : !(await store.direct(team, user)))
  )
    throw Error('Direct team membership required')
  const id = await store.primary(user)
  let prior: Assignment | undefined
  const reason = action === 'assign' ? '首次指派' : input.reason.trim()
  if (!reason || reason.length > 160) throw Error('Invalid reason')
  if (action === 'assign') {
    if (id) throw Error('Primary conflict')
  } else {
    if (!id || id !== input.assignmentId) throw Error('Assignment conflict')
    const current = await store.current(id)
    if (
      current.user !== user ||
      (current.team !== team && (action === 'end' || !(await store.direct(current.team, user)))) ||
      current.membership !== membership ||
      current.end ||
      current.start >= now ||
      (action === 'transfer' &&
        current.jobCode === input.jobCode &&
        JSON.stringify(current.secondary ?? []) ===
          JSON.stringify(input.secondary ?? current.secondary ?? []))
    )
      throw Error('Assignment conflict')
    prior = { ...current, end: now, endedBy: actor, reason }
  }
  const revision = (prior?.revision ?? 0) + 1
  let job: Assignment
  if (action === 'end' && prior) job = { ...prior, revision }
  else if (action !== 'end') {
    const { jobCode } = input
    const catalog = await store.catalog()
    const details = classification(catalog, jobCode)
    const secondary = input.secondary ?? prior?.secondary ?? []
    checkDuties(jobCode, secondary)
    if (prior) checkPromotion(prior.jobCode, jobCode)
    const secondaryTeams = await Promise.all(
      secondary.map(async (code) => {
        const family = parseJob(code).family
        const before = prior?.secondary?.find((item) => parseJob(item).family === family)
        if (before) checkPromotion(before, code)
        const target = await store.staffing(family)
        if (!target || !classification(catalog, code) || !(await store.direct(target, user)))
          throw Error('Direct team membership required')
        return target
      }),
    )
    if (
      !details ||
      team !== (await store.staffing(parseJob(jobCode).family)) ||
      !(await eligible(user))
    )
      throw Error('Invalid job')
    job = {
      ...details,
      ...(secondary.length ? { secondary, secondaryTeams } : {}),
      id: crypto.randomUUID(),
      org,
      team,
      user,
      membership,
      jobCode,
      revision,
      assignedBy: actor,
      start: now,
      end: 0,
      endedBy: '',
      reason,
    }
  } else throw Error('Missing assignment')
  const add = join ? await prepareJoin!(team, user, role) : undefined
  await pay(job, input.quote)
  if (add) {
    add()
    audit('organization.team-member-added', team, revision)
  }
  store.commit(key, signature, job, prior)
  audit('assignment.' + action, job.id, revision)
  return { revision }
}
