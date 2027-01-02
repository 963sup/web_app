import { checkDuties } from '../../../shared/kernel/job-code'
import type { StaffingTeams } from '../../team/contracts'
import type { JobReader } from '../ports/workforce-job.ports'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { assignment, entry } from '../ports/workforce-position.ports'
import type { PositionStore } from '../ports/workforce-position.ports'
import { numeric, shape, text } from '../../../shared/primitives/schema'

import { classification, expandCatalog, validEntry } from '../domain/workforce-job.aggregates'

export function positionStore(
  db: Database,
  tx: Transaction,
  org: string,
  teams: StaffingTeams,
): PositionStore {
  const jobs = db.collection('workforceAssignments'),
    locks = db.collection('workforcePrimary'),
    receipts = db.collection('workforceReceipts')
  const ref = (key: string) => org + ':' + key
  const catalog = db.collection('workforceCatalog')
  let snapshot: ReturnType<StaffingTeams['all']> | undefined
  const nodes = () => (snapshot ??= teams.all())
  async function staffing(code: string) {
    return (await nodes()).find((n) => n.staffing?.code === code)?.team ?? ''
  }
  function decodeJob(data: unknown, id: string) {
    if (
      !assignment(data) ||
      data.org !== org ||
      ref(data.id) !== id ||
      !data.user ||
      !data.membership
    )
      throw Error('Invalid assignment')
    checkDuties(data.jobCode, data.secondary ?? [])
    if ((data.secondary?.length ?? 0) !== (data.secondaryTeams?.length ?? 0))
      throw Error('Invalid secondary teams')
    return data
  }
  return {
    staffing,
    async direct(team, user) {
      return !!(await teams.direct(team, user))
    },
    async departments() {
      return (await nodes()).flatMap((n) =>
        n.staffing ? [{ code: n.staffing.code, team: n.team }] : [],
      )
    },

    async availableTeams() {
      return (await nodes()).filter((n) => !n.staffing).map((n) => n.team)
    },
    async configureTeam(team, code, name, revision, key, signature) {
      await teams.configure(team, code, name, revision)
      tx.create(receipts.doc(ref(key)), { signature, revision })
    },
    async catalog() {
      const entries = (await tx.get(catalog.where('org', '==', org))).docs.map((d) => {
        const v: unknown = d.data()
        if (
          !entry(v) ||
          v.org !== org ||
          d.id !== ref(v.code) ||
          !v.name.trim() ||
          !Number.isSafeInteger(v.revision) ||
          v.revision < 1 ||
          !validEntry(v.code, v.maxGrade)
        )
          throw Error('Invalid catalog')
        return v
      })
      for (const node of await nodes()) {
        if (node.staffing) entries.push({ ...node.staffing, org, maxGrade: 0, active: true })
      }
      return expandCatalog(entries)
    },
    saveEntry(item, key, signature) {
      tx.set(catalog.doc(ref(item.code)), item)
      tx.create(receipts.doc(ref(key)), { signature, revision: item.revision })
    },
    async active() {
      return (await tx.get(jobs.where('org', '==', org).where('end', '==', 0))).docs.map((d) =>
        decodeJob(d.data(), d.id),
      )
    },
    async history(user) {
      return (await tx.get(jobs.where('org', '==', org).where('user', '==', user))).docs
        .map((d) => decodeJob(d.data(), d.id))
        .sort((a, b) => b.start - a.start || a.id.localeCompare(b.id))
    },
    async current(id) {
      const d = await tx.get(jobs.doc(ref(id)))
      return decodeJob(d.data(), d.id)
    },
    async primary(user) {
      const d = await tx.get(locks.doc(ref(user)))
      if (!d.exists) return null
      const id = d.get('id')
      if (!text(id) || !id) throw Error('Invalid primary')
      return id
    },
    async receipt(key) {
      const d = await tx.get(receipts.doc(ref(key)))
      if (!d.exists) return null
      const v: unknown = d.data()
      if (!shape({ signature: text, revision: numeric })(v)) throw Error('Invalid receipt')
      return v
    },
    commit(key, signature, a, prior) {
      tx.create(receipts.doc(ref(key)), { signature, revision: a.revision })
      const job = jobs.doc(ref(a.id)),
        lock = locks.doc(ref(a.user))
      if (a.end) {
        tx.update(job, { ...a })
        tx.delete(lock)
        return
      }
      tx.create(job, a)
      if (prior) tx.update(jobs.doc(ref(prior.id)), { ...prior })
      tx.set(lock, {
        id: a.id,
        team: a.team,
        ...(a.secondaryTeams ? { secondaryTeams: a.secondaryTeams } : {}),
      })
    },
  }
}
export function departureGuard(db: Database, tx: Transaction) {
  return async (org: string, user: string, team?: string) => {
    if (!/^[a-f0-9-]{36}$/.test(user)) throw Error('Invalid member')
    const primary = await tx.get(db.collection('workforcePrimary').doc(org + ':' + user))
    if (
      primary.exists &&
      (!team || primary.get('team') === team || primary.get('secondaryTeams')?.includes(team))
    )
      throw Error('End assignment first')
  }
}
export function jobReader(
  db: Database,
  tx: Transaction,
  directory: (org: string) => StaffingTeams,
) {
  const catalogs = new Map<string, ReturnType<PositionStore['catalog']>>()
  function catalog(org: string) {
    const existing = catalogs.get(org)
    if (existing) return existing
    const entries = positionStore(db, tx, org, directory(org)).catalog()
    catalogs.set(org, entries)
    return entries
  }
  return {
    catalog,
    async basis(org, user, membership, at) {
      const store = positionStore(db, tx, org, directory(org))
      const id = await store.primary(user)
      if (!id) return null
      const job = await store.current(id)
      if (
        job.user !== user ||
        job.membership !== membership ||
        job.end ||
        job.start > at ||
        !job.jobCode
      )
        return null
      const role = classification(await catalog(org), job.jobCode)
      if (
        !role ||
        job.team !== (await store.staffing(job.jobCode.slice(0, -2))) ||
        !(await store.direct(job.team, user))
      )
        return null
      for (const [index, code] of (job.secondary ?? []).entries()) {
        const team = await store.staffing(code.slice(0, -2))
        if (
          !team ||
          job.secondaryTeams?.[index] !== team ||
          !(await store.direct(team, user)) ||
          !classification(await catalog(org), code)
        )
          throw Error('Invalid secondary assignment')
      }
      return {
        ...(job.secondary?.length ? { secondary: job.secondary } : {}),
        assignmentId: id,
        title: role.title,
        revision: job.revision,
        jobCode: job.jobCode,
      }
    },
  } satisfies JobReader & { catalog: typeof catalog }
}
