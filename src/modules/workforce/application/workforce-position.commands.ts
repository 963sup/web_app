import { jobGrade } from '../domain/workforce-job-grade.aggregates'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import type { Assignment, Position, PositionStore } from '../ports/workforce-position.ports'
import type { PositionInput } from './workforce-api.dtos'

export type Staffing = {
  store: PositionStore
  access: OrganizationAccess
  directory: Pick<UserDirectoryPort, 'displayUser'>
  eligible: (user: string) => Promise<boolean>
  audit: (action: string, id: string, revision: number) => void
}
export async function positions(
  { store, access, directory, eligible, audit }: Staffing,
  actor: string,
  input: PositionInput,
  now: number,
) {
  const org = access.scope(input.org)
  const role = await access.role(org, actor),
    owner = role === 'owner'
  if (!role || !(await eligible(actor)) || (!owner && input.action !== 'list'))
    throw Error('Denied')
  if (input.action === 'createGrade' || input.action === 'createFamily') {
    const name = input.name.trim(),
      code = input.code.trim().toUpperCase(),
      id = crypto.randomUUID()
    if (!name || name.length > 80 || !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code))
      throw Error('Invalid classification')
    const entry = { organizationId: org, code, name, id }
    if (input.action === 'createGrade') {
      const grade = jobGrade({ ...entry, rank: input.rank, description: '' })
      if ((await store.grades()).some((g) => g.code.toUpperCase() === code))
        throw Error('Grade exists')
      store.addGrade(grade)
    } else store.addFamily(entry)
    audit(
      input.action === 'createGrade' ? 'workforce.create-grade' : 'workforce.create-family',
      id,
      1,
    )
    return { id }
  }
  if (input.action === 'list') {
    const rows = await Promise.all(
      (await store.all())
        .filter((p) => owner || p.state !== 'closed')
        .map(async (p) => {
          const a = p.assignment ? await store.current(p.assignment) : null
          if (a && (a.end || a.code !== p.code)) throw Error('Invalid assignment')
          const valid =
            a &&
            a.start <= now &&
            (await access.membership(org, a.user)) === a.membership &&
            (await eligible(a.user))
          return {
            familyId: p.familyId ?? '',
            jobGradeId: p.jobGradeId ?? '',
            code: p.code,
            title: p.title,
            team: p.team,
            state: p.state,
            revision: p.revision,
            teamValid: !p.team || (await access.generation?.(org, p.team)) === p.generation,
            occupied: !!a,
            holder: valid ? a.user : '',
            label: valid ? await directory.displayUser(a.user) : '',
          }
        }),
    )
    const options = owner ? await access.staffing?.(org) : null
    const people = await Promise.all(
      (options?.users ?? []).map(async (id) =>
        (await eligible(id)) ? { id, label: await directory.displayUser(id) } : null,
      ),
    )
    return {
      owner,
      families: (await store.families()).map(({ id, code, name, revision }) => ({
        id,
        code,
        name,
        revision,
      })),
      grades: await store.grades(),
      rows,
      teams: options?.teams ?? [],
      people: people.filter((x) => x !== null),
    }
  }
  const editingCatalog = input.action === 'updateGrade' || input.action === 'updateFamily'
  const code = editingCatalog ? input.code : input.code.trim().toUpperCase()
  if (!editingCatalog && !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)) throw Error('Invalid code')
  if (input.action === 'history')
    return Promise.all(
      (await store.history(code)).map(async (a) => ({
        familyId: a.familyId ?? '',
        jobGradeId: a.jobGradeId ?? '',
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
  const signature = JSON.stringify(input, Object.keys(input).sort())
  const prior = await store.receipt(key)
  if (prior) {
    if (prior.signature !== signature) throw Error('Operation conflict')
    return { revision: prior.revision }
  }
  if (editingCatalog) {
    const name = input.name.trim(),
      revision = input.revision + 1
    if (!name || name.length > 80 || !Number.isSafeInteger(revision))
      throw Error('Invalid classification')
    const entry = await store.classification(
      input.action === 'updateGrade' ? 'grade' : 'family',
      code,
    )
    if (!entry || entry.id !== input.id || entry.revision !== input.revision)
      throw Error('Classification conflict')
    if (input.action === 'updateGrade') {
      if (!Number.isSafeInteger(input.rank) || input.rank < 1) throw Error('Invalid rank')
      store.revise(code, { name, rank: input.rank, revision }, key, signature)
      audit('workforce.update-grade', entry.id, revision)
    } else {
      store.revise(code, { name, revision }, key, signature)
      audit('workforce.update-family', entry.id, revision)
    }
    return { revision }
  }
  const old = await store.get(code)
  if (
    (old?.revision ?? 0) !== input.revision ||
    (input.action === 'create' ? !!old : !old) ||
    old?.state === 'closed' ||
    now < (old?.updatedAt ?? 0)
  )
    throw Error('Position conflict')
  const p: Position = {
    ...(old ?? {
      org,
      code,
      title: '',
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
  let job: Assignment | undefined
  switch (input.action) {
    case 'create':
    case 'update': {
      const familyId = input.familyId ?? '',
        jobGradeId = input.jobGradeId ?? ''
      if (p.assignment && (familyId !== (p.familyId ?? '') || jobGradeId !== (p.jobGradeId ?? '')))
        throw Error('End assignment first')
      if (familyId && !(await store.families()).some((f) => f.id === familyId))
        throw Error('Invalid family')
      if (jobGradeId && !(await store.grades()).some((g) => g.id === jobGradeId))
        throw Error('Invalid grade')
      p.familyId = familyId
      p.jobGradeId = jobGradeId
      p.title = input.title.trim()
      if (!p.title || p.title.length > 80) throw Error('Invalid title')
      if (p.team !== input.team) {
        p.team = input.team
        p.generation = p.team ? ((await access.generation?.(org, p.team)) ?? '') : ''
        if (p.team && !p.generation) throw Error('Invalid team')
      }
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
    case 'assign': {
      if (p.jobGradeId && !(await store.grades()).some((g) => g.id === p.jobGradeId))
        throw Error('Invalid grade')
      if (p.familyId && !(await store.families()).some((f) => f.id === p.familyId))
        throw Error('Invalid family')
      const user = input.user
      if (
        p.assignment ||
        p.state !== 'active' ||
        !(await eligible(user)) ||
        (p.team && (await access.generation?.(org, p.team)) !== p.generation)
      )
        throw Error('Denied')
      const membership = await access.membership(org, user)
      if (!membership || (await store.primary(user))) throw Error('Primary conflict')
      p.assignment = crypto.randomUUID()
      job = {
        org,
        code,
        user,
        membership,
        id: p.assignment,
        start: now,
        end: 0,
        familyId: p.familyId ?? '',
        jobGradeId: p.jobGradeId ?? '',
        title: p.title,
        team: p.team,
        generation: p.generation,
        assignedBy: actor,
        revision: input.revision,
        reason: '',
        endedBy: '',
      }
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
  store.commit(p, key, signature, job)
  audit('position.' + input.action, code, p.revision)
  return { revision: p.revision }
}
