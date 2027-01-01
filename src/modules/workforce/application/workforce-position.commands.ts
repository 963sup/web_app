import type { OrganizationAccess } from '../../organization/contracts'
import type { UserDirectoryPort } from '../../identity/contracts'
import { classification, validEntry } from '../domain/workforce-job.aggregates'
import { parseJob } from '../../../shared/kernel/job-code'
import type { Assignment, PositionStore, Seat } from '../ports/workforce-position.ports'
import type { PositionInput } from './workforce-api.dtos'

export type Staffing = {
  store: PositionStore
  access: OrganizationAccess
  directory: Pick<UserDirectoryPort, 'displayUser'>
  eligible: (user: string) => Promise<boolean>
  pay: (job: Assignment, quote: PositionInput['quote']) => Promise<void>
  audit: (action: string, id: string, revision: number) => void
}
export async function positions(staff: Staffing, actor: string, input: PositionInput, now: number) {
  const { access, eligible, store, directory, pay, audit } = staff
  const org = access.scope(input.org)
  const role = await access.role(org, actor),
    owner = role === 'owner'
  if (!role || !(await eligible(actor)) || (!owner && input.action !== 'list'))
    throw Error('Denied')
  if (input.action === 'list') return roster(staff, org, owner, now)
  const code = input.code.trim().toUpperCase()
  if (!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)) throw Error('Invalid code')
  if (input.action === 'history')
    return Promise.all(
      (await store.history(code)).map(async (a) => ({
        jobCode: a.jobCode,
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
  if (input.action === 'configureTeam') {
    const name = input.name.trim(),
      revision = input.revision + 1
    await store.configureTeam(input.team, code, name, revision, key, signature)
    audit('workforce.team', code, revision)
    return { revision }
  }
  if (input.action === 'saveEntry')
    return saveClassification(staff, input, org, code, key, signature)
  const old = await store.get(code)
  if (
    (old?.revision ?? 0) !== input.revision ||
    (input.action === 'create' ? !!old : !old) ||
    old?.state === 'closed' ||
    now < (old?.updatedAt ?? 0)
  )
    throw Error('Seat conflict')
  const p: Seat = {
    ...(old ?? {
      org,
      code,
      jobCode: '',
      team: '',
      generation: '',
      assignment: '',
      createdBy: actor,
      createdAt: now,
      state: 'active',
    }),
    revision: input.revision + 1,
    updatedAt: now,
  }
  let job: Assignment | undefined, priorJob: Assignment | undefined
  switch (input.action) {
    case 'create':
    case 'update': {
      await configureSeat(staff, p, input, org)
      break
    }
    case 'freeze':
      if (p.state !== 'active') throw Error('Conflict')
      p.state = 'frozen'
      break
    case 'resume':
      if (p.state !== 'frozen') throw Error('Conflict')
      p.state = 'active'
      break
    case 'close':
      if (p.assignment) throw Error('Occupied')
      p.state = 'closed'
      break
    case 'transfer':
    case 'assign': {
      const result = await appoint(staff, input, p, actor, now, org, code)
      job = result.job
      priorJob = result.priorJob
      break
    }
    case 'end': {
      if (!p.assignment || !input.reason.trim() || input.reason.length > 160)
        throw Error('Invalid end')
      const a = await store.current(p.assignment)
      if (a.code !== code || a.end || a.start >= now || (await store.primary(a.user)) !== a.id)
        throw Error('Assignment conflict')
      job = { ...a, end: now, endedBy: actor, reason: input.reason.trim() }
      p.assignment = ''
      break
    }
  }
  if (job) await pay(job, input.quote)
  store.commit(p, key, signature, job, priorJob)
  audit('position.' + input.action, code, p.revision)
  return { revision: p.revision }
}

async function roster(
  { store, access, eligible, directory }: Staffing,
  org: string,
  owner: boolean,
  now: number,
) {
  const catalog = await store.catalog()
  const names = new Map(catalog.map((e) => [e.code, e.name]))
  const pendingClosure = new Set<string>()
  const rows = await Promise.all(
    (await store.all())
      .filter((p) => owner || p.state !== 'closed')
      .map(async (p) => {
        const a = p.assignment ? await store.current(p.assignment) : null
        if (a && (a.end || a.code !== p.code || a.jobCode !== p.jobCode))
          throw Error('Invalid assignment')
        const valid =
          a &&
          a.start <= now &&
          (await access.membership(org, a.user)) === a.membership &&
          (await eligible(a.user))
        if (a && !valid) pendingClosure.add(a.user)
        const parts = parseJob(p.jobCode)
        return {
          jobCode: p.jobCode,
          code: p.code,
          title: names.get(parts.position) ?? '',
          familyName: names.get(parts.family) ?? '',
          team: p.team,
          state: p.state,
          revision: p.revision,
          teamValid: !!p.team && (await access.generation?.(org, p.team)) === p.generation,
          occupied: !!a,
          holder: valid ? a.user : '',
          label: valid ? await directory.displayUser(a.user) : '',
        }
      }),
  )
  const users = owner ? await access.staffing?.(org) : []
  const people = await Promise.all(
    (users ?? []).map(async (id) =>
      !pendingClosure.has(id) && (await eligible(id))
        ? { id, label: await directory.displayUser(id) }
        : null,
    ),
  )
  return {
    owner,
    catalog,
    rows,
    teams: owner ? await store.availableTeams() : [],
    people: people.filter((x) => x !== null),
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
    if ((await store.all()).some((p) => p.state !== 'closed' && !classification(next, p.jobCode)))
      throw Error('In use')
  }
  store.saveEntry(item, key, signature)
  audit('workforce.position', code, revision)
  return { revision }
}

async function appoint(
  { store, access, eligible }: Staffing,
  input: Extract<PositionInput, { action: 'assign' | 'transfer' }>,
  p: Seat,
  actor: string,
  now: number,
  org: string,
  code: string,
) {
  let priorJob: Assignment | undefined
  if (input.action === 'transfer') {
    if (
      !p.assignment ||
      p.jobCode === input.jobCode ||
      !input.reason.trim() ||
      input.reason.length > 160
    )
      throw Error('Invalid transfer')
    const current = await store.current(p.assignment)
    if (
      current.end ||
      current.start >= now ||
      current.code !== code ||
      current.jobCode !== p.jobCode
    )
      throw Error('Assignment conflict')
    priorJob = { ...current, end: now, endedBy: actor, reason: input.reason.trim() }
    p.jobCode = input.jobCode
  }

  const details = classification(await store.catalog(), p.jobCode)
  if (!details) throw Error('Invalid job')
  const user = priorJob?.user ?? input.user
  if (
    !user ||
    (!priorJob && p.assignment) ||
    p.state !== 'active' ||
    !(await eligible(user)) ||
    !p.team ||
    (await store.staffing(parseJob(p.jobCode).family)) !== p.team ||
    (await access.generation?.(org, p.team)) !== p.generation
  )
    throw Error('Denied')
  const membership = await access.membership(org, user)
  if (
    !membership ||
    (priorJob && membership !== priorJob.membership) ||
    (await store.primary(user)) !== (priorJob?.id ?? null)
  )
    throw Error('Primary conflict')
  p.assignment = crypto.randomUUID()
  const job: Assignment = {
    org,
    code,
    user,
    membership,
    id: p.assignment,
    start: now,
    end: 0,
    jobCode: p.jobCode,
    ...details,
    team: p.team,
    generation: p.generation,
    assignedBy: actor,
    revision: input.revision,
    reason: '',
    endedBy: '',
  }
  return { job, priorJob }
}

async function configureSeat(
  { access, store }: Staffing,
  p: Seat,
  input: Extract<PositionInput, { action: 'create' | 'update' }>,
  org: string,
) {
  if (p.assignment && p.jobCode !== input.jobCode) throw Error('End assignment first')
  const team = await store.staffing(parseJob(input.jobCode).family)
  if (!team || (p.team && p.team !== team) || !classification(await store.catalog(), input.jobCode))
    throw Error('Invalid job')
  p.jobCode = input.jobCode
  if (!p.team) {
    p.team = team
    p.generation = (await access.generation?.(org, team)) ?? ''
    if (!p.generation) throw Error('Invalid team')
  }
}
