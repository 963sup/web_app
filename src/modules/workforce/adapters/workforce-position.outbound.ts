import { jobGrade } from '../domain/workforce-job-grade.aggregates'
import type { GradeReader, JobReader } from '../ports/workforce-grade.ports'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { assignment, family, position } from '../ports/workforce-position.ports'
import type { PositionStore } from '../ports/workforce-position.ports'
import { numeric, shape, text } from '../../../shared/primitives/schema'

function version(value: unknown) {
  if (value === undefined) return 1
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1)
    throw Error('Invalid revision')
  return value
}
export function positionStore(db: Database, tx: Transaction, org: string): PositionStore {
  const positions = db.collection('workforcePositions'),
    jobs = db.collection('workforceAssignments'),
    locks = db.collection('workforcePrimary'),
    receipts = db.collection('workforceReceipts')
  const ref = (key: string) => org + ':' + key
  function catalogRef(kind: 'grade' | 'family', code: string) {
    const collection =
      kind === 'grade' ? db.collection('operationsJobGrades') : db.collection('workforceFamilies')
    return collection.doc(ref(encodeURIComponent(code)))
  }
  function decode(data: unknown, id: string) {
    if (
      !position(data) ||
      data.org !== org ||
      ref(data.code) !== id ||
      !Number.isSafeInteger(data.revision) ||
      data.revision < 1
    )
      throw Error('Invalid position')
    return data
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
    return data
  }
  return {
    grades: () => listJobGrades(db, tx, org),
    async families() {
      const docs = await tx.get(
        db.collection('workforceFamilies').where('organizationId', '==', org),
      )
      return docs.docs
        .map((doc) => {
          const v: unknown = doc.data()
          if (!family(v) || v.organizationId !== org || doc.id !== ref(v.code) || !v.id || !v.name)
            throw Error('Invalid family')
          return { ...v, revision: version(v.revision) }
        })
        .sort((l, r) => l.code.localeCompare(r.code))
    },
    async classification(kind, code) {
      const data = (await tx.get(catalogRef(kind, code))).data()
      if (!data) return null
      if (
        data.organizationId !== org ||
        data.code !== code ||
        !text(data.id) ||
        !data.id ||
        (kind === 'grade'
          ? data.archived !== false || !Number.isSafeInteger(data.rank) || data.rank < 1
          : !family(data))
      )
        throw Error('Invalid classification')
      return { id: data.id, revision: version(data.revision) }
    },
    revise(code, changes, key, signature) {
      tx.update(catalogRef('rank' in changes ? 'grade' : 'family', code), changes)
      tx.create(receipts.doc(ref(key)), { signature, revision: changes.revision })
    },
    addFamily(item) {
      tx.create(catalogRef('family', item.code), { ...item, revision: 1 })
    },
    addGrade(item) {
      tx.create(catalogRef('grade', item.code), {
        ...item,
        revision: 1,
      })
    },
    async all() {
      return (await tx.get(positions.where('org', '==', org))).docs.map((d) =>
        decode(d.data(), d.id),
      )
    },
    async get(code) {
      const d = await tx.get(positions.doc(ref(code)))
      return d.exists ? decode(d.data(), d.id) : null
    },
    async history(code) {
      return (await tx.get(jobs.where('org', '==', org).where('code', '==', code))).docs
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
    commit(p, key, signature, a) {
      tx.set(positions.doc(ref(p.code)), p)
      tx.create(receipts.doc(ref(key)), { signature, revision: p.revision })
      if (a) {
        const job = jobs.doc(ref(a.id)),
          lock = locks.doc(ref(a.user))
        if (a.end) {
          tx.update(job, { ...a })
          tx.delete(lock)
        } else {
          tx.create(job, a)
          tx.create(lock, { id: a.id })
        }
      }
    },
  }
}
export async function listJobGrades(db: Database, tx: Transaction, org: string) {
  const rows = await tx.get(db.collection('operationsJobGrades').where('organizationId', '==', org))
  return rows.docs
    .map((doc) => {
      const row = doc.data()
      if (
        row.organizationId !== org ||
        typeof row.code !== 'string' ||
        doc.id !== org + ':' + encodeURIComponent(row.code) ||
        typeof row.archived !== 'boolean'
      )
        throw Error('Invalid grade snapshot')
      return {
        ...jobGrade(row as Parameters<typeof jobGrade>[0]),
        archived: row.archived,
        revision: version(row.revision),
      }
    })
    .filter((grade) => !grade.archived)
    .sort((a, b) => a.rank - b.rank || a.code.localeCompare(b.code))
    .map(({ id, code, name, rank, revision }) => ({ id, code, name, rank, revision }))
}

export function gradeReader(db: Database, tx: Transaction): GradeReader & JobReader {
  const grades = db.collection('operationsJobGrades')
  return {
    async familyExists(org, id) {
      return (await positionStore(db, tx, org).families()).some((entry) => entry.id === id)
    },
    async requirements(org) {
      return (await positionStore(db, tx, org).all())
        .filter((p) => p.state !== 'closed')
        .map((p) => ({ jobGradeId: p.jobGradeId ?? '', familyId: p.familyId ?? '' }))
    },
    async basis(org, user, membership, at) {
      const store = positionStore(db, tx, org)
      const id = await store.primary(user)
      if (!id) return null
      const job = await store.current(id)
      if (
        job.user !== user ||
        job.membership !== membership ||
        job.end ||
        job.start > at ||
        !job.jobGradeId
      )
        return null
      const p = await store.get(job.code)
      if (
        !p ||
        p.state === 'closed' ||
        p.assignment !== id ||
        p.jobGradeId !== job.jobGradeId ||
        (p.familyId ?? '') !== (job.familyId ?? '')
      )
        return null
      return {
        assignmentId: id,
        position: p.code,
        title: p.title,
        revision: p.revision,
        jobGradeId: job.jobGradeId,
        familyId: job.familyId ?? '',
      }
    },
    async grade(org, id) {
      const rows = await tx.get(grades.where('organizationId', '==', org).where('id', '==', id))
      if (rows.empty) return null
      if (rows.size !== 1) throw Error('Duplicate grade id')
      const row = rows.docs[0].data()
      if (typeof row.archived !== 'boolean') throw Error('Invalid grade snapshot')
      return { ...jobGrade(row as Parameters<typeof jobGrade>[0]), archived: row.archived }
    },
  }
}
